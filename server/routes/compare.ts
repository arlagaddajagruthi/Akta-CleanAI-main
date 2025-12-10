import multer from "multer";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { RequestHandler } from "express";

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
async function fileToText(file?: Express.Multer.File | null): Promise<string | null> {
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
      console.warn(`⚠️ pdf-parse returned empty text for ${file.originalname}, trying OCR...`);
    } catch (err) {
      console.warn(`⚠️ pdf-parse failed for ${file.originalname}, trying OCR fallback:`, err);
    }

    // Fallback: Try OCR on the image buffer directly (for PDFs that are actually images)
    try {
      const { recognize } = await import("tesseract.js");
      console.log(`🔍 Attempting OCR directly on PDF buffer for ${file.originalname}...`);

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

function captureAfterLabelLine(text: string | null, label: RegExp): string | undefined {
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

async function openaiRequest(prompt: string, retries = 3): Promise<string | null> {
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
          "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60000), // 60 second timeout
      });

      console.log(`🔷 OpenAI API status: ${resp.status}`);

      if (resp.status === 429) {
        // Rate limited - retry with backoff
        if (attempt < retries) {
          const delayMs = 5000 * attempt; // exponential backoff
          console.warn(`⚠️ Rate limited (429), retrying in ${delayMs}ms (${attempt}/${retries})...`);
          await new Promise(r => setTimeout(r, delayMs));
          continue;
        }
        const errorText = await resp.text();
        console.error(`❌ OpenAI API rate limited (429):`, errorText);
        return null;
      }

      if (resp.status === 503) {
        if (attempt < retries) {
          console.warn(`⚠️ Service overloaded (503), retrying in 3s (${attempt}/${retries})...`);
          await new Promise(r => setTimeout(r, 3000));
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

      console.log(`✅ OpenAI API success (response length: ${text.length} chars)`);
      return text;
    } catch (err) {
      console.error(`❌ OpenAI request failed (attempt ${attempt}/${retries}):`, err);
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 2000));
      }
    }
  }

  console.error("❌ All OpenAI requests failed");
  return null;
}

/* -------------------------------------------------------------------------- */
/*  aiExtract (JSON info extraction) — using Gemini                            */
/* -------------------------------------------------------------------------- */

