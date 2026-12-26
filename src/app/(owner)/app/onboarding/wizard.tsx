"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createPropertyAction } from "@/server/actions/inventory";
import { rupeesToPaise } from "@/lib/money";

type FloorDraft = {
  name: string;
  roomCount: number;
  startNumber: number;
  sharingType: number;
  hasAc: boolean;
  rentRupees: number;
  depositRupees: number;
};

const sharingLabels: Record<number, string> = {
  1: "Single",
  2: "Double sharing",
  3: "Triple sharing",
  4: "Four sharing",
  5: "Five sharing",
  6: "Six sharing",
};

function defaultFloor(i: number): FloorDraft {
  return {
    name: i === 0 ? "Ground Floor" : `Floor ${i}`,
    roomCount: 4,
    startNumber: (i + 1) * 100 + 1,
    sharingType: 2,
    hasAc: false,
    rentRupees: 8000,
    depositRupees: 10000,
  };
}

export function OnboardingWizard() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [basics, setBasics] = useState({
    name: "",
    propertyType: "pg",
    addressLine: "",
    city: "",
    pincode: "",
  });
  const [floorDrafts, setFloorDrafts] = useState<FloorDraft[]>([
    defaultFloor(0),
  ]);

  const { execute, isExecuting } = useAction(createPropertyAction, {
    onSuccess() {
      toast.success("Property created");
      router.push("/app/rooms");
      router.refresh();
    },
    onError({ error }) {
      toast.error(error.serverError ?? "Could not create property");
    },
  });

  function updateFloor(i: number, patch: Partial<FloorDraft>) {
    setFloorDrafts((f) =>
      f.map((fl, idx) => (idx === i ? { ...fl, ...patch } : fl)),
    );
  }

  const totalBeds = floorDrafts.reduce(
    (a, f) => a + f.roomCount * f.sharingType,
    0,
  );

  function submit() {
    execute({
      name: basics.name,
      propertyType: basics.propertyType as
        | "pg"
        | "hostel"
        | "coliving"
        | "flat"
        | "apartment"
        | "other",
      addressLine: basics.addressLine || undefined,
      city: basics.city || undefined,
      pincode: basics.pincode || undefined,
      floors: floorDrafts.map((f) => ({
        name: f.name,
        rooms: Array.from({ length: f.roomCount }, (_, r) => ({
          name: String(f.startNumber + r),
          sharingType: f.sharingType,
          hasAc: f.hasAc,
          monthlyRentPaise: rupeesToPaise(f.rentRupees),
          depositPaise: rupeesToPaise(f.depositRupees),
        })),
      })),
    });
  }

  if (step === 1) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Property details</CardTitle>
          <CardDescription>Step 1 of 2</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="pname">Property name</Label>
            <Input
              id="pname"
              value={basics.name}
              onChange={(e) => setBasics({ ...basics, name: e.target.value })}
            />
          </div>
          <div className="grid gap-2">
            <Label>Property type</Label>
            <Select
              value={basics.propertyType}
              onValueChange={(v) => setBasics({ ...basics, propertyType: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pg">PG</SelectItem>
                <SelectItem value="hostel">Hostel</SelectItem>
                <SelectItem value="coliving">Co-living</SelectItem>
                <SelectItem value="flat">Flat</SelectItem>
                <SelectItem value="apartment">Apartment</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="paddr">Address</Label>
            <Input
              id="paddr"
              value={basics.addressLine}
              onChange={(e) =>
                setBasics({ ...basics, addressLine: e.target.value })
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="pcity">City</Label>
              <Input
                id="pcity"
                value={basics.city}
                onChange={(e) => setBasics({ ...basics, city: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ppin">Pincode</Label>
              <Input
                id="ppin"
                value={basics.pincode}
                onChange={(e) =>
                  setBasics({ ...basics, pincode: e.target.value })
                }
              />
            </div>
          </div>
          <Button
            className="mt-2"
            disabled={basics.name.trim().length < 2}
            onClick={() => setStep(2)}
          >
            Next: floors & rooms
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {floorDrafts.map((floor, i) => (
        <Card key={i}>
          <CardHeader className="flex-row items-center justify-between">
            <Input
              className="max-w-44 font-medium"
              value={floor.name}
              onChange={(e) => updateFloor(i, { name: e.target.value })}
            />
            {floorDrafts.length > 1 && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() =>
                  setFloorDrafts((f) => f.filter((_, idx) => idx !== i))
                }
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <div className="grid gap-1.5">
              <Label>Rooms</Label>
              <Input
                type="number"
                min={1}
                max={100}
                value={floor.roomCount}
                onChange={(e) =>
                  updateFloor(i, { roomCount: Number(e.target.value) || 1 })
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Room no. starts at</Label>
              <Input
                type="number"
                value={floor.startNumber}
                onChange={(e) =>
                  updateFloor(i, { startNumber: Number(e.target.value) || 1 })
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Sharing</Label>
              <Select
                value={String(floor.sharingType)}
                onValueChange={(v) => updateFloor(i, { sharingType: Number(v) })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(sharingLabels).map(([n, label]) => (
                    <SelectItem key={n} value={n}>
                      {label}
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
                value={floor.rentRupees}
                onChange={(e) =>
                  updateFloor(i, { rentRupees: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Deposit / bed (₹)</Label>
              <Input
                type="number"
                min={0}
                value={floor.depositRupees}
                onChange={(e) =>
                  updateFloor(i, {
                    depositRupees: Number(e.target.value) || 0,
                  })
                }
              />
            </div>
            <div className="flex items-end gap-2 pb-1">
              <Checkbox
                id={`ac-${i}`}
                checked={floor.hasAc}
                onCheckedChange={(c) => updateFloor(i, { hasAc: c === true })}
              />
              <Label htmlFor={`ac-${i}`}>AC rooms</Label>
            </div>
          </CardContent>
        </Card>
      ))}

      <Button
        variant="outline"
        onClick={() =>
          setFloorDrafts((f) => [...f, defaultFloor(f.length)])
        }
      >
        <Plus className="size-4" /> Add floor
      </Button>

      <Card>
        <CardContent className="flex items-center justify-between pt-4">
          <p className="text-sm text-muted-foreground">
            {floorDrafts.length} floor{floorDrafts.length > 1 ? "s" : ""} ·{" "}
            {floorDrafts.reduce((a, f) => a + f.roomCount, 0)} rooms ·{" "}
            {totalBeds} beds
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button onClick={submit} disabled={isExecuting}>
              {isExecuting ? "Creating…" : "Create property"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
