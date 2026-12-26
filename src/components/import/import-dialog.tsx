"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const TEMPLATES = {
  tenants: {
    header: "name,phone,room,rent,deposit,doj",
    sample: "Aarav Sharma,9876543210,103,10000,15000,2026-07-01",
    hint: "Columns: name, phone, room (room name), rent, deposit, doj (YYYY-MM-DD). Each tenant is placed in a vacant bed of the named room.",
  },
  rooms: {
    header: "floor,room,sharing,ac,rent,deposit",
    sample: "Ground Floor,101,2,yes,10000,15000",
    hint: "Columns: floor, room, sharing (beds per room), ac (yes/no), rent, deposit. Floors are created automatically.",
  },
} as const;

type ImportResult = { imported: number; errors: { row: number; message: string }[] };

export function ImportButton({
  kind,
  label,
  runImport,
}: {
  kind: "tenants" | "rooms";
  label: string;
  runImport: (csv: string) => Promise<ImportResult | null>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const tpl = TEMPLATES[kind];

  function downloadTemplate() {
    const blob = new Blob([`${tpl.header}\n${tpl.sample}\n`], {
      type: "text/csv",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${kind}-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onFile(file: File) {
    setCsv(await file.text());
  }

  async function doImport() {
    setBusy(true);
    setResult(null);
    try {
      const res = await runImport(csv);
      if (!res) throw new Error("Import failed");
      setResult(res);
      if (res.imported > 0) {
        toast.success(`Imported ${res.imported} row(s)`);
        router.refresh();
      }
      if (res.errors.length > 0) {
        toast.error(`${res.errors.length} row(s) had errors`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setCsv("");
          setResult(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Upload className="size-4" /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Import {kind}</DialogTitle>
          <DialogDescription>{tpl.hint}</DialogDescription>
        </DialogHeader>

        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={downloadTemplate}>
            <Download className="size-4" /> Template
          </Button>
          <Button asChild variant="outline" size="sm">
            <label className="cursor-pointer">
              <Upload className="size-4" /> Upload CSV
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onFile(f);
                }}
              />
            </label>
          </Button>
        </div>

        <Textarea
          className="min-h-40 font-mono text-xs"
          placeholder={`${tpl.header}\n${tpl.sample}`}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
        />

        {result && (
          <div className="rounded-md border p-3 text-sm">
            <p className="font-medium text-emerald-600">
              {result.imported} imported
            </p>
            {result.errors.length > 0 && (
              <div className="mt-1 max-h-32 space-y-0.5 overflow-y-auto text-xs text-red-600">
                {result.errors.map((e, i) => (
                  <p key={i}>
                    Row {e.row}: {e.message}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button disabled={busy || csv.trim().length < 3} onClick={doImport}>
            {busy ? "Importing…" : "Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
