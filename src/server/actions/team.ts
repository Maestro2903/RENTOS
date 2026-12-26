"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/server/db";
import { memberPermissions, orgMemberships, users } from "@/server/db/schema";
import { hashPassword } from "@/server/auth/password";
import { authorize } from "@/server/authz/authorize";
import { presetFor, PERM_MODULES } from "@/server/authz/permissions";
import { hasAnotherOwner } from "@/server/services/team";
import { ActionError, authActionClient } from "./safe-action";

/** Seed a membership's permission rows from its role preset. */
async function seedPermissions(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  orgId: string,
  membershipId: string,
  role: string,
) {
  const preset = presetFor(role);
  await tx.insert(memberPermissions).values(
    PERM_MODULES.map((module) => ({
      orgId,
      membershipId,
      module,
      canView: preset[module].canView,
      canAdd: preset[module].canAdd,
      canEdit: preset[module].canEdit,
      canRemove: preset[module].canRemove,
    })),
  );
}

export const addTeamMemberAction = authActionClient
  .inputSchema(
    z.object({
      name: z.string().min(2),
      email: z.string().email(),
      designation: z.string().optional(),
      role: z.enum(["admin", "manager", "staff", "broker"]),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "team", "add");
    const email = parsedInput.email.toLowerCase();

    const existing = await db.query.users.findFirst({
      where: eq(users.email, email),
    });
    if (existing) {
      throw new ActionError("A user with this email already exists");
    }

    // temporary password shown once to the owner to hand over
    const tempPassword = `rentos-${nanoid(8)}`;
    const passwordHash = await hashPassword(tempPassword);

    await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ name: parsedInput.name, email, passwordHash })
        .returning({ id: users.id });
      const [membership] = await tx
        .insert(orgMemberships)
        .values({
          orgId: ctx.orgId,
          userId: user.id,
          role: parsedInput.role,
          designation: parsedInput.designation,
        })
        .returning({ id: orgMemberships.id });
      await seedPermissions(tx, ctx.orgId, membership.id, parsedInput.role);
    });

    revalidatePath("/app/team");
    return { email, tempPassword };
  });

export const updateMemberRoleAction = authActionClient
  .inputSchema(
    z.object({
      membershipId: z.string().uuid(),
      role: z.enum(["admin", "manager", "staff", "broker"]),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "team", "edit");
    if (parsedInput.membershipId === ctx.membershipId) {
      throw new ActionError("You can't change your own role");
    }
    // Don't let the last owner be demoted (the enum can't set owner back).
    const [target] = await db
      .select({ role: orgMemberships.role })
      .from(orgMemberships)
      .where(
        and(
          eq(orgMemberships.id, parsedInput.membershipId),
          eq(orgMemberships.orgId, ctx.orgId),
        ),
      );
    if (!target) throw new ActionError("Member not found");
    if (
      target.role === "owner" &&
      !(await hasAnotherOwner(ctx.orgId, parsedInput.membershipId))
    ) {
      throw new ActionError("Can't demote the only owner");
    }
    await db.transaction(async (tx) => {
      await tx
        .update(orgMemberships)
        .set({ role: parsedInput.role, updatedAt: new Date() })
        .where(
          and(
            eq(orgMemberships.id, parsedInput.membershipId),
            eq(orgMemberships.orgId, ctx.orgId),
          ),
        );
      // reset permissions to the new role's preset
      await tx
        .delete(memberPermissions)
        .where(eq(memberPermissions.membershipId, parsedInput.membershipId));
      await seedPermissions(
        tx,
        ctx.orgId,
        parsedInput.membershipId,
        parsedInput.role,
      );
    });
    revalidatePath("/app/team");
    return { ok: true };
  });

export const toggleModulePermissionAction = authActionClient
  .inputSchema(
    z.object({
      membershipId: z.string().uuid(),
      module: z.enum(PERM_MODULES),
      action: z.enum(["view", "add", "edit", "remove"]),
      value: z.boolean(),
    }),
  )
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "team", "edit");
    // Prevent self-escalation: a member with team.edit can't grant
    // themselves permissions (must be an owner/admin acting on others).
    if (parsedInput.membershipId === ctx.membershipId) {
      throw new ActionError("You can't change your own permissions");
    }
    const col =
      parsedInput.action === "view"
        ? "canView"
        : parsedInput.action === "add"
          ? "canAdd"
          : parsedInput.action === "edit"
            ? "canEdit"
            : "canRemove";
    await db
      .update(memberPermissions)
      .set({ [col]: parsedInput.value })
      .where(
        and(
          eq(memberPermissions.membershipId, parsedInput.membershipId),
          eq(memberPermissions.module, parsedInput.module),
          eq(memberPermissions.orgId, ctx.orgId),
        ),
      );
    revalidatePath("/app/team");
    return { ok: true };
  });

export const removeMemberAction = authActionClient
  .inputSchema(z.object({ membershipId: z.string().uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    authorize(ctx, "team", "remove");
    if (parsedInput.membershipId === ctx.membershipId) {
      throw new ActionError("You can't remove yourself");
    }
    // don't allow removing the last owner
    const [target] = await db
      .select({ role: orgMemberships.role })
      .from(orgMemberships)
      .where(
        and(
          eq(orgMemberships.id, parsedInput.membershipId),
          eq(orgMemberships.orgId, ctx.orgId),
        ),
      );
    if (target?.role === "owner" && !(await hasAnotherOwner(ctx.orgId, parsedInput.membershipId))) {
      throw new ActionError("Can't remove the only owner");
    }
    await db
      .update(orgMemberships)
      .set({ isActive: false, updatedAt: new Date() })
      .where(
        and(
          eq(orgMemberships.id, parsedInput.membershipId),
          eq(orgMemberships.orgId, ctx.orgId),
        ),
      );
    revalidatePath("/app/team");
    return { ok: true };
  });
