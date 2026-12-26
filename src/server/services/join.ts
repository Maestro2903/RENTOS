import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { documents, properties, tenancies, tenants } from "@/server/db/schema";

export type JoinContext = {
  token: string;
  tenantId: string;
  tenancyId: string;
  orgId: string;
  name: string;
  phone: string;
  propertyName: string;
  rentPaise: number;
  depositPaise: number;
  doj: string;
  alreadySubmitted: boolean;
  hasPin: boolean;
  docTypes: string[];
};

export async function getJoinContext(
  token: string,
): Promise<JoinContext | null> {
  const [row] = await db
    .select({
      tenantId: tenants.id,
      tenancyId: tenancies.id,
      orgId: tenancies.orgId,
      name: tenants.name,
      phone: tenants.phone,
      rentPaise: tenancies.rentPaise,
      depositPaise: tenancies.depositPaise,
      doj: tenancies.doj,
      kycStatus: tenants.kycStatus,
      pinHash: tenants.pinHash,
      propertyName: properties.name,
    })
    .from(tenancies)
    .innerJoin(tenants, eq(tenants.id, tenancies.tenantId))
    .innerJoin(properties, eq(properties.id, tenancies.propertyId))
    .where(eq(tenancies.onboardingToken, token))
    .limit(1);

  if (!row) return null;

  const docs = await db
    .select({ docType: documents.docType })
    .from(documents)
    .where(
      and(
        eq(documents.ownerType, "tenant_kyc"),
        eq(documents.ownerId, row.tenantId),
      ),
    );

  return {
    token,
    tenantId: row.tenantId,
    tenancyId: row.tenancyId,
    orgId: row.orgId,
    name: row.name,
    phone: row.phone,
    propertyName: row.propertyName,
    rentPaise: row.rentPaise,
    depositPaise: row.depositPaise,
    doj: row.doj,
    alreadySubmitted: row.kycStatus !== "not_started",
    hasPin: row.pinHash != null,
    docTypes: docs.map((d) => d.docType),
  };
}
