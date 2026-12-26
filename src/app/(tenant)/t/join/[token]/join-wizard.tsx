"use client";

import { useState } from "react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Check, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitJoiningAction } from "@/server/actions/join";
import type { JoinContext } from "@/server/services/join";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate } from "@/lib/dates";

type Step = 1 | 2 | 3 | "done";

const DOC_SLOTS = [
  { key: "aadhaar_front", label: "Aadhaar (front)" },
  { key: "aadhaar_back", label: "Aadhaar (back)" },
  { key: "photo", label: "Your photo" },
];

export function JoinWizard({ ctx }: { ctx: JoinContext }) {
  const [step, setStep] = useState<Step>(ctx.alreadySubmitted ? "done" : 1);
  const [details, setDetails] = useState({
    name: ctx.name,
    email: "",
    guardianName: "",
    guardianPhone: "",
    occupation: "",
    permanentAddress: "",
  });
  const [uploaded, setUploaded] = useState<Set<string>>(
    new Set(ctx.docTypes),
  );
  const [uploading, setUploading] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  const { execute, isExecuting } = useAction(submitJoiningAction, {
    onSuccess() {
      setStep("done");
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  async function uploadFile(docType: string, file: File) {
    setUploading(docType);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("docType", docType);
      const res = await fetch(`/api/join/${ctx.token}/upload`, {
        method: "POST",
        body: fd,
      });
      if (!res.ok) throw new Error(await res.text());
      setUploaded((prev) => new Set(prev).add(docType));
      toast.success("Uploaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(null);
    }
  }

  if (step === "done") {
    return (
      <Card className="mt-8">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950">
            <Check className="size-6" />
          </div>
          <CardTitle>You&apos;re all set!</CardTitle>
          <CardDescription>
            Your details are with {ctx.propertyName}. You can pay rent and raise
            complaints from the tenant app using your phone number and PIN.
          </CardDescription>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="py-3 text-sm">
          <p className="font-medium">Welcome, {ctx.name} 👋</p>
          <p className="text-muted-foreground">
            {ctx.propertyName} · Rent {formatPaise(ctx.rentPaise)}/mo · Joining{" "}
            {formatDisplayDate(ctx.doj)}
          </p>
        </CardContent>
      </Card>

      <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        {[1, 2, 3].map((s) => (
          <span
            key={s}
            className={`size-2 rounded-full ${
              (typeof step === "number" ? step : 3) >= s
                ? "bg-primary"
                : "bg-muted-foreground/30"
            }`}
          />
        ))}
      </div>

      {step === 1 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Your details</CardTitle>
            <CardDescription>Step 1 of 3</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Field label="Full name">
              <Input
                value={details.name}
                onChange={(e) =>
                  setDetails({ ...details, name: e.target.value })
                }
              />
            </Field>
            <Field label="Email (optional)">
              <Input
                type="email"
                value={details.email}
                onChange={(e) =>
                  setDetails({ ...details, email: e.target.value })
                }
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Guardian name">
                <Input
                  value={details.guardianName}
                  onChange={(e) =>
                    setDetails({ ...details, guardianName: e.target.value })
                  }
                />
              </Field>
              <Field label="Guardian phone">
                <Input
                  value={details.guardianPhone}
                  onChange={(e) =>
                    setDetails({ ...details, guardianPhone: e.target.value })
                  }
                />
              </Field>
            </div>
            <Field label="Occupation">
              <Input
                value={details.occupation}
                onChange={(e) =>
                  setDetails({ ...details, occupation: e.target.value })
                }
              />
            </Field>
            <Field label="Permanent address">
              <Textarea
                value={details.permanentAddress}
                onChange={(e) =>
                  setDetails({
                    ...details,
                    permanentAddress: e.target.value,
                  })
                }
              />
            </Field>
            <Button
              disabled={details.name.trim().length < 2}
              onClick={() => setStep(2)}
            >
              Next
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Upload documents</CardTitle>
            <CardDescription>Step 2 of 3 · for KYC verification</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {DOC_SLOTS.map((slot) => (
              <div key={slot.key} className="flex items-center gap-3">
                <div className="flex-1">
                  <p className="text-sm font-medium">{slot.label}</p>
                  {uploaded.has(slot.key) && (
                    <p className="flex items-center gap-1 text-xs text-emerald-600">
                      <Check className="size-3" /> Uploaded
                    </p>
                  )}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  asChild
                  disabled={uploading === slot.key}
                >
                  <label className="cursor-pointer">
                    {uploading === slot.key ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Upload className="size-4" />
                    )}
                    {uploaded.has(slot.key) ? "Replace" : "Upload"}
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadFile(slot.key, f);
                      }}
                    />
                  </label>
                </Button>
              </div>
            ))}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button className="flex-1" onClick={() => setStep(3)}>
                Next
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Set your PIN</CardTitle>
            <CardDescription>
              Step 3 of 3 · you&apos;ll use your phone + PIN to log in
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Field label="Create PIN (4–6 digits)">
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) =>
                  setPin(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
              />
            </Field>
            <Field label="Confirm PIN">
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmPin}
                onChange={(e) =>
                  setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
              />
            </Field>
            {pin && confirmPin && pin !== confirmPin && (
              <p className="text-xs text-destructive">PINs don&apos;t match</p>
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(2)}>
                Back
              </Button>
              <Button
                className="flex-1"
                disabled={
                  isExecuting ||
                  pin.length < 4 ||
                  pin !== confirmPin
                }
                onClick={() =>
                  execute({
                    token: ctx.token,
                    name: details.name,
                    email: details.email || undefined,
                    guardianName: details.guardianName || undefined,
                    guardianPhone: details.guardianPhone || undefined,
                    occupation: details.occupation || undefined,
                    permanentAddress: details.permanentAddress || undefined,
                    pin,
                  })
                }
              >
                {isExecuting ? "Finishing…" : "Finish check-in"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
