import { cache } from "react";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { memberPermissions, orgMemberships, orgs } from "@/server/db/schema";
import {
  presetFor,
  type PermissionSet,
  type PermModule,
  PERM_MODULES,
} from "@/server/authz/permissions";

export type SessionContext = {
  userId: string;
  userName: string;
  orgId: string;
  orgName: string;
  membershipId: string;
  role: "owner" | "admin" | "manager" | "staff" | "broker";
  permissions: PermissionSet;
};

/**
 * Resolves the signed-in user's org membership + permissions. Cached per
 * request. Owner/admin get everything; other roles use their stored
 * member_permissions rows, falling back to the role preset if none exist.
 */
export const getSessionContext = cache(async (): Promise<SessionContext> => {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const membership = await db
    .select({
      membershipId: orgMemberships.id,
      orgId: orgMemberships.orgId,
      role: orgMemberships.role,
      orgName: orgs.name,
    })
    .from(orgMemberships)
    .innerJoin(orgs, eq(orgs.id, orgMemberships.orgId))
    .where(
      and(
        eq(orgMemberships.userId, session.user.id),
        eq(orgMemberships.isActive, true),
      ),
    )
    .limit(1);

  if (!membership[0]) redirect("/signup");
  const m = membership[0];

  let permissions: PermissionSet;
  if (m.role === "owner" || m.role === "admin") {
    permissions = presetFor(m.role);
  } else {
    const rows = await db
      .select()
      .from(memberPermissions)
      .where(eq(memberPermissions.membershipId, m.membershipId));
    // Start from the role preset, then apply any stored per-module overrides.
    permissions = presetFor(m.role);
    for (const r of rows) {
      if (PERM_MODULES.includes(r.module as PermModule)) {
        permissions[r.module as PermModule] = {
          canView: r.canView,
          canAdd: r.canAdd,
          canEdit: r.canEdit,
          canRemove: r.canRemove,
        };
      }
    }
  }

  return {
    userId: session.user.id,
    userName: session.user.name ?? "",
    orgId: m.orgId,
    orgName: m.orgName,
    membershipId: m.membershipId,
    role: m.role,
    permissions,
  };
});
