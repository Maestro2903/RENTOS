"use client";

import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Check, MessageCircle, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  generateRemindersAction,
  markReminderSentAction,
} from "@/server/actions/notifications";
import { formatDisplayDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Reminder = {
  id: string;
  title: string;
  body: string;
  waUrl: string | null;
  status: string;
  createdAt: string;
};

export function RemindersClient({ reminders }: { reminders: Reminder[] }) {
  const router = useRouter();
  const markSent = useAction(markReminderSentAction, {
    onSuccess() {
      router.refresh();
    },
  });
  const generate = useAction(generateRemindersAction, {
    onSuccess({ data }) {
      toast.success(
        data?.queued
          ? `Queued ${data.queued} reminder(s)`
          : "No new reminders — all up to date",
      );
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  const pending = reminders.filter((r) => r.status === "queued");
  const done = reminders.filter((r) => r.status !== "queued");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {pending.length} to send · {done.length} sent
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={generate.isExecuting}
          onClick={() => generate.execute()}
        >
          <RefreshCw
            className={cn("size-4", generate.isExecuting && "animate-spin")}
          />
          Regenerate
        </Button>
      </div>

      {reminders.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No reminders queued. They&apos;re generated daily for tenants with
          dues, or tap Regenerate.
        </Card>
      ) : (
        <div className="space-y-2">
          {[...pending, ...done].map((r) => (
            <Card
              key={r.id}
              className={cn(
                "gap-2 p-3",
                r.status !== "queued" && "opacity-60",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{r.title}</p>
                    {r.status !== "queued" && (
                      <Badge variant="outline" className="gap-1">
                        <Check className="size-3" /> Sent
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{r.body}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDisplayDate(r.createdAt.slice(0, 10))}
                  </p>
                </div>
                {r.status === "queued" && r.waUrl && (
                  <Button asChild size="sm">
                    <a
                      href={r.waUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => markSent.execute({ id: r.id })}
                    >
                      <MessageCircle className="size-4" /> Send
                    </a>
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
