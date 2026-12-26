"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { ArrowRightLeft, CalendarClock, DoorOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  cancelNoticeAction,
  commitMoveOutAction,
  previewSettlementAction,
  setNoticeAction,
  shiftRoomAction,
} from "@/server/actions/moveout";
import type { Settlement } from "@/server/services/rent-engine/settlement";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate } from "@/lib/dates";

type VacantBed = {
  bedId: string;
  bedLabel: string;
  roomName: string;
  floorName: string;
};

export function StayTab({
  tenancyId,
  tenantId,
  status,
  doj,
  noticeDate,
  expectedLeaveDate,
  actualLeaveDate,
  roomBed,
  rentPaise,
  vacantBeds,
  today,
}: {
  tenancyId: string;
  tenantId: string;
  status: string;
  doj: string;
  noticeDate: string | null;
  expectedLeaveDate: string | null;
  actualLeaveDate: string | null;
  roomBed: string;
  rentPaise: number;
  vacantBeds: VacantBed[];
  today: string;
}) {
  if (status === "moved_out") {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          This tenant moved out
          {actualLeaveDate && ` on ${formatDisplayDate(actualLeaveDate)}`}. The
          bed is now available.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Current stay</CardTitle>
          <CardDescription>
            {roomBed} · joined {formatDisplayDate(doj)} ·{" "}
            {formatPaise(rentPaise)}/mo
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <ShiftRoomButton
            tenancyId={tenancyId}
            tenantId={tenantId}
            vacantBeds={vacantBeds}
            rentPaise={rentPaise}
          />
        </CardContent>
      </Card>

      <NoticeCard
        tenancyId={tenancyId}
        tenantId={tenantId}
        noticeDate={noticeDate}
        expectedLeaveDate={expectedLeaveDate}
        today={today}
      />

      <MoveOutCard
        tenancyId={tenancyId}
        tenantId={tenantId}
        defaultDate={expectedLeaveDate ?? today}
      />
    </div>
  );
}

