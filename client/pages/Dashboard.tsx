import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function Dashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["batch-records"],
    queryFn: async () => {
      const res = await fetch("/api/batch-records");
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return (await res.json()) as unknown;
    },
  });

  const records = useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const display = (r: any) =>
    r?.batchRecord ?? r?.batch_record ?? r?.batchId ?? r?.batch_id ?? r?.id ?? r?.name ?? r?.title ?? r?.fileName ?? r?.filename ?? JSON.stringify(r);

  return (
    <div className="max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle>Batch Records</CardTitle>
          <CardDescription>Showing values returned by GET /api/batch-records</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {error && (
            <p className="text-sm text-destructive">
              Failed to load. Ensure the backend exposes GET /api/batch-records returning a JSON array.
            </p>
          )}
          {!isLoading && !error && records.length === 0 && (
            <p className="text-sm text-muted-foreground">No batch records yet.</p>
          )}
          {records.length > 0 && (
            <div className="rounded-md border overflow-hidden mt-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Batch Record</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((r, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-medium">
                        <span className="block max-w-[48rem] truncate" title={display(r)}>{String(display(r))}</span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
