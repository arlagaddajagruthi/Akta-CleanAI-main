import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function Index() {
  return (
    <div className="space-y-16">
      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-sm text-primary ring-1 ring-primary/20">
            <span className="size-2 rounded-full bg-primary" />
            AKTA cleaning → AI batch record
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
            Automate AKTA cleaning reports with verified, signed batch records
          </h1>
          <p className="text-lg text-muted-foreground max-w-prose">
            Upload your AKTA cleaning SOP outputs, let AI extract flow, pressure, pH, conductivity and volumes, validate against recipes, and generate a locked, signed batch record. Full audit trail included.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg"><Link to="/process">Start processing</Link></Button>
            <Button asChild size="lg" variant="outline"><Link to="/dashboard">View dashboard</Link></Button>
          </div>
          <div className="flex gap-3 pt-2">
            {(["Technician", "QA Reviewer", "Approver", "Admin"]).map((r) => (
              <Badge key={r} variant="outline">{r}</Badge>
            ))}
          </div>
        </div>
        <Card className="lg:ml-auto w-full max-w-xl">
          <CardHeader>
            <CardTitle>Extraction preview</CardTitle>
            <CardDescription>Confidence and deviation highlighting</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">Flow rate</span>
                <span className="text-muted-foreground">92% confidence</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded bg-muted">
                <div className="h-full bg-green-500" style={{ width: "92%" }} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Extracted: 10 mL/min • SOP: 9–11 mL/min • Status: OK</p>
            </div>
            <div className="rounded-md border p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">Pressure</span>
                <span className="text-muted-foreground">81% confidence</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded bg-muted">
                <div className="h-full bg-yellow-500" style={{ width: "81%" }} />
              </div>
              <p className="mt-2 text-xs text-yellow-600 dark:text-yellow-400">Extracted: 1.5 MPa • SOP: ≤1.3 MPa • Status: Borderline</p>
            </div>
            <div className="rounded-md border p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">pH</span>
                <span className="text-muted-foreground">76% confidence</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded bg-muted">
                <div className="h-full bg-red-500" style={{ width: "76%" }} />
              </div>
              <p className="mt-2 text-xs text-red-600 dark:text-red-400">Extracted: 3.1 • SOP: 3.5–4.0 • Status: Out of range</p>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {[
          { title: "Upload & checksum", desc: "PDF/TXT only with duplicate prevention", icon: UploadIcon },
          { title: "Rule validation", desc: "SOP/recipe min-max and conditions", icon: RulesIcon },
          { title: "Audit & sign", desc: "Digital signatures and immutable logs", icon: SignIcon },
          { title: "Export PDF", desc: "Locked batch record with deviations", icon: PdfIcon },
        ].map((f) => (
          <Card key={f.title}>
            <CardHeader className="flex-row items-center gap-3">
              <div className="rounded-md bg-primary/10 p-2 text-primary ring-1 ring-primary/20">
                <f.icon />
              </div>
              <div>
                <CardTitle className="text-base">{f.title}</CardTitle>
                <CardDescription>{f.desc}</CardDescription>
              </div>
            </CardHeader>
          </Card>
        ))}
      </section>
    </div>
  );
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 16V4"/>
      <path d="M8 8l4-4 4 4"/>
      <path d="M4 20h16"/>
    </svg>
  );
}
function RulesIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 6h16"/>
      <path d="M4 12h16"/>
      <path d="M4 18h10"/>
      <path d="M18 18l2-2 2 2"/>
    </svg>
  );
}
function SignIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 17l5-5 4 4 7-7"/>
      <path d="M3 21h18"/>
    </svg>
  );
}
function PdfIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M6 2h7l5 5v15a0 0 0 0 1 0 0H6a0 0 0 0 1 0 0V2a0 0 0 0 1 0 0z"/>
      <path d="M13 2v6h6"/>
      <path d="M8 13h3a2 2 0 1 1 0 4H8z"/>
      <path d="M15 13h3"/>
      <path d="M15 17h3"/>
    </svg>
  );
}
