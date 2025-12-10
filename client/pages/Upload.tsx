import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface UploadItem { name: string; size: string; status: "Queued" | "Uploading" | "Done" | "Failed"; progress: number }

export default function Upload() {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [batchRecordFile, setBatchRecordFile] = useState<File | null>(null);
  const [complianceReport, setComplianceReport] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFiles = (files: FileList | null) => {
    if (!files) return;
    const next: UploadItem[] = Array.from(files).map((f) => ({ name: f.name, size: `${Math.ceil(f.size / 1024)} KB`, status: "Queued", progress: 0 }));
    setItems((prev) => [...next, ...prev]);
  };

  const handleUpload = async () => {
    if (!reportFile || !batchRecordFile) {
      setError("Please select both AKTA Cleaning Report and Completed AKTA Cleaning Record files.");
      return;
    }
    setUploading(true);
    setError(null);
    setComplianceReport(null);

    const formData = new FormData();
    formData.append("report", reportFile);
    formData.append("batchRecord", batchRecordFile);

    try {
      const response = await fetch("/api/compare-fixed", {
        method: "POST",
        body: formData,
      });
      if (!response.ok) {
        throw new Error(`Upload failed: ${response.statusText}`);
      }
      const data = await response.json();
      setComplianceReport(data.complianceReport || "Compliance report generated successfully.");
    } catch (err: any) {
      setError(err.message || "An error occurred during upload.");
    } finally {
      setUploading(false);
    }
  };

  const clearFiles = () => {
    setReportFile(null);
    setBatchRecordFile(null);
    setComplianceReport(null);
    setError(null);
    setItems([]);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Upload AKTA Cleaning Documents</CardTitle>
          <CardDescription>Upload the AKTA Cleaning Report (run log and chromatogram) and Completed AKTA Cleaning Record (batch record). PDF or TXT. Max 25MB each.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">AKTA Cleaning Report</label>
              <input
                type="file"
                accept=".pdf,.txt"
                onChange={(e) => setReportFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Completed AKTA Cleaning Record</label>
              <input
                type="file"
                accept=".pdf,.txt"
                onChange={(e) => setBatchRecordFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="flex gap-2">
              <Button onClick={handleUpload} disabled={uploading} className="flex-1">
                {uploading ? "Uploading..." : "Generate Compliance Report"}
              </Button>
              <Button variant="outline" onClick={clearFiles} className="flex-1">Clear</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Compliance Report</CardTitle>
          <CardDescription>Generated compliance evaluation against fixed SOP & Recipe</CardDescription>
        </CardHeader>
        <CardContent>
          {complianceReport ? (
            <div className="whitespace-pre-wrap text-sm bg-gray-50 p-4 rounded border">
              {complianceReport}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Upload both files and click "Generate Compliance Report" to see the evaluation.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
