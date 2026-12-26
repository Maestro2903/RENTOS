import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { ledgerTransactions, orgMemberships } from "@/server/db/schema";
import { getTenantSession } from "@/server/tenant-auth";
import { generateReceiptPdf } from "@/server/services/receipts/generate";

/**
 * Receipt PDF. Authorized for the owning org's members OR the tenant the
 * payment belongs to (tenant portal download).
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ txnId: string }> },
) {
  const { txnId } = await params;

  const [txn] = await db
    .select({
      orgId: ledgerTransactions.orgId,
      tenantId: ledgerTransactions.tenantId,
    })
    .from(ledgerTransactions)
    .where(eq(ledgerTransactions.id, txnId));
  if (!txn) return new NextResponse("Not found", { status: 404 });

  const authorized = await isAuthorized(txn.orgId, txn.tenantId);
  if (!authorized) return new NextResponse("Unauthorized", { status: 403 });

  const pdf = await generateReceiptPdf(txn.orgId, txnId);
  if (!pdf) return new NextResponse("Receipt not found", { status: 404 });

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="receipt-${txnId.slice(0, 8)}.pdf"`,
    },
  });
}

async function isAuthorized(orgId: string, tenantId: string): Promise<boolean> {
  const session = await auth();
  if (session?.user?.id) {
    const [m] = await db
      .select({ id: orgMemberships.id })
      .from(orgMemberships)
      .where(
        and(
          eq(orgMemberships.userId, session.user.id),
          eq(orgMemberships.orgId, orgId),
        ),
      );
    if (m) return true;
  }
  const tenantSession = await getTenantSession();
  if (tenantSession && tenantSession.tenantId === tenantId) return true;
  return false;
}
