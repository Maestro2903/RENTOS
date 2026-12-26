CREATE TABLE "charge_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"txn_id" uuid NOT NULL,
	"charge_id" uuid NOT NULL,
	"amount_paise" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "charge_alloc_amount_positive" CHECK ("charge_allocations"."amount_paise" > 0)
);
--> statement-breakpoint
CREATE TABLE "charges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"tenancy_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"charge_type" charge_type NOT NULL,
	"description" text NOT NULL,
	"amount_paise" bigint NOT NULL,
	"period_start" date,
	"period_end" date,
	"due_date" date NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"source_key" text,
	"created_by_membership_id" uuid,
	"voided_at" timestamp with time zone,
	"void_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "charges_amount_positive" CHECK ("charges"."amount_paise" > 0)
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"owner_type" text NOT NULL,
	"owner_id" uuid NOT NULL,
	"doc_type" text NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"file_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"tenancy_id" uuid NOT NULL,
	"tenant_id" uuid NOT NULL,
	"txn_type" "txn_type" NOT NULL,
	"amount_paise" bigint NOT NULL,
	"payment_mode" "payment_mode",
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"collected_by_membership_id" uuid,
	"razorpay_payment_id" text,
	"razorpay_order_id" text,
	"utr" text,
	"reference_note" text,
	"discount_valid_until" date,
	"voided_at" timestamp with time zone,
	"voided_by_membership_id" uuid,
	"void_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_txn_amount_positive" CHECK ("ledger_transactions"."amount_paise" > 0)
);
--> statement-breakpoint
ALTER TABLE "charge_allocations" ADD CONSTRAINT "charge_allocations_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "charge_allocations" ADD CONSTRAINT "charge_allocations_txn_id_ledger_transactions_id_fk" FOREIGN KEY ("txn_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "charge_allocations" ADD CONSTRAINT "charge_allocations_charge_id_charges_id_fk" FOREIGN KEY ("charge_id") REFERENCES "public"."charges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "charges" ADD CONSTRAINT "charges_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "charges" ADD CONSTRAINT "charges_tenancy_id_tenancies_id_fk" FOREIGN KEY ("tenancy_id") REFERENCES "public"."tenancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "charges" ADD CONSTRAINT "charges_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "charges" ADD CONSTRAINT "charges_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "charges" ADD CONSTRAINT "charges_created_by_membership_id_org_memberships_id_fk" FOREIGN KEY ("created_by_membership_id") REFERENCES "public"."org_memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_tenancy_id_tenancies_id_fk" FOREIGN KEY ("tenancy_id") REFERENCES "public"."tenancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_collected_by_membership_id_org_memberships_id_fk" FOREIGN KEY ("collected_by_membership_id") REFERENCES "public"."org_memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_voided_by_membership_id_org_memberships_id_fk" FOREIGN KEY ("voided_by_membership_id") REFERENCES "public"."org_memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "charge_alloc_txn_charge_uq" ON "charge_allocations" USING btree ("txn_id","charge_id");--> statement-breakpoint
CREATE INDEX "charge_alloc_charge_idx" ON "charge_allocations" USING btree ("charge_id");--> statement-breakpoint
CREATE INDEX "charges_tenancy_idx" ON "charges" USING btree ("tenancy_id");--> statement-breakpoint
CREATE INDEX "charges_org_idx" ON "charges" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "charges_property_idx" ON "charges" USING btree ("property_id");--> statement-breakpoint
CREATE INDEX "charges_due_date_idx" ON "charges" USING btree ("due_date");--> statement-breakpoint
CREATE UNIQUE INDEX "charges_source_key_uq" ON "charges" USING btree ("tenancy_id","charge_type","source_key");--> statement-breakpoint
CREATE INDEX "documents_owner_idx" ON "documents" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "ledger_txn_tenancy_idx" ON "ledger_transactions" USING btree ("tenancy_id");--> statement-breakpoint
CREATE INDEX "ledger_txn_org_idx" ON "ledger_transactions" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "ledger_txn_received_idx" ON "ledger_transactions" USING btree ("received_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_txn_razorpay_payment_uq" ON "ledger_transactions" USING btree ("razorpay_payment_id");