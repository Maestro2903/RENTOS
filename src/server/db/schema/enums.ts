import { pgEnum } from "drizzle-orm/pg-core";

export const memberRole = pgEnum("member_role", [
  "owner",
  "admin",
  "manager",
  "staff",
  "broker",
]);

export const permModule = pgEnum("perm_module", [
  "rooms_inventory",
  "tenants",
  "dues",
  "collections",
  "expenses",
  "reports",
  "complaints",
  "leads",
  "utilities",
  "announcements",
  "team",
  "settings",
]);

export const tenancyStatus = pgEnum("tenancy_status", [
  "booking",
  "active",
  "moved_out",
  "booking_cancelled",
]);

export const rentCycleType = pgEnum("rent_cycle_type", [
  "month_start",
  "month_end",
  "doj_anniversary",
  "custom_date",
]);

export const chargeType = pgEnum("charge_type", [
  "rent",
  "security_deposit",
  "joining_fee",
  "late_fine",
  "booking_token",
  "utility_electricity",
  "utility_water",
  "maintenance",
  "eviction_charge",
  "other",
]);

export const txnType = pgEnum("txn_type", [
  "payment",
  "refund",
  "discount",
  "waiver",
  "deposit_adjustment",
  "reversal",
]);

export const paymentMode = pgEnum("payment_mode", [
  "razorpay",
  "cash",
  "upi_manual",
  "bank_transfer",
  "cheque",
  "other",
]);

export const ticketStatus = pgEnum("ticket_status", [
  "open",
  "in_progress",
  "resolved",
  "rejected",
]);

export const ticketPriority = pgEnum("ticket_priority", ["normal", "urgent"]);

export const kycStatus = pgEnum("kyc_status", [
  "not_started",
  "pending",
  "verified",
  "rejected",
]);

export const agreementStatus = pgEnum("agreement_status", [
  "not_started",
  "sent",
  "signed",
]);

export const policeVerificationStatus = pgEnum("police_verification_status", [
  "not_started",
  "submitted",
  "verified",
]);
