import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { tenants } from "@/server/db/schema";
import { getActiveTenancyForTenant } from "@/server/services/tenants";

const COOKIE = "rentos-tenant";
const secret = new TextEncoder().encode(
  process.env.AUTH_SECRET ?? "dev-secret",
);

export type TenantSession = {
  tenantId: string;
  orgId: string;
  name: string;
};

export async function createTenantSession(t: TenantSession): Promise<void> {
  const token = await new SignJWT({ orgId: t.orgId, name: t.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(t.tenantId)
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret);

  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function getTenantSession(): Promise<TenantSession | null> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    return {
      tenantId: payload.sub as string,
      orgId: payload.orgId as string,
      name: payload.name as string,
    };
  } catch {
    return null;
  }
}

export async function clearTenantSession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE);
}

/** Resolve the tenant's active tenancy id, or null. */
export async function getTenantActiveTenancy(
  session: TenantSession,
): Promise<string | null> {
  return getActiveTenancyForTenant(session.orgId, session.tenantId);
}

export async function findTenantByPhone(phone: string) {
  const normalized = phone.startsWith("+")
    ? phone
    : `+91${phone.replace(/\D/g, "")}`;
  const [t] = await db
    .select({
      id: tenants.id,
      orgId: tenants.orgId,
      name: tenants.name,
      pinHash: tenants.pinHash,
    })
    .from(tenants)
    .where(and(eq(tenants.phone, normalized)))
    .limit(1);
  return t ?? null;
}
