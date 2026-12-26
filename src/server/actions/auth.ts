"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { orgMemberships, orgs, users } from "@/server/db/schema";
import { hashPassword } from "@/server/auth/password";
import { ActionError, actionClient } from "./safe-action";

const signupSchema = z.object({
  name: z.string().min(2, "Enter your name"),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  orgName: z.string().min(2, "Enter your business / property name"),
});

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 40);
  return `${base || "org"}-${Math.random().toString(36).slice(2, 7)}`;
}

export const signupAction = actionClient
  .inputSchema(signupSchema)
  .action(async ({ parsedInput }) => {
    const email = parsedInput.email.toLowerCase();

    const existing = await db.query.users.findFirst({
      where: eq(users.email, email),
    });
    if (existing) throw new ActionError("An account with this email already exists");

    const passwordHash = await hashPassword(parsedInput.password);

    await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ name: parsedInput.name, email, passwordHash })
        .returning({ id: users.id });

      const [org] = await tx
        .insert(orgs)
        .values({ name: parsedInput.orgName, slug: slugify(parsedInput.orgName) })
        .returning({ id: orgs.id });

      await tx.insert(orgMemberships).values({
        orgId: org.id,
        userId: user.id,
        role: "owner",
      });
    });

    return { ok: true };
  });
