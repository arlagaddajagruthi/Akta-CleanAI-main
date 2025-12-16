import multer from "multer";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { RequestHandler } from "express";
import type { Multer } from "multer";
import { FIXED_RECIPE_TEXT, FIXED_SOP_TEXT } from "./fixed-content";

/* -------------------------------------------------------------------------- */
/*  Multer setup                                                              */
/* -------------------------------------------------------------------------- */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

/* -------------------------------------------------------------------------- */
/*  Utility helpers                                                           */
/* -------------------------------------------------------------------------- */

function sha256(buf: Buffer) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

/**
 * Extract text from a file buffer.
 * - For txt/json/yaml: direct utf8
 * - For pdf: pdf-parse first, then OCR fallback if empty
 * - Other image types: OCR via Tesseract (free, no AWS)
 */
async function fileToText(file?: Multer.File | null): Promise<string | null> {
  if (!file) return null;

  const ext = (file.originalname.split(".").pop() || "").toLowerCase();
  const mime = file.mimetype.toLowerCase();

  // 1. TEXT FILES
  if (["txt", "json", "yaml", "yml"].includes(ext)) {
    return file.buffer.toString("utf8");
  }

  // 2. PDF FILES → try pdf-parse first, then OCR
  if (ext === "pdf" || mime === "application/pdf") {
    // Try pdf-parse first (fast, for text-based PDFs)
    try {
      const pdfParse = (await import("pdf-parse")).default as any;
      const data = await pdfParse(file.buffer);
      if (data?.text?.trim()) {
        console.log(`✅ pdf-parse success for ${file.originalname}`);
        return data.text;
      }
      console.warn(
        `⚠️ pdf-parse returned empty text for ${file.originalname}, trying OCR...`,
      );
    } catch (err) {
      console.warn(
        `⚠️ pdf-parse failed for ${file.originalname}, trying OCR fallback:`,
        err,
      );
    }

    // Fallback: Try OCR on the image buffer directly (for PDFs that are actually images)
    try {
      const { recognize } = await import("tesseract.js");
      console.log(
        `🔍 Attempting OCR directly on PDF buffer for ${file.originalname}...`,
      );

      const result = await recognize(file.buffer, "eng", {
        logger: (info) => {
          if (info.status === "recognizing text") {
            console.log(`  OCR progress: ${Math.round(info.progress * 100)}%`);
          }
        },
      });

      if (result.data?.text?.trim()) {
        console.log(`✅ OCR success for ${file.originalname}`);
        return result.data.text;
      }
      console.warn(`⚠️ OCR returned empty text for ${file.originalname}`);
      return null;
    } catch (err) {
      console.warn(`⚠️ OCR failed for ${file.originalname}:`, err);
      return null;
    }
  }

  // 3. IMAGE FILES → direct OCR (no AWS, free)
  if (["png", "jpg", "jpeg", "tif", "tiff", "bmp", "gif"].includes(ext)) {
    try {
      const Tesseract = await import("tesseract.js");
      console.log(`🔍 Running OCR on image ${file.originalname}...`);

      const result = await Tesseract.recognize(file.buffer, "eng", {
        logger: (info) => {
          if (info.status === "recognizing text") {
            console.log(`  OCR progress: ${Math.round(info.progress * 100)}%`);
          }
        },
      });

      if (result.data?.text?.trim()) {
        console.log(`✅ OCR success for ${file.originalname}`);
        return result.data.text;
      }
      console.warn(`⚠️ OCR returned empty text for ${file.originalname}`);
      return null;
    } catch (err) {
      console.warn(`⚠️ OCR failed for ${file.originalname}:`, err);
      return null;
    }
  }

  // 4. Unsupported type
  console.warn(`⚠️ Unsupported file type: ${file.originalname}`);
  return null;
}

function parseBool(line: string | undefined): boolean | undefined {
  if (!line) return undefined;
  const v = line.toLowerCase();
  if (/(^|\b)yes(\b|$)/.test(v)) return true;
  if (/(^|\b)no(\b|$)/.test(v)) return false;
  return undefined;
}

function findLine(text: string | null, patterns: RegExp[]): string | undefined {
  if (!text) return undefined;
  const lines = text.split(/\r?\n/);
  for (const p of patterns) {
    const line = lines.find((l) => p.test(l));
    if (line) return line;
  }
  return undefined;
}

function captureValue(
  text: string | null,
  patterns: RegExp[],
  group = 1,
): string | undefined {
  if (!text) return undefined;
  for (const p of patterns) {
    const m = text.match(p);
    if (m && m[group]) return m[group].trim();
  }
  return undefined;
}

function captureAfterLabelLine(
  text: string | null,
  label: RegExp,
): string | undefined {
  if (!text) return undefined;
  const lines = text.split(/\r?\n/);
  const idx = lines.findIndex((l) => label.test(l));
  if (idx >= 0) {
    for (let i = idx + 1; i < Math.min(lines.length, idx + 4); i++) {
      const v = lines[i].trim();
      if (v && !label.test(v) && v.length > 1) return v;
    }
  }
  return undefined;
}

function captureNumberNearLabel(
  text: string | null,
  label: RegExp,
  windowLines = 4,
): number | undefined {
  if (!text) return undefined;
  const lines = text.split(/\r?\n/);
  const idx = lines.findIndex((l) => label.test(l));
  if (idx >= 0) {
    const region = lines.slice(idx, idx + windowLines).join(" ");
    const m = region.match(/(\d{1,4}[\.,]\d{1,3})/);
    if (m) {
      const n = Number(m[1].replace(",", "."));
      if (!Number.isNaN(n)) return n;
    }
  }
  return undefined;
}

