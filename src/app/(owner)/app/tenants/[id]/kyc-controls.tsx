"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Check, FileText, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  setKycStatusAction,
  setVerificationStatusAction,
} from "@/server/actions/tenants";

type Doc = { id: string; docType: string; url: string };

export function KycControls({
  tenantId,
  kycStatus,
  agreementStatus,
  policeVerificationStatus,
  kycRejectReason,
}: {
  tenantId: string;
  kycStatus: string;
  agreementStatus: string;
  policeVerificationStatus: string;
  kycRejectReason: string | null;
}) {
  const router = useRouter();
  const [docs, setDocs] = useState<Doc[]>([]);

  useEffect(() => {
    fetch(`/api/tenants/${tenantId}/documents`)
      .then((r) => (r.ok ? r.json() : { documents: [] }))
      .then((d) => setDocs(d.documents ?? []))
      .catch(() => setDocs([]));
  }, [tenantId]);

  const kyc = useAction(setKycStatusAction, {
    onSuccess: () => {
      toast.success("KYC updated");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });
  const verify = useAction(setVerificationStatusAction, {
    onSuccess: () => {
      toast.success("Updated");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="size-4" /> Verification
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">KYC documents</p>
            <span className="text-xs capitalize text-muted-foreground">
              {kycStatus.replace("_", " ")}
            </span>
          </div>
          {docs.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No documents uploaded yet. The tenant uploads these via the
              joining link.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {docs.map((d) => (
                <a
                  key={d.id}
                  href={d.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs hover:bg-muted"
                >
                  <FileText className="size-3.5" />
                  {d.docType.replace("_", " ")}
                </a>
              ))}
            </div>
          )}
          {kycRejectReason && (
            <p className="mt-1 text-xs text-red-600">
              Rejected: {kycRejectReason}
            </p>
          )}
          <div className="mt-2 flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={kyc.isExecuting || docs.length === 0}
              onClick={() => kyc.execute({ tenantId, status: "verified" })}
            >
              <Check className="size-4" /> Verify
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={kyc.isExecuting || docs.length === 0}
              onClick={() =>
                kyc.execute({
                  tenantId,
                  status: "rejected",
                  reason: "Documents unclear — please re-upload",
                })
              }
            >
              <X className="size-4" /> Reject
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5">
            <label className="text-xs text-muted-foreground">Agreement</label>
            <Select
              value={agreementStatus}
              onValueChange={(v) =>
                verify.execute({
                  tenantId,
                  field: "agreementStatus",
                  value: v,
                })
              }
            >
              <SelectTrigger size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="not_started">Not started</SelectItem>
                <SelectItem value="sent">Sent</SelectItem>
                <SelectItem value="signed">Signed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <label className="text-xs text-muted-foreground">
              Police verification
            </label>
            <Select
              value={policeVerificationStatus}
              onValueChange={(v) =>
                verify.execute({
                  tenantId,
                  field: "policeVerificationStatus",
                  value: v,
                })
              }
            >
              <SelectTrigger size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="not_started">Not started</SelectItem>
                <SelectItem value="submitted">Submitted</SelectItem>
                <SelectItem value="verified">Verified</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
