import { useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";

export default function Process() {
  const { selectedHistory, setHistory: setContextHistory, onNewSession } = useOutletContext<any>();
  const [report, setReport] = useState<File | null>(null);
  const [batchRecord, setBatchRecord] = useState<File | null>(null);
  const [view, setView] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);

  const handleNewSession = () => {
    setReport(null);
    setBatchRecord(null);
    setView(null);
    mutation.reset();
    if (onNewSession) onNewSession();
  };

  const canRun = useMemo(() => {
    return Boolean(report && batchRecord);
  }, [report, batchRecord]);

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
      const res = await fetch("/api/compare-fixed", { method: "POST", body: fd });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return (await res.json()) as any;
    },
  });

  useEffect(() => {
    if (mutation.data) {
      setView(mutation.data);
      const entry = {
        id: `${Date.now()}`,
        ts: new Date().toISOString(),
        productName: mutation.data.productName ?? null,
        batchNumber: mutation.data.batchNumber ?? null,
        gaps: Array.isArray(mutation.data.gaps) ? mutation.data.gaps.length : 0,
        complianceReport: mutation.data.complianceReport ?? "",
        data: mutation.data,
      };
      try {
        setHistory((prev) => {
          const next = [entry, ...prev].slice(0, 20);
          localStorage.setItem("akta_history", JSON.stringify(next));
          return next;
        });
      } catch {}
    }
  }, [mutation.data]);

  useEffect(() => {
    if (setContextHistory) {
      setContextHistory(history);
    }
  }, [history, setContextHistory]);

  return (
    <div className="space-y-8 max-w-5xl">
      <Card>
        <CardHeader>
          <CardTitle>Preprocessing inputs</CardTitle>
          <CardDescription>Upload Cleaning report and Batch record. SOP and Recipe are fixed internally.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium">Cleaning report (file)</label>
            <input
              type="file"
              accept=".pdf,.txt,.png,.jpg,.jpeg,.tif,.tiff"
              onChange={(e) => setReport(e.target.files?.[0] ?? null)}
              className="mt-2 block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-primary/10 file:px-3 file:py-1.5 file:text-primary"
            />
            <p className="mt-1 text-xs text-muted-foreground truncate">{report?.name || "No file selected"}</p>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium">Batch record (file)</label>
            <input
              type="file"
              accept=".pdf,.txt,.png,.jpg,.jpeg,.tif,.tiff"
              onChange={(e) => setBatchRecord(e.target.files?.[0] ?? null)}
              className="mt-2 block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-primary/10 file:px-3 file:py-1.5 file:text-primary"
            />
            <p className="mt-1 text-xs text-muted-foreground truncate">{batchRecord?.name || "No file selected"}</p>
          </div>


          <div className="sm:col-span-2">
            <Button disabled={!canRun || mutation.isPending} onClick={() => mutation.mutate()}>
              {mutation.isPending ? "Processing…" : "Run comparison"}
            </Button>
            {mutation.isError && (
              <p className="mt-2 text-sm text-destructive">Failed to process. {String((mutation.error as any)?.message || "")}</p>
            )}
          </div>
        </CardContent>
      </Card>

      {view?.complianceReport && (
        <Card>
          <CardHeader>
            <CardTitle>Compliance check</CardTitle>
            <CardDescription>Focused compliance against Cleaning Recipe and SOP with deviations and CAPA.</CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="rounded-md bg-muted p-4 text-xs whitespace-pre-wrap">{view.complianceReport}</pre>
          </CardContent>
        </Card>
      )}

      {view && view.compliance && (
        <Card>
          <CardHeader>
            <CardTitle>Gaps by Error Category</CardTitle>
            <CardDescription>Deviations categorized by error type for targeted corrective actions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {view.compliance.deviations && view.compliance.deviations.length > 0 ? (
              <>
                {["operator_error", "document_error", "system_error", "documentation_gap"].map((category) => {
                  const items = view.compliance.deviations.filter((d: any) => d.category === category);
                  if (items.length === 0) return null;

                  const categoryLabels: Record<string, { title: string; icon: string; desc: string }> = {
                    "operator_error": { title: "Operator Errors", icon: "👤", desc: "Actions/decisions deviating from SOP" },
                    "document_error": { title: "Document Errors", icon: "📄", desc: "Inconsistencies in fixed documentation" },
                    "system_error": { title: "System/Data Errors", icon: "⚙️", desc: "Missing or invalid equipment/system data" },
                    "documentation_gap": { title: "Documentation Gaps", icon: "📝", desc: "Missing recorded information" },
                  };

                  const info = categoryLabels[category];
                  return (
                    <div key={category} className="border rounded-lg p-4 bg-muted/50">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-xl">{info.icon}</span>
                        <div>
                          <h4 className="font-semibold text-sm">{info.title}</h4>
                          <p className="text-xs text-muted-foreground">{info.desc}</p>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {items.map((d: any, idx: number) => (
                          <div key={idx} className="text-sm bg-white rounded p-2 border-l-2 border-yellow-500">
                            <p className="font-medium">{d.title}</p>
                            <p className="text-xs text-muted-foreground mt-1">{d.detail}</p>
                            <p className="text-xs text-muted-foreground mt-1">Source: {d.source}</p>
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