function NoticeCard({
  tenancyId,
  tenantId,
  noticeDate,
  expectedLeaveDate,
  today,
}: {
  tenancyId: string;
  tenantId: string;
  noticeDate: string | null;
  expectedLeaveDate: string | null;
  today: string;
}) {
  const router = useRouter();
  const [leaveDate, setLeaveDate] = useState(expectedLeaveDate ?? today);
  const set = useAction(setNoticeAction, {
    onSuccess() {
      toast.success("Notice recorded");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });
  const cancel = useAction(cancelNoticeAction, {
    onSuccess() {
      toast.success("Notice cancelled");
      router.refresh();
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarClock className="size-4" /> Notice
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {noticeDate ? (
          <div className="flex items-center justify-between">
            <p className="text-sm">
              Notice given · expected leave{" "}
              <span className="font-medium">
                {expectedLeaveDate && formatDisplayDate(expectedLeaveDate)}
              </span>
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => cancel.execute({ tenancyId, tenantId })}
            >
              Cancel notice
            </Button>
          </div>
        ) : (
          <div className="flex items-end gap-2">
            <div className="grid max-w-56 flex-1 gap-1.5">
              <Label>Expected leave date</Label>
              <Input
                type="date"
                value={leaveDate}
                onChange={(e) => setLeaveDate(e.target.value)}
              />
            </div>
            <Button
              onClick={() =>
                set.execute({
                  tenancyId,
                  tenantId,
                  noticeDate: today,
                  expectedLeaveDate: leaveDate,
                })
              }
            >
              Record notice
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function MoveOutCard({
  tenancyId,
  tenantId,
  defaultDate,
}: {
  tenancyId: string;
  tenantId: string;
  defaultDate: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [leaveDate, setLeaveDate] = useState(defaultDate);
  const [settlement, setSettlement] = useState<Settlement | null>(null);
  const [collectNow, setCollectNow] = useState(true);

  const preview = useAction(previewSettlementAction, {
    onSuccess({ data }) {
      if (data?.settlement) setSettlement(data.settlement);
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });
  const commit = useAction(commitMoveOutAction, {
    onSuccess() {
      toast.success("Move-out settled");
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <DoorOpen className="size-4" /> Move out & settle
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Dialog
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (o) {
              setSettlement(null);
              preview.execute({ tenancyId, leaveDate });
            }
          }}
        >
          <DialogTrigger asChild>
            <Button variant="outline">Start settlement</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Move-out settlement</DialogTitle>
              <DialogDescription>
                Pro-rated rent, deposit and dues are netted below.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label>Leave date</Label>
              <Input
                type="date"
                value={leaveDate}
                onChange={(e) => {
                  setLeaveDate(e.target.value);
                  setSettlement(null);
                }}
                onBlur={() => preview.execute({ tenancyId, leaveDate })}
              />
            </div>

            {settlement ? (
              <div className="space-y-1.5 rounded-md border p-3 text-sm">
                {settlement.lines.map((l, i) => (
                  <div key={i} className="flex justify-between">
                    <span className="text-muted-foreground">{l.label}</span>
                    <span
                      className={
                        l.kind === "credit" ? "text-emerald-600" : "text-red-600"
                      }
                    >
                      {l.kind === "credit" ? "+" : "−"}
                      {formatPaise(l.paise)}
                    </span>
                  </div>
                ))}
                <div className="mt-2 border-t pt-2">
                  {settlement.refundToTenantPaise > 0 && (
                    <div className="flex justify-between font-semibold text-emerald-700">
                      <span>Refund to tenant</span>
                      <span>{formatPaise(settlement.refundToTenantPaise)}</span>
                    </div>
                  )}
                  {settlement.collectFromTenantPaise > 0 && (
                    <div className="flex justify-between font-semibold text-red-700">
                      <span>Collect from tenant</span>
                      <span>
                        {formatPaise(settlement.collectFromTenantPaise)}
                      </span>
                    </div>
                  )}
                  {settlement.refundToTenantPaise === 0 &&
                    settlement.collectFromTenantPaise === 0 && (
                      <p className="text-center text-muted-foreground">
                        Nothing to settle — all square.
                      </p>
                    )}
                </div>
              </div>
            ) : (
              <p className="py-4 text-center text-sm text-muted-foreground">
                {preview.isExecuting ? "Calculating…" : "Pick a date to preview."}
              </p>
            )}

            {settlement && settlement.collectFromTenantPaise > 0 && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={collectNow}
                  onCheckedChange={(c) => setCollectNow(c === true)}
                />
                Record the collected amount as a cash payment now
              </label>
            )}

            <DialogFooter>
              <Button
                disabled={!settlement || commit.isExecuting}
                onClick={() =>
                  commit.execute({
                    tenancyId,
                    tenantId,
                    leaveDate,
                    collectNow,
                  })
                }
              >
                {commit.isExecuting ? "Settling…" : "Confirm move-out"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

function ShiftRoomButton({
  tenancyId,
  tenantId,
  vacantBeds,
  rentPaise,
}: {
  tenancyId: string;
  tenantId: string;
  vacantBeds: VacantBed[];
  rentPaise: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [bedId, setBedId] = useState("");
  const [rentRupees, setRentRupees] = useState(rentPaise / 100);

  const { execute, isExecuting } = useAction(shiftRoomAction, {
    onSuccess() {
      toast.success("Tenant shifted");
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={vacantBeds.length === 0}>
          <ArrowRightLeft className="size-4" /> Shift room
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Shift to another bed</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label>New bed</Label>
            <Select value={bedId} onValueChange={setBedId}>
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
          <div className="grid gap-1.5">
            <Label>New rent / month (₹)</Label>
            <Input
              type="number"
              min={0}
              value={rentRupees}
              onChange={(e) => setRentRupees(Number(e.target.value) || 0)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={isExecuting || !bedId}
            onClick={() =>
              execute({
                tenancyId,
                tenantId,
                newBedId: bedId,
                newRentRupees: Math.round(rentRupees),
              })
            }
          >
            {isExecuting ? "Shifting…" : "Shift"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
