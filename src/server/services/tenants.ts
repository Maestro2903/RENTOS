import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db";
import { bedStatusView } from "@/server/db/views";
import {
  beds,
  charges,
  floors,
  ledgerTransactions,
  properties,
  rooms,
  tenancies,
  tenants,
} from "@/server/db/schema";
import { getBalancesForTenancies } from "@/server/services/ledger";

export type TenantListItem = {
  tenantId: string;
  tenancyId: string;
  name: string;
  phone: string;
  photoUrl: string | null;
  roomName: string;
  bedLabel: string;
  propertyName: string;
  rentPaise: number;
  status: "active" | "booking" | "moved_out" | "booking_cancelled";
  kycStatus: string;
  agreementStatus: string;
  policeVerificationStatus: string;
  outstandingPaise: number;
};

export async function listTenants(
  orgId: string,
  opts: { propertyId?: string; status?: "active" | "moved_out" } = {},
): Promise<TenantListItem[]> {
  const rows = await db
    .select({
      tenantId: tenants.id,
      tenancyId: tenancies.id,
      name: tenants.name,
      phone: tenants.phone,
      photoUrl: tenants.photoUrl,
      roomName: rooms.name,
      bedLabel: beds.label,
      propertyName: properties.name,
      rentPaise: tenancies.rentPaise,
      status: tenancies.status,
      kycStatus: tenants.kycStatus,
      agreementStatus: tenants.agreementStatus,
      policeVerificationStatus: tenants.policeVerificationStatus,
      noticeDate: tenancies.noticeDate,
    })
    .from(tenancies)
    .innerJoin(tenants, eq(tenants.id, tenancies.tenantId))
    .innerJoin(beds, eq(beds.id, tenancies.bedId))
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .innerJoin(properties, eq(properties.id, tenancies.propertyId))
    .where(
      and(
        eq(tenancies.orgId, orgId),
        opts.propertyId
          ? eq(tenancies.propertyId, opts.propertyId)
          : undefined,
        opts.status === "active"
          ? inArray(tenancies.status, ["active", "booking"])
          : opts.status === "moved_out"
            ? eq(tenancies.status, "moved_out")
            : undefined,
      ),
    )
    .orderBy(desc(tenancies.createdAt));

  const balances = await getBalancesForTenancies(rows.map((r) => r.tenancyId));

  return rows.map((r) => ({
    tenantId: r.tenantId,
    tenancyId: r.tenancyId,
    name: r.name,
    phone: r.phone,
    photoUrl: r.photoUrl,
    roomName: r.roomName,
    bedLabel: r.bedLabel,
    propertyName: r.propertyName,
    rentPaise: r.rentPaise,
    status: r.status,
    kycStatus: r.kycStatus,
    agreementStatus: r.agreementStatus,
    policeVerificationStatus: r.policeVerificationStatus,
    outstandingPaise: balances.get(r.tenancyId)?.outstandingPaise ?? 0,
  }));
}

export type PassbookEntry = {
  kind: "charge" | "transaction";
  id: string;
  date: string;
  label: string;
  chargeType?: string;
  txnType?: string;
  paymentMode?: string | null;
  amountPaise: number;
  voided: boolean;
  periodStart?: string | null;
  periodEnd?: string | null;
};

export type TenantDetail = {
  tenant: typeof tenants.$inferSelect;
  tenancy: typeof tenancies.$inferSelect;
  roomName: string;
  bedLabel: string;
  propertyName: string;
  propertyId: string;
  balance: { outstandingPaise: number; advancePaise: number; depositHeldPaise: number };
  passbook: PassbookEntry[];
};

export async function getActiveTenancyForTenant(
  orgId: string,
  tenantId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ id: tenancies.id })
    .from(tenancies)
    .where(
      and(
        eq(tenancies.orgId, orgId),
        eq(tenancies.tenantId, tenantId),
        inArray(tenancies.status, ["active", "booking"]),
      ),
    )
    .orderBy(desc(tenancies.createdAt))
    .limit(1);
  return row?.id ?? null;
}

