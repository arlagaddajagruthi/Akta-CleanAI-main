import { useMutation } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";

/* -------------------------------------------------------------------------- */
/*  ✅ TYPES – REQUIRED FOR Layout.tsx CONTEXT (MINIMAL ADDITION)              */
/* -------------------------------------------------------------------------- */

interface HistoryItem {
  id: string;
  ts: string;
  productName: string | null;
  batchNumber: string | null;
  gaps: number;
  complianceReport: string;
  data: any;
}

interface OutletContextValue {
  selectedHistory: HistoryItem | null;
  setHistory: (history: HistoryItem[]) => void;
  onNewSession: () => void;
  resetTrigger: number;
}

/* -------------------------------------------------------------------------- */
/*  Compliance Report Renderer (UNCHANGED)                                     */
/* -------------------------------------------------------------------------- */

function ComplianceReportRenderer({ report }: { report: string }) {
  const sections = report.split(/\n(?=✅|⚠)/);

  const renderContent = (text: string) => {
    const lines = text.split("\n");
    const elements: React.ReactNode[] = [];
    let currentList: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        if (currentList.length > 0) {
          elements.push(
            <div
              key={`list-${elements.length}`}
              className="space-y-2 ml-2 text-sm"
            >
              {currentList.map((item, idx) => (
                <div key={idx} className="text-muted-foreground">
                  {item}
                </div>
              ))}
            </div>,
          );
          currentList = [];
        }
        continue;
      }

      if (line.startsWith("  * ") || line.startsWith("  - ")) {
        currentList.push(trimmed.replace(/^[-*]\s+/, ""));
      } else if (line.startsWith("**") && line.includes("**")) {
        if (currentList.length > 0) {
          elements.push(
            <div
              key={`list-${elements.length}`}
              className="space-y-2 ml-2 text-sm"
            >
              {currentList.map((item, idx) => (
                <div key={idx} className="text-muted-foreground">
                  {item}
                </div>
              ))}
            </div>,
          );
          currentList = [];
        }

        const boldMatch = line.match(/\*\*([^*]+)\*\*/);
        if (boldMatch) {
          const before = line.substring(0, line.indexOf("**"));
          const bold = boldMatch[1];
          const after = line.substring(
            line.indexOf("**") + 2 + bold.length + 2,
          );
          elements.push(
            <p
              key={`p-${elements.length}`}
              className="text-sm font-medium mt-2"
            >
              {before}
              <strong>{bold}</strong>
              {after}
            </p>,
          );
        }
      } else if (line.startsWith("| ")) {
        const parts = line
          .split("|")
          .map((p) => p.trim())
          .filter(Boolean);

        elements.push(
          <div
            key={`table-${elements.length}`}
            className="overflow-x-auto mt-3"
          >
            <table className="w-full text-xs border-collapse">
              <tbody>
                <tr className="border-b">
                  {parts.map((part, idx) => (
                    <td
                      key={idx}
                      className={`px-3 py-2 ${
                        idx === 0 ? "font-medium" : ""
                      } border-r`}
                    >
                      {part}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>,
        );
      } else if (line.startsWith("# ")) {
        elements.push(
          <h1
            key={`h1-${elements.length}`}
            className="text-xl font-bold mt-4 mb-2"
          >
            {trimmed.replace(/^#+\s+/, "")}
          </h1>,
        );
      } else if (line.startsWith("## ")) {
        elements.push(
          <h2
            key={`h2-${elements.length}`}
            className="text-lg font-semibold mt-3 mb-2"
          >
            {trimmed.replace(/^#+\s+/, "")}
          </h2>,
        );
      } else if (line.startsWith("### ")) {
        elements.push(
          <h3
            key={`h3-${elements.length}`}
            className="text-base font-semibold mt-2 mb-1"
          >
            {trimmed.replace(/^#+\s+/, "")}
          </h3>,
        );
      } else if (trimmed.match(/^\d+\.\s+/)) {
        if (currentList.length > 0) {
          elements.push(
            <div
              key={`list-${elements.length}`}
              className="space-y-2 ml-2 text-sm"
            >
              {currentList.map((item, idx) => (
                <div key={idx} className="text-muted-foreground">
                  {item}
                </div>
              ))}
            </div>,
          );
          currentList = [];
        }
        elements.push(
          <p key={`p-${elements.length}`} className="text-sm font-medium mt-2">
            {trimmed}
          </p>,
        );
      } else if (trimmed.match(/^→/)) {
        if (currentList.length > 0) {
          elements.push(
            <div
              key={`list-${elements.length}`}
              className="space-y-2 ml-2 text-sm"
            >
              {currentList.map((item, idx) => (
                <div key={idx} className="text-muted-foreground">
                  {item}
                </div>
              ))}
            </div>,
          );
          currentList = [];
        }
        const statusClass = trimmed.includes("✔")
          ? "text-green-700 font-medium"
          : "text-yellow-700 font-medium";
        elements.push(
          <p
            key={`p-${elements.length}`}
            className={`text-sm ${statusClass} mt-1`}
          >
            {trimmed}
          </p>,
        );
      } else {
        if (currentList.length > 0) {
          elements.push(
            <div
              key={`list-${elements.length}`}
              className="space-y-2 ml-2 text-sm"
            >
              {currentList.map((item, idx) => (
                <div key={idx} className="text-muted-foreground">
                  {item}
                </div>
              ))}
            </div>,
          );
          currentList = [];
        }
        elements.push(
          <p
            key={`p-${elements.length}`}
            className="text-sm text-muted-foreground mt-1"
          >
            {trimmed}
          </p>,
        );
      }
    }

    if (currentList.length > 0) {
      elements.push(
        <div key={`list-${elements.length}`} className="space-y-2 ml-2 text-sm">
          {currentList.map((item, idx) => (
            <div key={idx} className="text-muted-foreground">
              {item}
            </div>
          ))}
        </div>,
      );
    }

    return elements;
  };

  return (
    <div className="space-y-6">
      {sections.map((section, idx) => {
        const icon = section.trim().startsWith("✅") ? "✅" : "⚠️";
        const title = section
          .split("\n")[0]
          .replace(/^[✅⚠️]\s+/, "")
          .trim();

        return (
          <div
            key={idx}
            className={`border rounded-lg p-4 ${
              section.trim().startsWith("✅")
                ? "bg-green-50 border-green-200"
                : "bg-yellow-50 border-yellow-200"
            }`}
          >
            <div className="flex items-center gap-2 mb-3">
              <span className="text-lg">{icon}</span>
              <h3 className="font-semibold text-sm">{title}</h3>
            </div>
            <div className="space-y-2">{renderContent(section)}</div>
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Process Page (FLOW UNCHANGED)                                              */
/* -------------------------------------------------------------------------- */

export default function Process() {
  const {
    selectedHistory,
    setHistory: setContextHistory,
    onNewSession,
    resetTrigger,
  } = useOutletContext<OutletContextValue>(); // ✅ FIXED (NO `any`)

  const [report, setReport] = useState<File | null>(null);
  const [batchRecord, setBatchRecord] = useState<File | null>(null);
  const [view, setView] = useState<any>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]); // ✅ FIXED TYPE

  const handleNewSession = () => {
    setReport(null);
    setBatchRecord(null);
    setView(null);
    mutation.reset();
    onNewSession();
  };

  useEffect(() => {
    if (resetTrigger > 0) {
      setReport(null);
      setBatchRecord(null);
      setView(null);
      mutation.reset();
    }
  }, [resetTrigger]);

  const canRun = useMemo(() => Boolean(report && batchRecord), [
    report,
    batchRecord,
  ]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("akta_history");
      if (raw) setHistory(JSON.parse(raw));
    } catch {}
  }, []);

  useEffect(() => {
    setView(null);
  }, [report, batchRecord]);

  useEffect(() => {
    if (selectedHistory) {
      setView(selectedHistory.data);
      setReport(null);
      setBatchRecord(null);
    }
  }, [selectedHistory]);

  const mutation = useMutation({
    mutationKey: ["compare-fixed"],
    mutationFn: async () => {
      const fd = new FormData();
      if (report) fd.append("report", report);
      if (batchRecord) fd.append("batchRecord", batchRecord);
      const res = await fetch("/api/compare-fixed", {
        method: "POST",
        body: fd,
      });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return res.json();
    },
  });

  useEffect(() => {
    if (mutation.data) {
      setView(mutation.data);
      const entry: HistoryItem = {
        id: `${Date.now()}`,
        ts: new Date().toISOString(),
        productName: mutation.data.productName ?? null,
        batchNumber: mutation.data.batchNumber ?? null,
        gaps: Array.isArray(mutation.data.gaps)
          ? mutation.data.gaps.length
          : 0,
        complianceReport: mutation.data.complianceReport ?? "",
        data: mutation.data,
      };
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 20);
        localStorage.setItem("akta_history", JSON.stringify(next));
        return next;
      });
    }
  }, [mutation.data]);

  useEffect(() => {
    setContextHistory(history);
  }, [history, setContextHistory]);

  return (
    <div className="space-y-8 max-w-5xl">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>AKTA Cleaning Report Processing</CardTitle>
            <CardDescription>
              Upload cleaning report and batch record for automated validation
              pipeline. Fixed SOP and recipe reference standards.
            </CardDescription>
          </div>
          <Button
            onClick={handleNewSession}
            variant="outline"
            size="sm"
            className="whitespace-nowrap"
          >
            New Session
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium">
              Cleaning report (file)
            </label>
            <input
              type="file"
              accept=".pdf,.txt,.png,.jpg,.jpeg,.tif,.tiff"
              onChange={(e) => setReport(e.target.files?.[0] ?? null)}
              className="mt-2 block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-primary/10 file:px-3 file:py-1.5 file:text-primary"
            />
            <p className="mt-1 text-xs text-muted-foreground truncate">
              {report?.name || "No file selected"}
            </p>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium">
              Batch record (file)
            </label>
            <input
              type="file"
              accept=".pdf,.txt,.png,.jpg,.jpeg,.tif,.tiff"
              onChange={(e) => setBatchRecord(e.target.files?.[0] ?? null)}
              className="mt-2 block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-primary/10 file:px-3 file:py-1.5 file:text-primary"
            />
            <p className="mt-1 text-xs text-muted-foreground truncate">
              {batchRecord?.name || "No file selected"}
            </p>
          </div>

          <div className="sm:col-span-2">
            <Button
              disabled={!canRun || mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending ? "Processing…" : "Run comparison"}
            </Button>
            {mutation.isError && (
              <p className="mt-2 text-sm text-destructive">
                Failed to process.{" "}
                {String((mutation.error as any)?.message || "")}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {view?.complianceReport && (
        <Card>
          <CardHeader>
            <CardTitle>Pipeline Analysis: Report → Batch Record</CardTitle>
            <CardDescription>
              Automated compliance validation comparing cleaning report against
              fixed SOP and recipe standards with deviation tracking.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ComplianceReportRenderer report={view.complianceReport} />
          </CardContent>
        </Card>
      )}

      {view && view.compliance && (
        <Card>
          <CardHeader>
            <CardTitle>Pipeline Validation Results</CardTitle>
            <CardDescription>
              Deviation analysis categorized by error type for batch record
              correlation and corrective actions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {view.compliance.deviations &&
            view.compliance.deviations.length > 0 ? (
              <>
                {[
                  "operator_error",
                  "document_error",
                  "system_error",
                  "documentation_gap",
                ].map((category) => {
                  const items = view.compliance.deviations.filter(
                    (d: any) => d.category === category,
                  );
                  if (items.length === 0) return null;

                  const categoryLabels: Record<
                    string,
                    { title: string; icon: string; desc: string }
                  > = {
                    operator_error: {
                      title: "Operator Errors",
                      icon: "👤",
                      desc: "Actions/decisions deviating from SOP",
                    },
                    document_error: {
                      title: "Document Errors",
                      icon: "📄",
                      desc: "Inconsistencies in fixed documentation",
                    },
                    system_error: {
                      title: "System/Data Errors",
                      icon: "⚙️",
                      desc: "Missing or invalid equipment/system data",
                    },
                    documentation_gap: {
                      title: "Documentation Gaps",
                      icon: "📝",
                      desc: "Missing recorded information",
                    },
                  };

                  const info = categoryLabels[category];
                  return (
                    <div
                      key={category}
                      className="border rounded-lg p-4 bg-muted/50"
                    >
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-xl">{info.icon}</span>
                        <div>
                          <h4 className="font-semibold text-sm">
                            {info.title}
                          </h4>
                          <p className="text-xs text-muted-foreground">
                            {info.desc}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {items.map((d: any, idx: number) => (
                          <div
                            key={idx}
                            className="text-sm bg-white rounded p-2 border-l-2 border-yellow-500"
                          >
                            <p className="font-medium">{d.title}</p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {d.detail}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              Source: {d.source}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No gaps detected.</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
