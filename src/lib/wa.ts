/**
 * wa.me deep-link helper. MVP reminders open the owner's own WhatsApp with
 * a prefilled message (no Business API / approval needed). The template
 * shape ports directly to Meta template submissions in a later phase.
 */
export function waLink(phone: string, text: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function rentReminderText(opts: {
  tenantName: string;
  amount: string;
  propertyName: string;
  payUrl?: string;
}): string {
  const base = `Hi ${opts.tenantName}, this is a friendly reminder that ${opts.amount} is pending for your stay at ${opts.propertyName}.`;
  return opts.payUrl ? `${base} You can pay here: ${opts.payUrl}` : base;
}