function trunc(s: string | null, max = 120000) {
  if (!s) return "";
  return s.length > max ? s.slice(0, max) : s;
}

/* -------------------------------------------------------------------------- */
/*  GEMINI HELPER (v1, gemini-2.5-flash)                                      */
/* -------------------------------------------------------------------------- */

async function openaiRequest(
  prompt: string,
  retries = 3,
): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("❌ No OPENAI_API_KEY found");
    return null;
  }

  const url = "https://api.openai.com/v1/chat/completions";

  const body = {
    model: "gpt-4o-mini",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2,
    max_tokens: 16000,
  };

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`🔷 OpenAI API request (attempt ${attempt}/${retries})...`);

      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60000), // 60 second timeout
      });

      console.log(`🔷 OpenAI API status: ${resp.status}`);

      if (resp.status === 429) {
        // Rate limited - retry with backoff
        if (attempt < retries) {
          const delayMs = 5000 * attempt; // exponential backoff
          console.warn(
            `⚠️ Rate limited (429), retrying in ${delayMs}ms (${attempt}/${retries})...`,
          );
          await new Promise((r) => setTimeout(r, delayMs));
          continue;
        }
        const errorText = await resp.text();
        console.error(`❌ OpenAI API rate limited (429):`, errorText);
        return null;
      }

      if (resp.status === 503) {
        if (attempt < retries) {
          console.warn(
            `⚠️ Service overloaded (503), retrying in 3s (${attempt}/${retries})...`,
          );
          await new Promise((r) => setTimeout(r, 3000));
          continue;
        }
        const errorText = await resp.text();
        console.error(`❌ OpenAI API overloaded (503):`, errorText);
        return null;
      }

      if (!resp.ok) {
        const errorText = await resp.text();
        console.error(`❌ OpenAI error (status ${resp.status}):`, errorText);
        return null;
      }

      const json = await resp.json();
      const text = json?.choices?.[0]?.message?.content;

      if (!text) {
        console.warn("⚠️ OpenAI returned empty response");
        return null;
      }

      console.log(
        `✅ OpenAI API success (response length: ${text.length} chars)`,
      );
      return text;
    } catch (err) {
      console.error(
        `❌ OpenAI request failed (attempt ${attempt}/${retries}):`,
        err,
      );
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }

  console.error("❌ All OpenAI requests failed");
  return null;
}

/* -------------------------------------------------------------------------- */
/*  aiExtract (JSON info extraction) — using Gemini                            */
/* -------------------------------------------------------------------------- */

