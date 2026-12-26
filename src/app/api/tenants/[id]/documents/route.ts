import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getSessionContext } from "@/server/context";
import { db } from "@/server/db";
import { documents } from "@/server/db/schema";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await getSessionContext();

  const rows = await db
    .select({
      id: documents.id,
      docType: documents.docType,
      storageKey: documents.storageKey,
    })
    .from(documents)
    .where(
      and(
        eq(documents.orgId, ctx.orgId),
        eq(documents.ownerType, "tenant_kyc"),
        eq(documents.ownerId, id),
      ),
    );

  return NextResponse.json({
    documents: rows.map((r) => ({
      id: r.id,
      docType: r.docType,
      url: `/api/files/${r.storageKey}`,
    })),
  });
}
