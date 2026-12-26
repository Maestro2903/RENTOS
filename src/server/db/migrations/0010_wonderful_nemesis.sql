CREATE TYPE "public"."perm_module" AS ENUM('rooms_inventory', 'tenants', 'dues', 'collections', 'expenses', 'reports', 'complaints', 'leads', 'utilities', 'announcements', 'team', 'settings');--> statement-breakpoint
CREATE TABLE "member_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"module" "perm_module" NOT NULL,
	"can_view" boolean DEFAULT false NOT NULL,
	"can_add" boolean DEFAULT false NOT NULL,
	"can_edit" boolean DEFAULT false NOT NULL,
	"can_remove" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "org_memberships" ADD COLUMN "designation" text;--> statement-breakpoint
ALTER TABLE "member_permissions" ADD CONSTRAINT "member_permissions_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_permissions" ADD CONSTRAINT "member_permissions_membership_id_org_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."org_memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_permissions_membership_module_uq" ON "member_permissions" USING btree ("membership_id","module");