export async function getTenantDetail(
  orgId: string,
  tenantId: string,
): Promise<TenantDetail | null> {
  const [tenant] = await db
    .select()
    .from(tenants)
    .where(and(eq(tenants.id, tenantId), eq(tenants.orgId, orgId)));
  if (!tenant) return null;

  const [tc] = await db
    .select()
    .from(tenancies)
    .where(and(eq(tenancies.tenantId, tenantId), eq(tenancies.orgId, orgId)))
    .orderBy(desc(tenancies.createdAt))
    .limit(1);
  if (!tc) return null;

  const [loc] = await db
    .select({
      roomName: rooms.name,
      bedLabel: beds.label,
      propertyName: properties.name,
      propertyId: properties.id,
    })
    .from(beds)
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .innerJoin(properties, eq(properties.id, beds.propertyId))
    .where(eq(beds.id, tc.bedId));

  const { getTenancyBalance } = await import("@/server/services/ledger");
  const balance = await getTenancyBalance(tc.id);
  const passbook = await getPassbook(tc.id);

  return {
    tenant,
    tenancy: tc,
    roomName: loc?.roomName ?? "",
    bedLabel: loc?.bedLabel ?? "",
    propertyName: loc?.propertyName ?? "",
    propertyId: loc?.propertyId ?? "",
    balance,
    passbook,
  };
}

export async function getPassbook(tenancyId: string): Promise<PassbookEntry[]> {
  const chargeRows = await db
    .select()
    .from(charges)
    .where(eq(charges.tenancyId, tenancyId));

  const txnRows = await db
    .select()
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.tenancyId, tenancyId));

  const entries: PassbookEntry[] = [
    ...chargeRows.map((c) => ({
      kind: "charge" as const,
      id: c.id,
      date:
        c.createdAt instanceof Date
          ? c.createdAt.toISOString()
          : String(c.createdAt),
      label: c.description,
      chargeType: c.chargeType,
      amountPaise: c.amountPaise,
      voided: c.voidedAt != null,
      periodStart: c.periodStart,
      periodEnd: c.periodEnd,
    })),
    ...txnRows.map((t) => ({
      kind: "transaction" as const,
      id: t.id,
      date:
        t.receivedAt instanceof Date
          ? t.receivedAt.toISOString()
          : String(t.receivedAt),
      label: txnLabel(t.txnType),
      txnType: t.txnType,
      paymentMode: t.paymentMode,
      amountPaise: t.amountPaise,
      voided: t.voidedAt != null,
    })),
  ];

  return entries.sort((a, b) => (a.date < b.date ? 1 : -1));
}

function txnLabel(type: string): string {
  const labels: Record<string, string> = {
    payment: "Payment received",
    refund: "Refund",
    discount: "Discount",
    waiver: "Waiver",
    deposit_adjustment: "Adjusted from deposit",
    reversal: "Reversal",
  };
  return labels[type] ?? type;
}

/** Vacant beds in a property, for the add-tenant / assign picker. */
export async function listVacantBeds(orgId: string, propertyId: string) {
  return db
    .select({
      bedId: beds.id,
      bedLabel: beds.label,
      roomName: rooms.name,
      floorName: floors.name,
      roomRentPaise: rooms.monthlyRentPaise,
      roomDepositPaise: rooms.depositPaise,
      bedRentPaise: beds.monthlyRentPaise,
      bedDepositPaise: beds.depositPaise,
    })
    .from(bedStatusView)
    .innerJoin(beds, eq(beds.id, bedStatusView.bedId))
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .innerJoin(floors, eq(floors.id, rooms.floorId))
    .where(
      and(
        eq(bedStatusView.orgId, orgId),
        eq(bedStatusView.propertyId, propertyId),
        eq(bedStatusView.status, "vacant"),
      ),
    )
    .orderBy(floors.sortOrder, rooms.name, beds.label);
}
