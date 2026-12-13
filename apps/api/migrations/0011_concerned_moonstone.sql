CREATE TABLE "staff_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_subdomain" text NOT NULL,
	"staff_code" text NOT NULL,
	"full_name" text NOT NULL,
	"designation" text NOT NULL,
	"staff_type" text DEFAULT 'TEACHING' NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"qualification" text,
	"subjects_taught" jsonb NOT NULL,
	"classes_assigned" jsonb NOT NULL,
	"date_of_birth" date,
	"joined_at" date,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_type_check" CHECK ("staff_members"."staff_type" in ('TEACHING', 'NON_TEACHING')),
	CONSTRAINT "staff_status_check" CHECK ("staff_members"."status" in ('ACTIVE', 'INACTIVE'))
);
--> statement-breakpoint
ALTER TABLE "staff_members" ADD CONSTRAINT "staff_members_school_subdomain_schools_subdomain_fk" FOREIGN KEY ("school_subdomain") REFERENCES "public"."schools"("subdomain") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "staff_school_code_key" ON "staff_members" USING btree ("school_subdomain","staff_code");--> statement-breakpoint
CREATE INDEX "staff_school_created_idx" ON "staff_members" USING btree ("school_subdomain","created_at");--> statement-breakpoint
CREATE INDEX "staff_school_type_idx" ON "staff_members" USING btree ("school_subdomain","staff_type");