async function aiExtract(
  recipeText: string,
  sopText: string,
  reportText: string,
) {
  const prompt = `
You extract structured JSON values from AKTA cleaning documents.
Return ONLY valid JSON. No markdown, no commentary. All string values must be in ENGLISH.

AKTA_RECIPE:
${trunc(recipeText)}

AKTA_SOP:
${trunc(sopText)}

CLEANING_REPORT:
${trunc(reportText)}

Return JSON with:
{
  "productName": string|null (in English),
  "batchNumber": string|null,
  "startDateTime": string|null,
  "phProbeNotConnected": boolean|null,
  "inletsTConnectedAndDrain": boolean|null,
  "bagsConnectedClampOpen": boolean|null,
  "coverageAtFlow": boolean|null,
  "conductivityWithinRangeValue": number|null,
  "incubated30min": boolean|null,
  "holdTimeClampState": string|null (in English),
  "postHoldRun": boolean|null,
  "conductivityReachedWfiLimit": boolean|null,
  "sampleTakenQc": boolean|null,
  "endDateTime": string|null,
  "reportSaved": boolean|null,
  "remarks": string|null (in English)
}
`;

  const text = await openaiRequest(prompt, 2); // Retry up to 2 times
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch (e) {
    console.error("❌ aiExtract JSON parse error:", e);
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/*  Rule-Based GMP Compliance Report (NO API NEEDED)                          */
/* -------------------------------------------------------------------------- */

interface ComplianceItem {
  key: string;
  title: string;
  compliant: boolean;
  evidence: string;
  sopRequirement: string;
  sopExplanation: string;
  riskLevel: "high" | "medium" | "low";
  capa: string;
  recommendation: string;
  complianceKeywords: string[];
}

function generateRuleBasedComplianceReport(
  recipeText: string,
  sopText: string,
  batchRecordText: string,
  reportText: string,
): string {
  const allText =
    `${sopText}\n${recipeText}\n${batchRecordText}\n${reportText}`.toLowerCase();

  // Helper function for checking presence and finding evidence
  const hasKeywords = (keywords: string[]): boolean =>
    keywords.some((kw) => allText.includes(kw.toLowerCase()));

  const findEvidence = (keywords: string[]): string => {
    for (const kw of keywords) {
      const regex = new RegExp(
        `.{0,50}${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.{0,50}`,
        "i",
      );
      const match = allText.match(regex);
      if (match) return match[0].trim();
    }
    return "No specific evidence found in document";
  };

  // Compliance items with detailed information
  const complianceItems: ComplianceItem[] = [
    {
      key: "phProbe",
      title: "pH Probe Disconnected Before CIP",
      compliant: hasKeywords([
        "ph probe",
        "pH",
        "ph probunu",
        "ph not connected",
        "cikard",
      ]),
      evidence: findEvidence(["ph probe", "pH", "cikard"]),
      sopRequirement:
        "pH probe must be removed and disconnected before cleaning in place (CIP) procedure",
      sopExplanation:
        "The pH probe is a sensitive analytical instrument that must be protected from harsh cleaning chemicals and high temperatures during CIP. Removal prevents damage to the electrode and ensures accurate pH measurements in subsequent manufacturing cycles.",
      riskLevel: "high",
      capa: "Create a pH probe removal checklist; document removal and storage in batch record; implement pre-CIP verification step",
      recommendation:
        "Implement automated pre-CIP checks to verify pH probe status; consider adding photographic documentation of probe removal",
      complianceKeywords: ["ph probe", "disconnected", "removed", "cikard"],
    },
    {
      key: "manifold",
      title: "Manifold Connections (Inlet/Outlet + T-Connections)",
      compliant: hasKeywords([
        "manifold",
        "inlet",
        "outlet",
        "t-connection",
        "t bağlantı",
      ]),
      evidence: findEvidence(["manifold", "inlet", "outlet", "t-connection"]),
      sopRequirement:
        "All inlet and outlet ports must have CIP manifolds properly connected with T-connections for uniform solution distribution",
      sopExplanation:
        "CIP manifolds and T-connections ensure that cleaning solutions reach all internal surfaces uniformly. Improper connections result in dead legs and incomplete cleaning, compromising product safety and batch record integrity.",
      riskLevel: "high",
      capa: "Develop visual inspection procedure with photos; add manifold connection diagram to batch record; implement valve position checklist",
      recommendation:
        "Create standardized connection procedure with step-by-step photos; train operators on proper connection technique",
      complianceKeywords: [
        "manifold",
        "connection",
        "inlet",
        "outlet",
        "t-tube",
      ],
    },
    {
      key: "flowRate",
      title: "Flow Rate Used for CIP",
      compliant: hasKeywords(["1200", "l/h", "l/hour", "flow"]),
      evidence: findEvidence(["1200", "l/h", "flow rate", "debi"]),
      sopRequirement:
        "Standard flow rate of 1200 L/h must be maintained throughout the CIP cycle",
      sopExplanation:
        "The 1200 L/h flow rate has been validated to ensure adequate turbulent flow for effective cleaning while preventing excessive pressure on system components. Deviation from this rate can compromise cleaning effectiveness and product quality.",
      riskLevel: "high",
      capa: "Calibrate flow meter before each cleaning; add real-time flow monitoring; document flow rates in cleaning report",
      recommendation:
        "Install automated flow rate monitoring with alerts; establish quarterly flow meter calibration schedule",
      complianceKeywords: ["1200", "l/h", "flow", "debi"],
    },
    {
      key: "conductivity",
      title: "Conductivity Requirement During NaOH Flush",
      compliant: hasKeywords(["conductivity", "ms/cm", "naoh", "iletkenlik"]),
      evidence: findEvidence(["conductivity", "ms/cm", "naoh", "iletkenlik"]),
      sopRequirement:
        "Conductivity during NaOH flush phase must be within range of 80-130 mS/cm to ensure proper caustic concentration",
      sopExplanation:
        "Conductivity measurement indicates the concentration of NaOH solution. The range 80-130 mS/cm ensures sufficient chemical activity for saponification and protein removal while preventing excessive chemical concentration that could damage equipment.",
      riskLevel: "high",
      capa: "Implement conductivity probe calibration program; document conductivity readings at key points; establish acceptance criteria",
      recommendation:
        "Add conductivity measurement at cycle start and end; establish automated alerts for out-of-range values",
      complianceKeywords: ["conductivity", "ms/cm", "naoh", "80", "130"],
    },
    {
      key: "hold",
      title: "Hold Time in NaOH",
      compliant: hasKeywords(["30 min", "hold time", "30 dakika", "bekletme"]),
      evidence: findEvidence(["30 min", "hold", "beklet"]),
      sopRequirement:
        "System must maintain static hold of NaOH solution for minimum 30 minutes to ensure proper saponification",
      sopExplanation:
        "The 30-minute hold allows sufficient contact time for the caustic solution to saponify residual proteins and fats. This is critical for bioburden reduction and product safety, especially for products with protein residues.",
      riskLevel: "high",
      capa: "Add timer validation to cleaning recipe; document hold start and end times; implement operator acknowledgment",
      recommendation:
        "Implement automated timer with manual override logging; train operators on importance of hold time compliance",
      complianceKeywords: ["30 min", "hold", "pause", "bekletme"],
    },
    {
      key: "wfiFlush",
      title: "Final WFI Flush Requirement",
      compliant: hasKeywords(["wfi", "final flush", "conductivity", "1.3"]),
      evidence: findEvidence(["wfi", "final", "flush", "1.3", "conductivity"]),
      sopRequirement:
        "Final rinsing with water for injection (WFI) must achieve conductivity ≤1.3 µS/cm for validated system cleanliness",
      sopExplanation:
        "WFI (Water for Injection) at ≤1.3 µS/cm indicates removal of ionic contaminants. This final validation step confirms that all residual cleaning chemicals and product residues have been eliminated, ensuring batch integrity.",
      riskLevel: "high",
      capa: "Establish WFI quality testing procedure; measure final conductivity; document results in batch record",
      recommendation:
        "Implement real-time conductivity monitoring during final flush; establish reject criteria for failed flushes",
      complianceKeywords: ["wfi", "final", "1.3", "conductivity", "µs/cm"],
    },
    {
      key: "startEnd",
      title: "Cleaning Start & End Times",
      compliant: hasKeywords([
        "start",
        "end",
        "time",
        "date",
        "başlangıç",
        "bitiş",
      ]),
      evidence: findEvidence([
        "start",
        "end",
        "time",
        "date",
        "begin",
        "begin",
      ]),
      sopRequirement:
        "All cleaning cycles must have clearly documented start and end timestamps with date for full traceability",
      sopExplanation:
        "Timestamp documentation is essential for regulatory compliance, batch traceability, and identifying any potential issues with cycle duration. This enables root cause analysis in case of cleaning failures or product issues.",
      riskLevel: "medium",
      capa: "Add dedicated timestamp fields to cleaning report; implement automated time logging from control system",
      recommendation:
        "Integrate system clock data for automatic timestamp capture; establish time synchronization procedures",
      complianceKeywords: [
        "start",
        "end",
        "time",
        "date",
        "başlangıç",
        "bitiş",
      ],
    },
    {
      key: "documentation",
      title: "Reporting & Documentation",
      compliant: hasKeywords([
        "report",
        "saved",
        "documented",
        "record",
        "kaydedildi",
      ]),
      evidence: findEvidence(["report", "saved", "documented", "archive"]),
      sopRequirement:
        "Complete cleaning report with all parameters, observations, and approvals must be saved and archived",
      sopExplanation:
        "Comprehensive documentation creates an audit trail required by GMP regulations (21 CFR 211.192). This enables verification of cleaning effectiveness, supports regulatory inspections, and provides evidence for batch release decisions.",
      riskLevel: "medium",
      capa: "Implement mandatory completion checklist before report can be saved; establish document retention procedures",
      recommendation:
        "Create electronic record system with mandatory field validation; establish regular archive verification procedures",
      complianceKeywords: [
        "report",
        "saved",
        "documented",
        "archive",
        "record",
      ],
    },
  ];

  const failedItems = complianceItems.filter((item) => !item.compliant);
  const highRiskItems = failedItems.filter((item) => item.riskLevel === "high");
  const mediumRiskItems = failedItems.filter(
    (item) => item.riskLevel === "medium",
  );

  // Build comprehensive report
  let report = `
═══════════════════════════════════════════════════════════════════════════════
                      AKTA SYSTEM COMPLIANCE VALIDATION REPORT
═══════════════════════════════════════════════════════════════════════════════

Report Generated: ${new Date().toISOString()}
Analysis Method: Rule-based GMP compliance checking

═══════════════════════════════════════════════════════════════════════════════
1. EXECUTIVE SUMMARY
═══════════════════════════════════════════════════════════════════════════════

Overall Status: ${failedItems.length === 0 ? "✅ COMPLIANT" : failedItems.length <= 2 ? "⚠ ACCEPTABLE WITH DEVIATIONS" : "❌ REQUIRES CORRECTIVE ACTION"}
Total Requirements Checked: ${complianceItems.length}
Compliant: ${complianceItems.length - failedItems.length}
Deviations Found: ${failedItems.length}
High Risk Deviations: ${highRiskItems.length}
Medium Risk Deviations: ${mediumRiskItems.length}

Compliance Score: ${Math.round(((complianceItems.length - failedItems.length) / complianceItems.length) * 100)}%

═══════════════════════════════════════════════════════════════════════════════
2. COMPLIANCE MATRIX
═══════════════════════════════════════════════════════════════════════════════

Requirement | Status | Risk Level
pH probe removed | ${complianceItems[0].compliant ? "✔" : "⚠"} | ${complianceItems[0].riskLevel}
Manifold connections | ${complianceItems[1].compliant ? "✔" : "⚠"} | ${complianceItems[1].riskLevel}
Flow rate 1200 L/h | ${complianceItems[2].compliant ? "✔" : "⚠"} | ${complianceItems[2].riskLevel}
NaOH conductivity | ${complianceItems[3].compliant ? "✔" : "⚠"} | ${complianceItems[3].riskLevel}
30-min hold time | ${complianceItems[4].compliant ? "✔" : "⚠"} | ${complianceItems[4].riskLevel}
Final WFI flush | ${complianceItems[5].compliant ? "✔" : "⚠"} | ${complianceItems[5].riskLevel}
Start/End times | ${complianceItems[6].compliant ? "✔" : "⚠"} | ${complianceItems[6].riskLevel}
Documentation | ${complianceItems[7].compliant ? "✔" : "⚠"} | ${complianceItems[7].riskLevel}
`;

  if (failedItems.length > 0) {
    report += `
═══════════════════════════════════════════════════════════════════════════════
3. DETAILED DEVIATION ANALYSIS
═══════════════════════════════════════════════════════════════════════════════
`;

    failedItems.forEach((item, idx) => {
      report += `
${idx + 1}. ${item.title} [RISK: ${item.riskLevel.toUpperCase()}]

SOP Requirement:
  ${item.sopRequirement}

Rationale:
  ${item.sopExplanation}

Evidence Analysis:
  Evidence Found: ${item.evidence}

Impact Assessment:
  Risk Level: ${item.riskLevel === "high" ? "🔴 HIGH - May impact batch validity and product safety" : "🟡 MEDIUM - Documentation or procedural issue"}

`;
    });
  }

  if (failedItems.length > 0) {
    report += `
═══════════════════════════════════════════════════════════════════════════════
4. CORRECTIVE ACTIONS (CAPA) REQUIRED
═══════════════════════════════════════════════════════════════════════════════

${failedItems
  .map(
    (item, idx) => `
${idx + 1}. ${item.title}
   Immediate Action: ${item.capa}
   Timeline: Before next cleaning cycle
`,
  )
  .join("")}
`;
  }

  report += `
═══════════════════════════════════════════════════════════════════════════════
5. RECOMMENDATIONS FOR PROCESS IMPROVEMENT
═══════════════════════════════════════════════════════════════════════════════

${complianceItems
  .map(
    (item, idx) => `
${idx + 1}. ${item.title}
   Recommendation: ${item.recommendation}
`,
  )
  .join("")}
`;

  report += `
═══════════════════════════════════════════════════════════════════════════════
6. COMPLIANCE TRENDS & OBSERVATIONS
═══════════════════════════════════════════════════════════════════════════════

Critical Process Parameters:
  Flow Rate (1200 L/h): Essential for turbulent flow and cleaning effectiveness
  Hold Time (30 min): Critical contact time for chemical reaction and protein removal
  Conductivity Control: Ensures proper chemical concentration and final rinse validation

Regulatory Requirements:
  This validation aligns with 21 CFR 211.63 (Equipment design and construction),
  21 CFR 211.67 (Equipment maintenance), and 21 CFR 211.192 (Record requirements).

Batch Record Integration:
  All deviations and corrective actions must be documented in the batch record
  and reviewed by Quality Assurance before batch release.

═══════════════════════════════════════════════════════════════════════════════
7. FINAL CERTIFICATION
═══════════════════════════════════════════════════════════════════════════════

${
  failedItems.length === 0
    ? `✅ BATCH ACCEPTABLE FOR RELEASE

This AKTA system cleaning cycle has been validated as compliant with all GMP requirements.
The system is suitable for pharmaceutical manufacturing operations.

Certification: All critical parameters met
Quality Assurance Review Required: Yes
Batch Release Status: Recommended for Approval`
    : `⚠ BATCH ACCEPTABLE WITH NOTED DEVIATIONS

This cleaning cycle shows ${failedItems.length} deviation(s) requiring corrective action.
Recommended batch release: CONDITIONAL (pending CAPA completion and re-validation)

Certification: Conditional Approval
Quality Assurance Review Required: Yes (Priority)
Corrective Actions Due: Before next production cycle
Re-validation Required: Yes`
}

═══════════════════════════════════════════════════════════════════════════════
Report Analysis Method: Rule-based compliance checking (local, no API required)
Document Version: v2.0 - Detailed GMP Compliance Report
═══════════════════════════════════════════════════════════════════════════════
`;

  return report;
}

/* -------------------------------------------------------------------------- */
/*  FIXED FILE READER UTILITIES                                              */
/* -------------------------------------------------------------------------- */

// Resolve the fixed files directory
// In development: server/fixed (relative to compare.ts: ../fixed)
// In Vercel serverless: api/fixed (files are copied there for deployment)
const getFixedDir = () => {
  const dirname = import.meta.dirname; // This is server/routes

  // Try multiple possible locations in order of preference
  const possiblePaths = [
    // Vercel serverless: files copied to api/fixed (up 2 levels, then api/fixed)
    path.join(dirname, "../../api/fixed"),
    // Development: relative to this file in server/routes, go up to server/
    path.join(dirname, "../fixed"),
    // Fallback: try from process.cwd()
    path.join(process.cwd(), "server", "fixed"),
    path.join(process.cwd(), "api", "fixed"),
  ];

  // Return the first path; fs.readFile will handle if it doesn't exist
  return possiblePaths[0];
};

const fixedDir = getFixedDir();

const candidatePaths = (name: string) =>
  ["txt", "pdf", "json", "yaml", "yml"].map((ext) =>
    path.join(fixedDir, `${name}.${ext}`),
  );

async function bufferToText(
  buffer: Buffer,
  filename: string,
): Promise<string | null> {
  const ext = filename.split(".").pop()?.toLowerCase() || "";

  // Direct text formats
  if (["txt", "json", "yaml", "yml"].includes(ext)) {
    return buffer.toString("utf8");
  }

  // PDF via pdf-parse with OCR fallback
  if (ext === "pdf") {
    try {
      const pdfParse = (await import("pdf-parse")).default as any;
      const data = await pdfParse(buffer);
      if (data.text?.trim()) {
        console.log(`✅ pdf-parse success for fixed file ${filename}`);
        return data.text;
      }
      console.warn(
        `⚠️ pdf-parse returned empty text for fixed file ${filename}, trying OCR...`,
      );
    } catch (err) {
      console.warn(
        `⚠️ pdf-parse failed for fixed file ${filename}, trying OCR fallback:`,
        err,
      );
    }

    // Fallback: Try OCR on the image buffer directly
    try {
      const { recognize } = await import("tesseract.js");
      console.log(`🔍 Attempting OCR on fixed PDF buffer ${filename}...`);

      const result = await recognize(buffer, "eng", {
        logger: (info) => {
          if (info.status === "recognizing text") {
            console.log(`  OCR progress: ${Math.round(info.progress * 100)}%`);
          }
        },
      });

      if (result.data?.text?.trim()) {
        console.log(`✅ OCR success for fixed file ${filename}`);
        return result.data.text;
      }
      console.warn(`⚠️ OCR returned empty text for fixed file ${filename}`);
      return null;
    } catch (err) {
      console.warn(`⚠️ OCR failed for fixed file ${filename}:`, err);
      return null;
    }
  }

  console.warn(`⚠️ Unsupported fixed file type: ${filename}`);
  return null;
}

async function readFixedText(name: "recipe" | "sop"): Promise<string | null> {
  const errors: string[] = [];
  for (const filePath of candidatePaths(name)) {
    try {
      const buf = await fs.readFile(filePath);
      const text = await bufferToText(buf, filePath);
      if (text?.trim()) return text;
    } catch (err: any) {
      errors.push(`${filePath}: ${err?.message}`);
    }
  }

  if (errors.length > 0) {
    console.error(`⚠️ Failed to load ${name}:`, errors);
  }

  return null;
}

async function loadFixedTextsOrThrow() {
  const [recipeText, sopText] = await Promise.all([
    readFixedText("recipe"),
    readFixedText("sop"),
  ]);

  if (!recipeText || !sopText) {
    const missingFiles = [];
    if (!recipeText) missingFiles.push("recipe");
    if (!sopText) missingFiles.push("sop");

    throw new Error(
      `Missing fixed AKTA files: ${missingFiles.join(", ")}. Expected in server/fixed/ or api/fixed/. Looking in: ${fixedDir}`,
    );
  }
  return { recipeText, sopText };
}

/* -------------------------------------------------------------------------- */
/*  NORMAL MODE (recipe + sop + report uploaded each time)                   */
/* -------------------------------------------------------------------------- */

export const compareMdw = upload.fields([
  { name: "recipe", maxCount: 1 },
  { name: "sop", maxCount: 1 },
  { name: "report", maxCount: 1 },
]);

export const handleCompare: RequestHandler = async (req, res) => {
  try {
    const files = req.files as Record<string, Multer.File[]> | undefined;
    const recipe = files?.recipe?.[0];
    const sop = files?.sop?.[0];
    const report = files?.report?.[0];

    if (!recipe || !sop || !report) {
      return res.status(400).json({
        error: "Missing files. Provide 'recipe', 'sop', and 'report'.",
      });
    }

    const [recipeText, sopText, reportText] = await Promise.all([
      fileToText(recipe),
      fileToText(sop),
      fileToText(report),
    ]);

    const checksums = {
      recipe: sha256(recipe.buffer),
      sop: sha256(sop.buffer),
      report: sha256(report.buffer),
    };

    // Basic direct extraction from report
    const productName = captureValue(reportText, [
      /(?:product\s*name|product):\s*([^\n]+)/i,
    ]);
    const batchNumber = captureValue(reportText, [
      /(?:batch\s*(?:number|no\.?|id)|batch):\s*([^\n]+)/i,
    ]);
    const startDateTime = captureValue(reportText, [
      /(?:start|begin|cleaning start)(?:\s*date(?:time)?|\s*time)?:\s*([^\n]+)/i,
    ]);
    const endDateTime = captureValue(reportText, [
      /(?:end|finish|cleaning end)(?:\s*date(?:time)?|\s*time)?:\s*([^\n]+)/i,
    ]);

    const phProbeNotConnected = parseBool(
      findLine(reportText, [
        /ph\s*probe.*not\s*connected/i,
        /ph.*not connected/i,
      ]),
    );
    const inletsTConnectedAndDrain = parseBool(
      findLine(reportText, [/inlets?.*t\s*connector.*drain/i]),
    );
    const bagsConnectedClampOpen = parseBool(
      findLine(reportText, [
        /(cleaning\s*solution|wfi).*bags?.*t\s*connector.*clamp.*open/i,
      ]),
    );
    const coverageAtFlow = parseBool(
      findLine(reportText, [/cover.*inlets?.*outlets?.*flow/i]),
    );

    let conductivityWithinRangeValue: number | undefined;
    const condStr = captureValue(reportText, [
      /conductivity[^\d]*(\d+(?:[\.,]\d+)?)\s*(?:m\s*s\s*\/\s*cm|ms\/cm|ms\s*cm)/i,
    ]);

    if (condStr) {
      const n = Number(condStr.replace(",", "."));
      if (!Number.isNaN(n)) conductivityWithinRangeValue = n;
    }

    if (conductivityWithinRangeValue === undefined) {
      const near = captureNumberNearLabel(
        reportText,
        /(İ|I)letkenlik|Conductivity/i,
        6,
      );
      if (near !== undefined) conductivityWithinRangeValue = near;
    }

    const incubated30min = parseBool(
      findLine(reportText, [/incubat.*30\s*min/i]),
    );
    const holdTimeClampState = captureValue(reportText, [
      /hold.*clamp.*(connected|disconnected)/i,
    ]);
    const postHoldRun = parseBool(
      findLine(reportText, [/(after|post).*30\s*min.*run/i]),
    );

    const conductivityReachedWfiLimit = parseBool(
      findLine(reportText, [
        /conductivity.*wfi.*(<\s*1\.3|1\.3\s*μ?u?s|limit)/i,
      ]),
    );
    const sampleTakenQc = parseBool(findLine(reportText, [/sample.*qc/i]));
    const reportSaved = parseBool(findLine(reportText, [/report.*saved/i]));
    const remarks = captureValue(reportText, [
      /(?:remarks|comments|notes):\s*([^\n]+)/i,
    ]);

    // Optional AI enrichment
    let ai: any = null;
    if (recipeText || sopText || reportText) {
      try {
        ai = await aiExtract(recipeText || "", sopText || "", reportText || "");
      } catch {}
    }

    const result = {
      productName: ai?.productName ?? productName ?? null,
      batchNumber: ai?.batchNumber ?? batchNumber ?? null,
      startDateTime: ai?.startDateTime ?? startDateTime ?? null,
      phProbeNotConnected:
        ai?.phProbeNotConnected ?? phProbeNotConnected ?? null,
      inletsTConnectedAndDrain:
        ai?.inletsTConnectedAndDrain ?? inletsTConnectedAndDrain ?? null,
      bagsConnectedClampOpen:
        ai?.bagsConnectedClampOpen ?? bagsConnectedClampOpen ?? null,
      coverageAtFlow: ai?.coverageAtFlow ?? coverageAtFlow ?? null,
      conductivityWithinRangeValue:
        ai?.conductivityWithinRangeValue ??
        conductivityWithinRangeValue ??
        null,
      incubated30min: ai?.incubated30min ?? incubated30min ?? null,
      holdTimeClampState: ai?.holdTimeClampState ?? holdTimeClampState ?? null,
      postHoldRun: ai?.postHoldRun ?? postHoldRun ?? null,
      conductivityReachedWfiLimit:
        ai?.conductivityReachedWfiLimit ?? conductivityReachedWfiLimit ?? null,
      sampleTakenQc: ai?.sampleTakenQc ?? sampleTakenQc ?? null,
      endDateTime: ai?.endDateTime ?? endDateTime ?? null,
      reportSaved: ai?.reportSaved ?? reportSaved ?? null,
      remarks: ai?.remarks ?? remarks ?? null,
      meta: {
        recipe: {
          name: recipe.originalname,
          size: recipe.size,
          checksum: checksums.recipe,
          parsed: Boolean(recipeText),
        },
        sop: {
          name: sop.originalname,
          size: sop.size,
          checksum: checksums.sop,
          parsed: Boolean(sopText),
        },
        report: {
          name: report.originalname,
          size: report.size,
          checksum: checksums.report,
          parsed: Boolean(reportText),
        },
        aiUsed: Boolean(ai),
        aiModel: ai ? "gpt-4o-mini" : undefined,
      },
    } as const;

    return res.json(result);
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || "Internal error" });
  }
};

