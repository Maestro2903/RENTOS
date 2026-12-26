"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Copy, Megaphone, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ask } from "@/components/ui/confirm";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  createAnnouncementAction,
  deleteAnnouncementAction,
} from "@/server/actions/announcements";
import type { AnnouncementRow } from "@/server/services/announcements";
import { formatDisplayDate } from "@/lib/dates";

export function AnnouncementsClient({
  items,
  propertyId,
}: {
  items: AnnouncementRow[];
  propertyId: string | null;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const create = useAction(createAnnouncementAction, {
    onSuccess() {
      toast.success("Announcement posted");
      setTitle("");
      setBody("");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });
  const del = useAction(deleteAnnouncementAction, {
    onSuccess() {
      toast.success("Deleted");
      router.refresh();
    },
  });

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[360px_1fr]">
      {propertyId ? (
        <Card className="lg:sticky lg:top-18">
          <CardHeader>
            <CardTitle className="text-base">New announcement</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="grid gap-1.5">
              <Label>Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Message</Label>
              <Textarea
                className="min-h-28"
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>
            <Button
              disabled={
                create.isExecuting ||
                title.trim().length < 2 ||
                body.trim().length < 2
              }
              onClick={() =>
                create.execute({ propertyId, title, body })
              }
            >
              <Megaphone className="size-4" /> Post announcement
            </Button>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">
          Pick one property at the top to post an announcement.
        </p>
      )}

      <div className="space-y-2">
        {items.length === 0 ? (
          <Card className="p-10 text-center text-sm text-muted-foreground">
            No announcements yet.
          </Card>
        ) : (
          items.map((a) => (
            <Card key={a.id} className="gap-2 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{a.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.propertyName} · {formatDisplayDate(a.createdAt.slice(0, 10))}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() => {
                      navigator.clipboard.writeText(`${a.title}\n\n${a.body}`);
                      toast.success("Copied — paste into your WhatsApp group");
                    }}
                  >
                    <Copy className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground"
                    aria-label={`Delete ${a.title}`}
                    onClick={async () => {
                      if (await ask({ title: "Delete this announcement?", text: `“${a.title}” disappears for every tenant.`, action: "Delete" })) del.execute({ id: a.id });
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              <p className="text-sm">{a.body}</p>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
