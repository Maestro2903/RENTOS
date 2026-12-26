import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { ticketAttachments, tickets } from "@/server/db/schema";
import { getTenantSession } from "@/server/tenant-auth";
import { fileStore } from "@/server/storage";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ ticketId: string }> },
) {
  const { ticketId } = await params;
  const session = await getTenantSession();
  if (!session) return new NextResponse("Unauthorized", { status: 401 });

  const [ticket] = await db
    .select({ id: tickets.id, orgId: tickets.orgId })
    .from(tickets)
    .where(
      and(eq(tickets.id, ticketId), eq(tickets.tenantId, session.tenantId)),
    );
  if (!ticket) return new NextResponse("Not found", { status: 404 });

  const formData = await req.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) return new NextResponse("No file", { status: 400 });
  if (!ALLOWED.has(file.type))
    return new NextResponse("Unsupported type", { status: 415 });
  if (file.size > MAX_BYTES)
    return new NextResponse("Too large", { status: 413 });

  const buffer = Buffer.from(await file.arrayBuffer());
  const { key } = await fileStore.save(buffer, { contentType: file.type });

  await db.insert(ticketAttachments).values({
    orgId: ticket.orgId,
    ticketId,
    storageKey: key,
    contentType: file.type,
  });

  return NextResponse.json({ url: `/api/files/${key}` });
}