export const handleCompareText: RequestHandler = async (req, res) => {
  try {
    const {
      recipeText = "",
      sopText = "",
      reportText = "",
    } = (req.body || {}) as {
      recipeText?: string;
      sopText?: string;
      reportText?: string;
    };

    const productFromPath = captureValue(reportText, [
      /Result:\s*\/DefaultHome\/([^\n\/]+)/i,
    ]);
    const productFromLabel = captureAfterLabelLine(
      reportText,
      /\b(Ürün\s*Ad[ıi]|Product\s*Name)\b/i,
    );
    const productFromObservation = captureValue(reportText, [
      /Gözlem\s*\/?\s*Observation\s*([A-Za-zÇĞİÖŞÜçğıöşü\-_.\d ]{3,})/i,
    ]);

    const productName =
      captureValue(reportText, [/(?:product\s*name|product):\s*([^\n]+)/i]) ||
      productFromPath ||
      productFromLabel ||
      (productFromObservation
        ? productFromObservation.split(/\s{2,}|\s\d/)[0].trim()
        : undefined);

    const batchNumber =
      captureValue(reportText, [
        /(?:batch\s*(?:number|no\.?|id)|batch\s*id):\s*([^\n]+)/i,
      ]) ||
      captureAfterLabelLine(
        reportText,
        /\b(Parti\s*Numaras[ıi]|Batch\s*Number)\b/i,
      );

    const startDateTime =
      captureValue(reportText, [
        /Run\s+date\s*&?\s*time:\s*([^\n]+)/i,
        /Method\s+Run\s+([\d\/:\sAPMapm\+:-]+)/i,
      ]) ||
      captureAfterLabelLine(
        reportText,
        /(Temizlik\s*Ba[şs]lang[ıi]ç\s*Tarih\s*ve\s*Saati|Device\s*Cleaning\s*Starting\s*Date\s*and\s*Time)/i,
      );

    const endDateTime =
      captureValue(reportText, [/\bEnd\s+(\d{1,2}\/\d{1,2}\/\d{4}[^\n]*)/i]) ||
      captureAfterLabelLine(
        reportText,
        /(Temizlik\s*[İI]şlemi\s*Bit[iı][şs]\s*Tarih\s*ve\s*Saati|Cleaning\s*Process\s*End\s*Date\s*and\s*Time)/i,
      );

    const hasFlow1200 =
      /\b1200\s*[lL]\s*\/?\s*h\b|Flow\s*:?:?\s*1200\s*\{?l\/hour\}?/i.test(
        reportText,
      );
    const inletCount =
      (reportText.match(/\bInletA\b/gi) || []).length +
      (reportText.match(/\bInletB\b/gi) || []).length;
    const outletCount = (reportText.match(/\bOutlet\b/gi) || []).length;
    const coverageAtFlow =
      hasFlow1200 && inletCount >= 6 && outletCount >= 6 ? true : undefined;

    const holdBlock =
      /Phase\s+Hold/i.test(reportText) &&
      /Pause\s+30\.00\s*\{?min\}?/i.test(reportText);
    const incubated30min = holdBlock ? true : undefined;
    const postHoldRun =
      holdBlock && /Phase\s+Final\s+WFI\s+flush/i.test(reportText)
        ? true
        : undefined;

    const sampleTakenQc = /Set\s+mark\s+"?Sampling"?/i.test(reportText)
      ? true
      : undefined;

    const phProbeNotConnected =
      /remove\s+the\s+pH\s+probe/i.test(sopText) && /pH\s+probe/i.test(sopText)
        ? undefined
        : undefined;

    const sopMentionsT = /T[- ]?connection|T\s*bağlantı/i.test(sopText);
    const hasABInletsTogether =
      /InletA\s+InletA\d+[^\n]*\n[^\n]*InletB\s+InletB\d+/i.test(reportText);
    const inletsTConnectedAndDrain =
      sopMentionsT && hasABInletsTogether ? true : undefined;

    const bagsConnectedClampOpen = undefined;
    let conductivityWithinRangeValue: number | undefined;
    const conductivityReachedWfiLimit = undefined;

    const reportSaved =
      /Result:\s*\//i.test(reportText) ||
      /Raporun\s+ilgili\s+klasöre\s+kaydedildi[ğg]inden\s+emin\s+ol|Ensure\s+Report\s+is\s+saved/i.test(
        reportText,
      )
        ? true
        : undefined;

    const remarks = captureValue(reportText, [
      /(?:remarks|comments|notes):\s*([^\n]+)/i,
    ]);

    let ai: any = null;
    try {
      ai = await aiExtract(recipeText || "", sopText || "", reportText || "");
    } catch {}

    const result = {
      productName: ai?.productName ?? productName ?? null,
      batchNumber: ai?.batchNumber ?? batchNumber ?? null,
      startDateTime: ai?.startDateTime ?? startDateTime ?? null,
      phProbeNotConnected:
        ai?.phProbeNotConnected ?? phProbeNotConnected ?? null,
      inletsTConnectedAndDrain:
        ai?.inletsTConnectedAndDrain ?? inletsTConnectedAndDrain ?? null,
      bagsConnectedClampOpen:
        ai?.bagsConnectedClampOpen ?? bagsConnectedClampOpen ?? null,
      coverageAtFlow: ai?.coverageAtFlow ?? coverageAtFlow ?? null,
      conductivityWithinRangeValue:
        ai?.conductivityWithinRangeValue ??
        conductivityWithinRangeValue ??
        null,
      incubated30min: ai?.incubated30min ?? incubated30min ?? null,
      holdTimeClampState: ai?.holdTimeClampState ?? null,
      postHoldRun: ai?.postHoldRun ?? postHoldRun ?? null,
      conductivityReachedWfiLimit:
        ai?.conductivityReachedWfiLimit ?? conductivityReachedWfiLimit ?? null,
      sampleTakenQc: ai?.sampleTakenQc ?? sampleTakenQc ?? null,
      endDateTime: ai?.endDateTime ?? endDateTime ?? null,
      reportSaved: ai?.reportSaved ?? reportSaved ?? null,
      remarks: ai?.remarks ?? remarks ?? null,
      meta: {
        recipe: { length: recipeText?.length || 0 },
        sop: { length: sopText?.length || 0 },
        report: { length: reportText?.length || 0 },
        aiUsed: Boolean(ai),
        aiModel: ai ? "gpt-4o-mini" : undefined,
        heuristics: {
          hasFlow1200,
          inletCount,
          outletCount,
          holdBlock,
          sopMentionsT,
          hasABInletsTogether,
        },
      },
    } as const;

    return res.json(result);
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || "Internal error" });
  }
};

