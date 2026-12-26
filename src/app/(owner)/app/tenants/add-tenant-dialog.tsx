"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Plus, Copy, MessageCircle } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { addTenantAction } from "@/server/actions/tenants";

type VacantBed = {
  bedId: string;
  bedLabel: string;
  roomName: string;
  floorName: string;
  roomRentPaise: number;
  roomDepositPaise: number;
  bedRentPaise: number | null;
  bedDepositPaise: number | null;
};

export function AddTenantButton({
  vacantBeds,
  today,
}: {
  vacantBeds: VacantBed[];
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [joinLink, setJoinLink] = useState<string | null>(null);
  const [form, setForm] = useState({
    bedId: "",
    name: "",
    phone: "",
    doj: today,
    rentRupees: 0,
    depositRupees: 0,
  });

  const selectedBed = useMemo(
    () => vacantBeds.find((b) => b.bedId === form.bedId),
    [vacantBeds, form.bedId],
  );

  const { execute, isExecuting } = useAction(addTenantAction, {
    onSuccess({ data }) {
      if (data?.onboardingToken) {
        const url = `${window.location.origin}/t/join/${data.onboardingToken}`;
        setJoinLink(url);
      }
      toast.success("Tenant added");
      router.refresh();
    },
    onError({ error }) {
      toast.error(error.serverError ?? "Could not add tenant");
    },
  });

  function pickBed(bedId: string) {
    const bed = vacantBeds.find((b) => b.bedId === bedId);
    setForm((f) => ({
      ...f,
      bedId,
      rentRupees: bed ? (bed.bedRentPaise ?? bed.roomRentPaise) / 100 : 0,
      depositRupees: bed
        ? (bed.bedDepositPaise ?? bed.roomDepositPaise) / 100
        : 0,
    }));
  }

  function reset() {
    setJoinLink(null);
    setForm({
      bedId: "",
      name: "",
      phone: "",
      doj: today,
      rentRupees: 0,
      depositRupees: 0,
    });
  }

  const waLink = joinLink
    ? `https://wa.me/?text=${encodeURIComponent(
        `Hi ${form.name}, welcome! Complete your check-in here: ${joinLink}`,
      )}`
    : "";

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button disabled={vacantBeds.length === 0}>
          <Plus className="size-4" /> Add tenant
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        {joinLink ? (
          <>
            <DialogHeader>
              <DialogTitle>Tenant added 🎉</DialogTitle>
              <DialogDescription>
                Share this joining link so they can complete KYC, upload
                documents and set a PIN.
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-md border bg-muted/40 p-2 text-xs break-all">
              {joinLink}
            </div>
            <DialogFooter className="gap-2 sm:justify-start">
              <Button
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(joinLink);
                  toast.success("Link copied");
                }}
              >
                <Copy className="size-4" /> Copy link
              </Button>
              <Button asChild>
                <a href={waLink} target="_blank" rel="noreferrer">
                  <MessageCircle className="size-4" /> Send on WhatsApp
                </a>
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Add tenant</DialogTitle>
              <DialogDescription>
                Just the basics — the tenant fills the rest via the joining
                link.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label>Bed</Label>
                <Select value={form.bedId} onValueChange={pickBed}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pick a vacant bed" />
                  </SelectTrigger>
                  <SelectContent>
                    {vacantBeds.map((b) => (
                      <SelectItem key={b.bedId} value={b.bedId}>
                        {b.floorName} · Room {b.roomName} · Bed{" "}
                        {b.bedLabel.split("-").pop()}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label>Name</Label>
                  <Input
                    value={form.name}
                    onChange={(e) =>
                      setForm({ ...form, name: e.target.value })
                    }
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>Phone</Label>
                  <Input
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value })
                    }
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>Date of joining</Label>
                  <Input
                    type="date"
                    value={form.doj}
                    onChange={(e) => setForm({ ...form, doj: e.target.value })}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>Rent / month (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={form.rentRupees}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        rentRupees: Number(e.target.value) || 0,
                      })
                    }
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>Deposit (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={form.depositRupees}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        depositRupees: Number(e.target.value) || 0,
                      })
                    }
                  />
                </div>
              </div>
              {selectedBed && (
                <p className="text-xs text-muted-foreground">
                  Deposit and a pro-rated first month&apos;s rent will be added
                  to their passbook.
                </p>
              )}
            </div>
            <DialogFooter>
              <Button
                disabled={
                  isExecuting ||
                  !form.bedId ||
                  form.name.trim().length < 2 ||
                  form.phone.trim().length < 10
                }
                onClick={() =>
                  execute({
                    bedId: form.bedId,
                    name: form.name,
                    phone: form.phone,
                    doj: form.doj,
                    rentRupees: form.rentRupees,
                    depositRupees: form.depositRupees,
                  })
                }
              >
                {isExecuting ? "Adding…" : "Add tenant"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
