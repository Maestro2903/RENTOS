import { and, desc, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { announcements, properties } from "@/server/db/schema";

export type AnnouncementRow = {
  id: string;
  title: string;
  body: string;
  propertyName: string;
  createdAt: string;
};

export async function listAnnouncements(
  orgId: string,
  opts: { propertyId?: string; limit?: number } = {},
): Promise<AnnouncementRow[]> {
  const rows = await db
    .select({
      id: announcements.id,
      title: announcements.title,
      body: announcements.body,
      propertyName: properties.name,
      createdAt: announcements.createdAt,
    })
    .from(announcements)
    .innerJoin(properties, eq(properties.id, announcements.propertyId))
    .where(
      and(
        eq(announcements.orgId, orgId),
        opts.propertyId
          ? eq(announcements.propertyId, opts.propertyId)
          : undefined,
      ),
    )
    .orderBy(desc(announcements.createdAt))
    .limit(opts.limit ?? 50);

  return rows.map((r) => ({
    ...r,
    createdAt:
      r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
  }));
}
