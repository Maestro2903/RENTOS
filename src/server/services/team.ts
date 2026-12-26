import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/server/db";
import { memberPermissions, orgMemberships, users } from "@/server/db/schema";
import { presetFor, type PermissionSet } from "@/server/authz/permissions";

export type TeamMember = {
  membershipId: string;
  userId: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  designation: string | null;
  isActive: boolean;
};

export async function listTeam(orgId: string): Promise<TeamMember[]> {
  const rows = await db
    .select({
      membershipId: orgMemberships.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      role: orgMemberships.role,
      designation: orgMemberships.designation,
      isActive: orgMemberships.isActive,
    })
    .from(orgMemberships)
    .innerJoin(users, eq(users.id, orgMemberships.userId))
    .where(eq(orgMemberships.orgId, orgId))
    .orderBy(desc(orgMemberships.createdAt));
  return rows;
}

export async function getMemberPermissions(
  orgId: string,
  membershipId: string,
): Promise<PermissionSet | null> {
  const [m] = await db
    .select({ role: orgMemberships.role })
    .from(orgMemberships)
    .where(
      and(
        eq(orgMemberships.id, membershipId),
        eq(orgMemberships.orgId, orgId),
      ),
    );
  if (!m) return null;
  const preset = presetFor(m.role);
  const rows = await db
    .select()
    .from(memberPermissions)
    .where(eq(memberPermissions.membershipId, membershipId));
  for (const r of rows) {
    (preset as Record<string, unknown>)[r.module] = {
      canView: r.canView,
      canAdd: r.canAdd,
      canEdit: r.canEdit,
      canRemove: r.canRemove,
    };
  }
  return preset;
}

/** True if the org still has another active owner besides `membershipId`. */
export async function hasAnotherOwner(
  orgId: string,
  membershipId: string,
): Promise<boolean> {
  const owners = await db
    .select({ id: orgMemberships.id })
    .from(orgMemberships)
    .where(
      and(
        eq(orgMemberships.orgId, orgId),
        eq(orgMemberships.role, "owner"),
        eq(orgMemberships.isActive, true),
        ne(orgMemberships.id, membershipId),
      ),
    );
  return owners.length > 0;
}
