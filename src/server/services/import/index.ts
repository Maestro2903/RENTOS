import Papa from "papaparse";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { bedStatusView } from "@/server/db/views";
import { beds, floors, rooms, tenancies, tenants } from "@/server/db/schema";
import { postCharge } from "@/server/services/ledger";
import { firstRentPeriod } from "@/server/services/rent-engine/cycles";

export type ImportError = { row: number; message: string };
export type ImportResult = { imported: number; errors: ImportError[] };

const BED_LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function normalizePhone(p: string): string {
  const t = p.trim();
  return t.startsWith("+") ? t : `+91${t.replace(/\D/g, "")}`;
}

function parseCsv(csv: string): Record<string, string>[] {
  const res = Papa.parse<Record<string, string>>(csv.trim(), {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim().toLowerCase(),
  });
  return res.data;
}

export const TENANT_TEMPLATE =
  "name,phone,room,rent,deposit,doj\nAarav Sharma,9876543210,103,10000,15000,2026-07-01\n";

export const ROOM_TEMPLATE =
  "floor,room,sharing,ac,rent,deposit\nGround Floor,101,2,yes,10000,15000\n";

/** Import tenants; each row assigned to a vacant bed in the named room. */
export async function importTenantsFromCsv(
  orgId: string,
  propertyId: string,
  csv: string,
  membershipId?: string,
): Promise<ImportResult> {
  const rowsData = parseCsv(csv);
  const errors: ImportError[] = [];
  let imported = 0;

  // room-name → room id
  const roomRows = await db
    .select({ id: rooms.id, name: rooms.name })
    .from(rooms)
    .where(and(eq(rooms.orgId, orgId), eq(rooms.propertyId, propertyId)));
  const roomByName = new Map(roomRows.map((r) => [r.name.toLowerCase(), r.id]));

  for (let i = 0; i < rowsData.length; i++) {
    const r = rowsData[i];
    const rowNum = i + 2; // + header + 1-index
    try {
      const name = (r.name ?? "").trim();
      const phone = (r.phone ?? "").trim();
      const roomName = (r.room ?? "").trim();
      if (name.length < 2) throw new Error("missing name");
      if (phone.length < 6) throw new Error("missing/invalid phone");
      const roomId = roomByName.get(roomName.toLowerCase());
      if (!roomId) throw new Error(`room "${roomName}" not found`);

      const rent = Math.round(Number(r.rent || 0) * 100);
      const deposit = Math.round(Number(r.deposit || 0) * 100);
      const doj = (r.doj || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(doj))
        throw new Error("doj must be YYYY-MM-DD");

      // find a vacant bed in the room
      const [vacant] = await db
        .select({ bedId: bedStatusView.bedId })
        .from(bedStatusView)
        .where(
          and(
            eq(bedStatusView.roomId, roomId),
            eq(bedStatusView.status, "vacant"),
          ),
        )
        .limit(1);
      if (!vacant) throw new Error(`no vacant bed in room "${roomName}"`);

      await db.transaction(async (tx) => {
        let [tenant] = await tx
          .select()
          .from(tenants)
          .where(
            and(eq(tenants.orgId, orgId), eq(tenants.phone, normalizePhone(phone))),
          );
        if (!tenant) {
          [tenant] = await tx
            .insert(tenants)
            .values({ orgId, name, phone: normalizePhone(phone) })
            .returning();
        }
        const [tc] = await tx
          .insert(tenancies)
          .values({
            orgId,
            propertyId,
            bedId: vacant.bedId,
            tenantId: tenant.id,
            status: "active",
            rentPaise: rent,
            depositPaise: deposit,
            rentCycleType: "month_start",
            doj,
            createdByMembershipId: membershipId,
          })
          .returning();

        if (deposit > 0)
          await postCharge(
            {
              orgId,
              tenancyId: tc.id,
              tenantId: tenant.id,
              propertyId,
              chargeType: "security_deposit",
              description: "Security deposit",
              amountPaise: deposit,
              dueDate: doj,
              sourceKey: "deposit",
              createdByMembershipId: membershipId,
            },
            tx,
          );
        if (rent > 0) {
          const period = firstRentPeriod(doj, "month_start", rent);
          await postCharge(
            {
              orgId,
              tenancyId: tc.id,
              tenantId: tenant.id,
              propertyId,
              chargeType: "rent",
              description: period.prorated ? "Rent (pro-rated)" : "Rent",
              amountPaise: period.amountPaise,
              dueDate: period.periodStart,
              periodStart: period.periodStart,
              periodEnd: period.periodEnd,
              source: "rent_engine",
              sourceKey: period.sourceKey,
              createdByMembershipId: membershipId,
            },
            tx,
          );
        }
      });
      imported++;
    } catch (e) {
      errors.push({ row: rowNum, message: e instanceof Error ? e.message : "error" });
    }
  }
  return { imported, errors };
}

/** Import rooms + beds; creates floors on demand. */
export async function importRoomsFromCsv(
  orgId: string,
  propertyId: string,
  csv: string,
): Promise<ImportResult> {
  const rowsData = parseCsv(csv);
  const errors: ImportError[] = [];
  let imported = 0;

  const floorRows = await db
    .select({ id: floors.id, name: floors.name, sortOrder: floors.sortOrder })
    .from(floors)
    .where(and(eq(floors.orgId, orgId), eq(floors.propertyId, propertyId)));
  const floorByName = new Map(floorRows.map((f) => [f.name.toLowerCase(), f.id]));
  let nextSort = Math.max(-1, ...floorRows.map((f) => f.sortOrder)) + 1;

  for (let i = 0; i < rowsData.length; i++) {
    const r = rowsData[i];
    const rowNum = i + 2;
    try {
      const floorName = (r.floor || "").trim() || "Ground Floor";
      const roomName = (r.room || "").trim();
      if (!roomName) throw new Error("missing room name");
      const sharing = Math.max(1, Math.min(12, Number(r.sharing || 1)));
      const hasAc = /^(y|yes|true|1)$/i.test((r.ac || "").trim());
      const rent = Math.round(Number(r.rent || 0) * 100);
      const deposit = Math.round(Number(r.deposit || 0) * 100);

      await db.transaction(async (tx) => {
        let floorId = floorByName.get(floorName.toLowerCase());
        if (!floorId) {
          const [f] = await tx
            .insert(floors)
            .values({ orgId, propertyId, name: floorName, sortOrder: nextSort++ })
            .returning({ id: floors.id });
          floorId = f.id;
          floorByName.set(floorName.toLowerCase(), floorId);
        }
        const [room] = await tx
          .insert(rooms)
          .values({
            orgId,
            propertyId,
            floorId,
            name: roomName,
            sharingType: sharing,
            hasAc,
            monthlyRentPaise: rent,
            depositPaise: deposit,
          })
          .returning({ id: rooms.id });
        await tx.insert(beds).values(
          Array.from({ length: sharing }, (_, b) => ({
            orgId,
            propertyId,
            roomId: room.id,
            label: `${roomName}-${BED_LABELS[b] ?? b + 1}`,
          })),
        );
      });
      imported++;
    } catch (e) {
      errors.push({ row: rowNum, message: e instanceof Error ? e.message : "error" });
    }
  }
  return { imported, errors };
}
