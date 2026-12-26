// Client-safe lead constants and types (no server/db imports).

export type LeadRow = {
  id: string;
  name: string;
  phone: string;
  source: string | null;
  expectedDoj: string | null;
  note: string | null;
  status: string;
  createdAt: string;
};

export const LEAD_STATUSES = [
  "new",
  "visit_planned",
  "booked",
  "converted",
  "lost",
] as const;

export const LEAD_STATUS_LABEL: Record<string, string> = {
  new: "New",
  visit_planned: "Visit planned",
  booked: "Booked",
  converted: "Converted",
  lost: "Lost",
};