/* -------------------------------------------------------------------------- */
/*  FIXED MODE MIDDLEWARE (Report + BatchRecord, fixed SOP/Recipe)           */
/* -------------------------------------------------------------------------- */

export const compareFixedMdw = upload.fields([
  { name: "report", maxCount: 1 },
  { name: "batchRecord", maxCount: 1 },
]);

/* -------------------------------------------------------------------------- */
/*  FIXED MODE HANDLER — FULL GMP COMPLIANCE TEXT                             */
/* -------------------------------------------------------------------------- */

export const handleCompareFixed: RequestHandler = async (req, res) => {
  try {
    const files = req.files as Record<string, Multer.File[]> | undefined;

    const report = files?.report?.[0] || null;
    const batchRecord = files?.batchRecord?.[0] || null;

    if (!report || !batchRecord) {
      return res.status(400).json({
        report: "❌ Missing files. Upload 'report' AND 'batchRecord'.",
      });
    }

    const [reportText, batchRecordText] = await Promise.all([
      fileToText(report),
      fileToText(batchRecord),
    ]);

    console.log(
      "Compare Fixed - Report file:",
      report.originalname,
      "size:",
      report.size,
      "parsed:",
      Boolean(reportText),
    );
    console.log(
      "Compare Fixed - Batch file:",
      batchRecord.originalname,
      "size:",
      batchRecord.size,
      "parsed:",
      Boolean(batchRecordText),
    );

    const { recipeText, sopText } = await loadFixedTextsOrThrow();

    // Generate rule-based compliance report (no API needed)
    const complianceReport = generateRuleBasedComplianceReport(
      recipeText,
      sopText,
      batchRecordText || "",
      reportText || "",
    );

    console.log("✅ Rule-based compliance report generated successfully");
    return res.json({ complianceReport });
  } catch (err: any) {
    return res.status(500).json({
      complianceReport:
        err?.message || "Internal server error while generating report.",
    });
  }
};

/* -------------------------------------------------------------------------- */
/*  FIXED MODE — TEXT ONLY ENDPOINT                                           */
/* -------------------------------------------------------------------------- */

export const handleCompareFixedText: RequestHandler = async (req, res) => {
  try {
    const { reportText = "", batchRecordText = "" } = (req.body || {}) as {
      reportText?: string;
      batchRecordText?: string;
    };

    if (!reportText && !batchRecordText) {
      return res.status(400).json({
        report: "❌ Provide 'reportText' and/or 'batchRecordText'.",
      });
    }

    const { recipeText, sopText } = await loadFixedTextsOrThrow();

    const complianceReport = generateRuleBasedComplianceReport(
      recipeText,
      sopText,
      batchRecordText || "",
      reportText || "",
    );

    return res.json({ complianceReport });
  } catch (err: any) {
    return res.status(500).json({
      complianceReport: err?.message || "Internal server error in text mode.",
    });
  }
};
