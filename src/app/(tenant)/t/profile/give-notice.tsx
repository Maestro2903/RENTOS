"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { CalendarClock } from "lucide-react";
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
import { tenantGiveNoticeAction } from "@/server/actions/tenant-portal";
import { formatDisplayDate } from "@/lib/dates";

export function GiveNoticeCard({
  noticeDate,
  expectedLeaveDate,
  today,
}: {
  noticeDate: string | null;
  expectedLeaveDate: string | null;
  today: string;
}) {
  const router = useRouter();
  const [leaveDate, setLeaveDate] = useState(today);
  const { execute, isExecuting } = useAction(tenantGiveNoticeAction, {
    onSuccess() {
      toast.success("Notice submitted — your owner has been informed");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarClock className="size-4" /> Give notice
        </CardTitle>
        <CardDescription>
          Planning to move out? Let your owner know your leave date.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {noticeDate ? (
          <p className="text-sm">
            Notice submitted. Expected leave date:{" "}
            <span className="font-medium">
              {expectedLeaveDate && formatDisplayDate(expectedLeaveDate)}
            </span>
            .
          </p>
        ) : (
          <div className="flex items-end gap-2">
            <div className="grid flex-1 gap-1.5">
              <Label>Expected leave date</Label>
              <Input
                type="date"
                value={leaveDate}
                min={today}
                onChange={(e) => setLeaveDate(e.target.value)}
              />
            </div>
            <Button
              disabled={isExecuting}
              onClick={() => execute({ expectedLeaveDate: leaveDate })}
            >
              Submit notice
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