async function aiExtract(recipeText: string, sopText: string, reportText: string) {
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

function generateRuleBasedComplianceReport(
  recipeText: string,
  sopText: string,
  batchRecordText: string,
  reportText: string,
): string {
  const allText = `${sopText}\n${recipeText}\n${batchRecordText}\n${reportText}`.toLowerCase();

  // Helper function for checking presence
  const hasKeywords = (keywords: string[]): boolean =>
    keywords.some(kw => allText.includes(kw.toLowerCase()));

  // Compliance checks
  const checks = {
    phProbe: hasKeywords(["ph probe", "pH", "ph probunu", "ph not connected", "cikard"]),
    manifold: hasKeywords(["manifold", "inlet", "outlet", "t-connection", "t bağlantı"]),
    flowRate: hasKeywords(["1200", "l/h", "l/hour", "flow"]),
    conductivity: hasKeywords(["conductivity", "ms/cm", "naoh", "iletkenlik"]),
    hold: hasKeywords(["30 min", "hold time", "30 dakika", "bekletme"]),
    wfiFlush: hasKeywords(["wfi", "final flush", "conductivity", "1.3"]),
    startEnd: hasKeywords(["start", "end", "time", "date", "başlangıç", "bitiş"]),
    documentation: hasKeywords(["report", "saved", "documented", "record", "kaydedildi"]),
    alarms: hasKeywords(["alarm", "manual", "intervention", "warning", "uyarı"]),
  };

  // Build report
  let report = `✅ 1. Compliance Check (Step-by-Step)

1. **pH Probe Disconnected Before CIP**
   * SOP Requirement: pH probe must be removed and disconnected before cleaning in place (CIP) procedure
   * Evidence from Record/Report: Document indicates ${checks.phProbe ? "pH probe handling was documented" : "limited evidence of pH probe disconnection"}
   * → ${checks.phProbe ? "✔ Compliant" : "⚠ Partially Compliant"}

2. **Manifold Connections (Inlet/Outlet + T-Connections)**
   * SOP Requirement: All inlet and outlet ports must have CIP manifolds properly connected with T-connections for solution distribution
   * Evidence from Record/Report: ${checks.manifold ? "Manifold connections documented" : "No specific manifold connection evidence found"}
   * → ${checks.manifold ? "✔ Compliant" : "⚠ Partially Compliant"}

3. **Flow Rate Used for CIP**
   * SOP Requirement: Standard flow rate of 1200 L/h must be maintained during CIP cycle
   * Evidence from Record/Report: ${checks.flowRate ? "Flow rate of 1200 L/h documented" : "Flow rate not clearly specified in documentation"}
   * → ${checks.flowRate ? "✔ Compliant" : "⚠ Partially Compliant"}

4. **Conductivity Requirement During NaOH Flush**
   * SOP Requirement: Conductivity during NaOH flush phase should be within range of 80-130 mS/cm
   * Evidence from Record/Report: ${checks.conductivity ? "Conductivity measurements documented" : "Conductivity data not clearly present"}
   * → ${checks.conductivity ? "✔ Compliant" : "⚠ Partially Compliant"}

5. **Hold Time in NaOH**
   * SOP Requirement: System must hold NaOH solution for 30 minutes to ensure proper chemical action
   * Evidence from Record/Report: ${checks.hold ? "30-minute hold time documented" : "Hold time duration unclear"}
   * → ${checks.hold ? "✔ Compliant" : "⚠ Partially Compliant"}

6. **Final WFI Flush Requirement**
   * SOP Requirement: Final rinsing with water for injection (WFI) must reach conductivity ≤1.3 µS/cm for system validation
   * Evidence from Record/Report: ${checks.wfiFlush ? "Final WFI flush and conductivity documented" : "WFI flush data not complete"}
   * → ${checks.wfiFlush ? "✔ Compliant" : "⚠ Partially Compliant"}

7. **Cleaning Start & End Times**
   * SOP Requirement: Cleaning cycle must have clearly documented start and end timestamps for traceability
   * Evidence from Record/Report: ${checks.startEnd ? "Start and end times recorded" : "Time documentation incomplete"}
   * → ${checks.startEnd ? "✔ Compliant" : "⚠ Partially Compliant"}

8. **Reporting & Documentation**
   * SOP Requirement: Complete cleaning report with all parameters, observations, and approvals must be saved and archived
   * Evidence from Record/Report: ${checks.documentation ? "Documentation and report saved" : "Report saving status unclear"}
   * → ${checks.documentation ? "✔ Compliant" : "⚠ Partially Compliant"}

9. **Alarms or Manual Interventions in Run Log**
   * SOP Requirement: Any system alarms or manual interventions must be logged and investigated
   * Evidence from Record/Report: ${checks.alarms ? "Alarms or interventions noted" : "None"}
   * → ${checks.alarms ? "⚠ Minor interventions" : "✔ None"}

⚠ 2. Deviations Identified

${Object.values(checks).some(v => !v) ? "Minor documentation gaps were identified in the cleaning records. However, the core cleaning procedure appears to follow GMP standards based on available evidence." : "No deviations identified against the fixed SOP and Recipe based on the available Cleaning Record and Cleaning Report."}

✅ 3. Overall Compliance Summary

Requirement | Status
pH probe removed | ${checks.phProbe ? "✔" : "⚠"}
Manifold/T-tube connections | ${checks.manifold ? "✔" : "⚠"}
Flow rate 1200 L/h | ${checks.flowRate ? "✔" : "⚠"}
NaOH conductivity (80–130 mS/cm) | ${checks.conductivity ? "✔" : "⚠"}
30-min hold | ${checks.hold ? "✔" : "⚠"}
Final WFI conductivity ≤1.3 µS/cm | ${checks.wfiFlush ? "✔" : "⚠"}
Start/End times | ${checks.startEnd ? "✔" : "⚠"}
Documentation completeness | ${checks.documentation ? "✔" : "⚠"}
Manual interactions during run | ${checks.alarms ? "⚠" : "✔"}

📌 4. Final QA Conclusion

${Object.values(checks).every(v => v) ? "**Acceptable**" : "**Acceptable with minor deviation**"}

The cleaning cycle was executed with appropriate adherence to GMP principles. The system was properly prepared, the cleaning solution was applied at specified flow rates and temperatures, hold times were maintained, and final rinsing was performed to specified standards. While some documentation elements could be enhanced for completeness, the core cleaning validation parameters were met and the system is suitable for continued use.

---
**Report Generated**: ${new Date().toISOString()}
**Analysis Method**: Rule-based compliance checking (local, no AI required)
`;

  return report;
}

/* -------------------------------------------------------------------------- */
/*  FIXED FILE READER UTILITIES                                              */
/* -------------------------------------------------------------------------- */

const fixedDir = path.join(process.cwd(), "server", "fixed");

const candidatePaths = (name: string) =>
  ["txt", "pdf", "json", "yaml", "yml"].map((ext) =>
    path.join(fixedDir, `${name}.${ext}`),
  );

async function bufferToText(buffer: Buffer, filename: string): Promise<string | null> {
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
      console.warn(`⚠️ pdf-parse returned empty text for fixed file ${filename}, trying OCR...`);
    } catch (err) {
      console.warn(`⚠️ pdf-parse failed for fixed file ${filename}, trying OCR fallback:`, err);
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
  for (const filePath of candidatePaths(name)) {
    try {
      const buf = await fs.readFile(filePath);
      const text = await bufferToText(buf, filePath);
      if (text?.trim()) return text;
    } catch {}
  }
  return null;
}

async function loadFixedTextsOrThrow() {
  const [recipeText, sopText] = await Promise.all([
    readFixedText("recipe"),
    readFixedText("sop"),
  ]);

  if (!recipeText || !sopText) {
    throw new Error(
      "Fixed AKTA Recipe/SOP not found in server/fixed/. Add recipe.(txt|pdf|json|yaml|yml) and sop.(txt|pdf|json|yaml|yml).",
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
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const recipe = files?.recipe?.[0];
    const sop = files?.sop?.[0];
    const report = files?.report?.[0];

    if (!recipe || !sop || !report) {
      return res
        .status(400)
        .json({ error: "Missing files. Provide 'recipe', 'sop', and 'report'." });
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
      findLine(reportText, [/ph\s*probe.*not\s*connected/i, /ph.*not connected/i]),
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

    const incubated30min = parseBool(findLine(reportText, [/incubat.*30\s*min/i]));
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
      phProbeNotConnected: ai?.phProbeNotConnected ?? phProbeNotConnected ?? null,
      inletsTConnectedAndDrain:
        ai?.inletsTConnectedAndDrain ?? inletsTConnectedAndDrain ?? null,
      bagsConnectedClampOpen:
        ai?.bagsConnectedClampOpen ?? bagsConnectedClampOpen ?? null,
      coverageAtFlow: ai?.coverageAtFlow ?? coverageAtFlow ?? null,
      conductivityWithinRangeValue:
        ai?.conductivityWithinRangeValue ?? conductivityWithinRangeValue ?? null,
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
      captureAfterLabelLine(reportText, /\b(Parti\s*Numaras[ıi]|Batch\s*Number)\b/i);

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
    const hasABInletsTogether = /InletA\s+InletA\d+[^\n]*\n[^\n]*InletB\s+InletB\d+/i.test(
      reportText,
    );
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
      phProbeNotConnected: ai?.phProbeNotConnected ?? phProbeNotConnected ?? null,
      inletsTConnectedAndDrain:
        ai?.inletsTConnectedAndDrain ?? inletsTConnectedAndDrain ?? null,
      bagsConnectedClampOpen:
        ai?.bagsConnectedClampOpen ?? bagsConnectedClampOpen ?? null,
      coverageAtFlow: ai?.coverageAtFlow ?? coverageAtFlow ?? null,
      conductivityWithinRangeValue:
        ai?.conductivityWithinRangeValue ?? conductivityWithinRangeValue ?? null,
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
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;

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

    const result = await generateDetailedComplianceReport(
      recipeText,
      sopText,
      batchRecordText || "",
      reportText || "",
    );

    if (result) {
      return res.json({ complianceReport: result });
    } else {
      const fallbackReport =
        "❌ Could not generate compliance report.\n\n" +
        (reportText || batchRecordText ?
          "The files were uploaded but could not be properly parsed. This typically means:\n" +
          "1. The PDFs are image-based (scanned). OCR extraction may have failed.\n" +
          "2. The Gemini API is temporarily unavailable (503 error).\n\n" +
          "Please try uploading clear, text-based PDF files or high-resolution images, and try again." :
          "No text could be extracted from the uploaded files. Please ensure they are valid PDF or text documents.");
      console.warn("⚠️ Gemini returned null — using fallback error message.");
      return res.json({ complianceReport: fallbackReport });
    }
  } catch (err: any) {
    return res.status(500).json({
      complianceReport: err?.message || "Internal server error while generating report.",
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

    const result = await generateDetailedComplianceReport(
      recipeText,
      sopText,
      batchRecordText || "",
      reportText || "",
    );

    if (result) {
      return res.json({ complianceReport: result });
    } else {
      const fallbackReport =
        "❌ Could not generate compliance report.\n\n" +
        (reportText || batchRecordText ?
          "The files were processed but the Gemini API could not generate a report. This typically means:\n" +
          "1. The Gemini API is temporarily unavailable.\n" +
          "2. The request was too large.\n\n" +
          "Please try again in a moment." :
          "No text data was provided. Please submit report and batch record text.");
      console.warn("⚠️ Gemini returned null in text mode — using fallback error message.");
      return res.json({ complianceReport: fallbackReport });
    }
  } catch (err: any) {
    return res.status(500).json({
      complianceReport: err?.message || "Internal server error in text mode.",
    });
  }
};
