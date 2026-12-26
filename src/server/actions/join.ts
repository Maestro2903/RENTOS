"use server";

import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/server/db";
import { tenancies, tenants } from "@/server/db/schema";
import { ActionError, actionClient } from "./safe-action";

const submitJoiningSchema = z.object({
  token: z.string().min(10),
  name: z.string().min(2),
  email: z.string().email().optional().or(z.literal("")),
  guardianName: z.string().optional(),
  guardianPhone: z.string().optional(),
  occupation: z.string().optional(),
  permanentAddress: z.string().optional(),
  pin: z.string().regex(/^\d{4,6}$/, "PIN must be 4–6 digits"),
});

/** Public (token-validated) — tenant completes their own onboarding. */
export const submitJoiningAction = actionClient
  .inputSchema(submitJoiningSchema)
  .action(async ({ parsedInput }) => {
    const [tc] = await db
      .select({ tenantId: tenancies.tenantId })
      .from(tenancies)
      .where(eq(tenancies.onboardingToken, parsedInput.token))
      .limit(1);
    if (!tc) throw new ActionError("This joining link is invalid or expired");

    const pinHash = await bcrypt.hash(parsedInput.pin, 10);

    await db
      .update(tenants)
      .set({
        name: parsedInput.name,
        email: parsedInput.email || null,
        guardianName: parsedInput.guardianName || null,
        guardianPhone: parsedInput.guardianPhone || null,
        occupation: parsedInput.occupation || null,
        permanentAddress: parsedInput.permanentAddress || null,
        pinHash,
        // Documents uploaded → move KYC to "pending" for owner review.
        kycStatus: "pending",
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, tc.tenantId));

    return { ok: true };
  });
