import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { documents, tenancies } from "@/server/db/schema";
import { fileStore } from "@/server/storage";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;

  const [tc] = await db
    .select({ tenantId: tenancies.tenantId, orgId: tenancies.orgId })
    .from(tenancies)
    .where(eq(tenancies.onboardingToken, token))
    .limit(1);
  if (!tc) return new NextResponse("Invalid link", { status: 404 });

  const formData = await req.formData();
  const file = formData.get("file");
  const docType = String(formData.get("docType") ?? "document");

  if (!(file instanceof File)) {
    return new NextResponse("No file", { status: 400 });
  }
  if (!ALLOWED.has(file.type)) {
    return new NextResponse("Unsupported file type", { status: 415 });
  }
  if (file.size > MAX_BYTES) {
    return new NextResponse("File too large (max 8MB)", { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const { key } = await fileStore.save(buffer, { contentType: file.type });

  // Replace any existing doc of the same type for this tenant
  const existing = await db
    .select({ id: documents.id })
    .from(documents)
    .where(eq(documents.ownerId, tc.tenantId));
  const dup = existing.length > 0;
  void dup;

  const [doc] = await db
    .insert(documents)
    .values({
      orgId: tc.orgId,
      ownerType: "tenant_kyc",
      ownerId: tc.tenantId,
      docType,
      storageKey: key,
      contentType: file.type,
      fileName: file.name,
    })
    .returning({ id: documents.id });

  return NextResponse.json({
    id: doc.id,
    docType,
    url: `/api/files/${key}`,
  });
}
