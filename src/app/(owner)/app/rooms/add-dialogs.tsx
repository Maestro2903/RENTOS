"use client";

import { useState } from "react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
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
  addFloorAction,
  addRoomAction,
  updateRoomAction,
} from "@/server/actions/inventory";
import { rupeesToPaise } from "@/lib/money";
import type { FloorNode } from "@/server/services/inventory";

export function AddFloorButton({ propertyId }: { propertyId: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const { execute, isExecuting } = useAction(addFloorAction, {
    onSuccess() {
      toast.success("Floor added");
      setOpen(false);
      setName("");
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Plus className="size-4" /> Add floor
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Add floor</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="floor-name">Floor name</Label>
          <Input
            id="floor-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button
            disabled={isExecuting || !name.trim()}
            onClick={() => execute({ propertyId, name })}
          >
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const sharingOptions = [1, 2, 3, 4, 5, 6];

export function AddRoomButton({ floorId }: { floorId: string }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    sharingType: 2,
    hasAc: false,
    rentRupees: 8000,
    depositRupees: 10000,
  });
  const { execute, isExecuting } = useAction(addRoomAction, {
    onSuccess() {
      toast.success("Room added");
      setOpen(false);
      setForm((f) => ({ ...f, name: "" }));
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Plus className="size-4" /> Room
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add room</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5">
            <Label>Room name / number</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Sharing</Label>
            <Select
              value={String(form.sharingType)}
              onValueChange={(v) =>
                setForm({ ...form, sharingType: Number(v) })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sharingOptions.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n} bed{n > 1 ? "s" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label>Rent / bed (₹)</Label>
            <Input
              type="number"
              min={0}
              value={form.rentRupees}
              onChange={(e) =>
                setForm({ ...form, rentRupees: Number(e.target.value) || 0 })
              }
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Deposit / bed (₹)</Label>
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
          <div className="col-span-2 flex items-center gap-2">
            <Checkbox
              id="room-ac"
              checked={form.hasAc}
              onCheckedChange={(c) => setForm({ ...form, hasAc: c === true })}
            />
            <Label htmlFor="room-ac">AC room</Label>
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={isExecuting || !form.name.trim()}
            onClick={() =>
              execute({
                floorId,
                name: form.name,
                sharingType: form.sharingType,
                hasAc: form.hasAc,
                monthlyRentPaise: rupeesToPaise(form.rentRupees),
                depositPaise: rupeesToPaise(form.depositRupees),
              })
            }
          >
            Add room
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditRoomButton({
  room,
}: {
  room: FloorNode["rooms"][number];
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: room.name,
    hasAc: room.hasAc,
    rentRupees: room.monthlyRentPaise / 100,
    depositRupees: room.depositPaise / 100,
  });
  const { execute, isExecuting } = useAction(updateRoomAction, {
    onSuccess() {
      toast.success("Room updated");
      setOpen(false);
    },
    onError: ({ error }) => toast.error(error.serverError ?? "Failed"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="size-7">
          <Pencil className="size-3.5" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit room {room.name}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5">
            <Label>Room name</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Rent / bed (₹)</Label>
            <Input
              type="number"
              min={0}
              value={form.rentRupees}
              onChange={(e) =>
                setForm({ ...form, rentRupees: Number(e.target.value) || 0 })
              }
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Deposit / bed (₹)</Label>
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
          <div className="flex items-end gap-2 pb-1.5">
            <Checkbox
              id={`edit-ac-${room.id}`}
              checked={form.hasAc}
              onCheckedChange={(c) => setForm({ ...form, hasAc: c === true })}
            />
            <Label htmlFor={`edit-ac-${room.id}`}>AC room</Label>
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={isExecuting || !form.name.trim()}
            onClick={() =>
              execute({
                roomId: room.id,
                name: form.name,
                hasAc: form.hasAc,
                monthlyRentPaise: rupeesToPaise(form.rentRupees),
                depositPaise: rupeesToPaise(form.depositRupees),
              })
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
