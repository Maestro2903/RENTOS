"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Copy, Plus, Shield, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ask } from "@/components/ui/confirm";
import { Card } from "@/components/ui/card";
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
import {
  addTeamMemberAction,
  removeMemberAction,
  updateMemberRoleAction,
} from "@/server/actions/team";
import type { TeamMember } from "@/server/services/team";

const roleTone: Record<string, string> = {
  owner: "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200",
  admin: "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200",
  manager: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  staff: "border-zinc-300 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900",
  broker: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
};

export function TeamClient({
  members,
  canManage,
  selfMembershipId,
}: {
  members: TeamMember[];
  canManage: boolean;
  selfMembershipId: string;
}) {
  const router = useRouter();
  const updateRole = useAction(updateMemberRoleAction, {
    onSuccess() {
      toast.success("Role updated");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });
  const remove = useAction(removeMemberAction, {
    onSuccess() {
      toast.success("Member removed");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {members
          .filter((m) => m.isActive)
          .map((m) => (
            <Card key={m.membershipId} className="flex-row items-center gap-3 p-3">
              <Avatar className="size-9">
                <AvatarFallback>
                  {m.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="font-medium">{m.name}</p>
                  {m.membershipId === selfMembershipId && (
                    <Badge variant="secondary">You</Badge>
                  )}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {m.email ?? m.phone}
                  {m.designation && ` · ${m.designation}`}
                </p>
              </div>
              {m.role === "owner" || !canManage || m.membershipId === selfMembershipId ? (
                <Badge variant="outline" className={roleTone[m.role]}>
                  {m.role}
                </Badge>
              ) : (
                <Select
                  value={m.role}
                  onValueChange={(v) =>
                    updateRole.execute({
                      membershipId: m.membershipId,
                      role: v as "admin" | "manager" | "staff" | "broker",
                    })
                  }
                >
                  <SelectTrigger size="sm" className={`w-28 ${roleTone[m.role]}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="manager">Manager</SelectItem>
                    <SelectItem value="staff">Staff</SelectItem>
                    <SelectItem value="broker">Broker</SelectItem>
                  </SelectContent>
                </Select>
              )}
              {canManage &&
                m.role !== "owner" &&
                m.membershipId !== selfMembershipId && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground"
                    aria-label={`Remove ${m.name}`}
                    onClick={async () => {
                      if (await ask({ title: `Remove ${m.name}?`, text: "They can no longer sign in to this account.", action: "Remove" })) remove.execute({ membershipId: m.membershipId });
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
            </Card>
          ))}
      </div>

      <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
        <div className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
          <Shield className="size-3.5" /> Role permissions
        </div>
        <p>
          <b>Admin</b> — full access. <b>Manager</b> — everything except team &
          settings. <b>Staff</b> — tenants, dues, complaints, utilities.{" "}
          <b>Broker</b> — inventory & own leads only (tenant details hidden).
        </p>
      </div>
    </div>
  );
}

export function AddMemberButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [creds, setCreds] = useState<{ email: string; tempPassword: string } | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    designation: "",
    role: "staff" as "admin" | "manager" | "staff" | "broker",
  });

  const { execute, isExecuting } = useAction(addTeamMemberAction, {
    onSuccess({ data }) {
      if (data) setCreds(data);
      toast.success("Member added");
      router.refresh();
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setCreds(null);
          setForm({ name: "", email: "", designation: "", role: "staff" });
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" /> Add member
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        {creds ? (
          <>
            <DialogHeader>
              <DialogTitle>Member added</DialogTitle>
              <DialogDescription>
                Share these login details — they can change the password after
                signing in.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
              <p>Email: <b>{creds.email}</b></p>
              <p>Temporary password: <b>{creds.tempPassword}</b></p>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `Login to RentOS — email: ${creds.email}, password: ${creds.tempPassword}`,
                  );
                  toast.success("Copied");
                }}
              >
                <Copy className="size-4" /> Copy
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Add team member</DialogTitle>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label>Name</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Email</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label>Role</Label>
                  <Select
                    value={form.role}
                    onValueChange={(v) =>
                      setForm({ ...form, role: v as typeof form.role })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="manager">Manager</SelectItem>
                      <SelectItem value="staff">Staff</SelectItem>
                      <SelectItem value="broker">Broker</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label>Designation</Label>
                  <Input
                    value={form.designation}
                    onChange={(e) =>
                      setForm({ ...form, designation: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button
                disabled={
                  isExecuting ||
                  form.name.trim().length < 2 ||
                  !form.email.includes("@")
                }
                onClick={() =>
                  execute({
                    name: form.name,
                    email: form.email,
                    designation: form.designation || undefined,
                    role: form.role,
                  })
                }
              >
                {isExecuting ? "Adding…" : "Add member"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
