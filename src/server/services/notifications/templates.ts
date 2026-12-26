/**
 * Typed notification templates. Each renders a title + body from params.
 * The body doubles as the WhatsApp message text for the wa_deeplink
 * channel, and maps 1:1 to a Meta template when the API driver is wired.
 */
export type TemplateKey =
  | "rent_reminder"
  | "payment_receipt"
  | "complaint_update"
  | "announcement"
  | "onboarding_link";

export type Rendered = { title: string; body: string };

type Renderer = (p: Record<string, string>) => Rendered;

export const templates: Record<TemplateKey, Renderer> = {
  rent_reminder: (p) => ({
    title: "Rent reminder",
    body:
      `Hi ${p.tenantName}, ${p.amount} is pending for your stay at ${p.propertyName}.` +
      (p.payUrl ? ` Pay here: ${p.payUrl}` : " Please clear it at your earliest."),
  }),
  payment_receipt: (p) => ({
    title: "Payment received",
    body:
      `Hi ${p.tenantName}, we received your payment of ${p.amount} for ${p.propertyName}. Thank you!` +
      (p.receiptUrl ? ` Receipt: ${p.receiptUrl}` : ""),
  }),
  complaint_update: (p) => ({
    title: "Complaint update",
    body: `Hi ${p.tenantName}, your complaint "${p.complaintTitle}" is now ${p.status}.`,
  }),
  announcement: (p) => ({
    title: p.title,
    body: p.body,
  }),
  onboarding_link: (p) => ({
    title: "Complete your check-in",
    body: `Hi ${p.tenantName}, welcome to ${p.propertyName}! Complete your check-in here: ${p.link}`,
  }),
};

export function render(
  key: TemplateKey,
  params: Record<string, string>,
): Rendered {
  return templates[key](params);
}
