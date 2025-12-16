import type { IncomingMessage, ServerResponse } from "http";

/* -------------------------------------------------------------------------- */
/*  Utility helpers                                                           */
/* -------------------------------------------------------------------------- */

function trunc(s: string | null, max = 120000) {
  if (!s) return "";
  return s.length > max ? s.slice(0, max) : s;
}

/* -------------------------------------------------------------------------- */
/*  OpenAI helper                                                             */
/* -------------------------------------------------------------------------- */

async function openaiRequest(
  prompt: string,
  retries = 2,
): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const body = {
    model: "gpt-4o-mini",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2,
    max_tokens: 16000,
  };

  for (let i = 0; i < retries; i++) {
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
      });

      if (!resp.ok) return null;

      const json = await resp.json();
      return json?.choices?.[0]?.message?.content ?? null;
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/*  AI extraction                                                             */
/* -------------------------------------------------------------------------- */

async function aiExtract(
  recipeText: string,
  sopText: string,
  reportText: string,
) {
  const prompt = `
Extract structured GMP compliance data.
Return ONLY valid JSON.

AKTA_RECIPE:
${trunc(recipeText)}

AKTA_SOP:
${trunc(sopText)}

REPORT:
${trunc(reportText)}
`;

  const text = await openaiRequest(prompt);
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/*  RULE-BASED COMPLIANCE LOGIC                                                */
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

  const hasKeywords = (keywords: string[]) =>
    keywords.some((kw) => allText.includes(kw));

  const findEvidence = (keywords: string[]) => {
    for (const kw of keywords) {
      const idx = allText.indexOf(kw);
      if (idx !== -1) {
        return allText.slice(Math.max(0, idx - 40), idx + 40);
      }
    }
    return "No direct evidence found";
  };

  const items: ComplianceItem[] = [
    {
      key: "flow",
      title: "Flow Rate 1200 L/h",
      compliant: hasKeywords(["1200", "l/h"]),
      evidence: findEvidence(["1200", "l/h"]),
      sopRequirement: "Flow must be 1200 L/h",
      sopExplanation: "Validated turbulent flow",
      riskLevel: "high",
      capa: "Revalidate flow meter",
      recommendation: "Add automated alerts",
      complianceKeywords: ["1200", "l/h"],
    },
  ];

  const failed = items.filter((i) => !i.compliant);

  return `
AKTA SYSTEM COMPLIANCE REPORT
============================

Status: ${failed.length === 0 ? "COMPLIANT" : "DEVIATIONS FOUND"}
Checked Items: ${items.length}
Failures: ${failed.length}

${failed
  .map(
    (f, i) => `
${i + 1}. ${f.title}
Risk: ${f.riskLevel}
Evidence: ${f.evidence}
CAPA: ${f.capa}
`,
  )
  .join("")}

Generated: ${new Date().toISOString()}
`;
}

/* -------------------------------------------------------------------------- */
/*  VERCEL API HANDLER (NO @vercel/node)                                      */
/* -------------------------------------------------------------------------- */

export default async function handler(
  req: IncomingMessage & { method?: string; body?: any },
  res: ServerResponse & {
    status: (code: number) => any;
    json: (body: any) => void;
  },
) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "POST only" });
    return;
  }

  try {
    const {
      recipeText = "",
      sopText = "",
      batchRecordText = "",
      reportText = "",
    } = req.body || {};

    if (!reportText && !batchRecordText) {
      res.status(400).json({
        error: "Provide reportText or batchRecordText",
      });
      return;
    }

    const complianceReport = generateRuleBasedComplianceReport(
      recipeText,
      sopText,
      batchRecordText,
      reportText,
    );

    res.status(200).json({ complianceReport });
  } catch (err: any) {
    res.status(500).json({
      error: err?.message || "Internal server error",
    });
  }
}
