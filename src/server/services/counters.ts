import { sql } from "drizzle-orm";
import { db, type Db } from "@/server/db";
import { orgCounters } from "@/server/db/schema";

type Tx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Allocate the next value of a per-org counter (receipts, complaint codes). */
export async function nextCounter(
  orgId: string,
  name: string,
  runner: Tx = db,
): Promise<number> {
  const [row] = await runner
    .insert(orgCounters)
    .values({ orgId, name, value: 1 })
    .onConflictDoUpdate({
      target: [orgCounters.orgId, orgCounters.name],
      set: { value: sql`${orgCounters.value} + 1` },
    })
    .returning({ value: orgCounters.value });
  return row.value;
}
