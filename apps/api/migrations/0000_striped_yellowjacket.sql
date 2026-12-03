CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference_number" text NOT NULL,
	"school_subdomain" text NOT NULL,
	"student_name" text NOT NULL,
	"parent_name" text DEFAULT '' NOT NULL,
	"phone" text NOT NULL,
	"class_name" text NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'NEW' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"whatsapp_notified" boolean DEFAULT false NOT NULL,
	"whatsapp_message_text" text DEFAULT '' NOT NULL,
	"whatsapp_url" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leads_status_check" CHECK ("leads"."status" in ('NEW', 'CONTACTED', 'VISITED', 'ADMITTED', 'LOST'))
);
--> statement-breakpoint
CREATE TABLE "schools" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subdomain" text NOT NULL,
	"display_name_hi" text NOT NULL,
	"display_name_en" text NOT NULL,
	"city_hi" text NOT NULL,
	"city_en" text NOT NULL,
	"whatsapp_number" text NOT NULL,
	"admin_pin_hash" text NOT NULL,
	"admin_email" text NOT NULL,
	"classes" jsonb NOT NULL,
	"visible_fields" jsonb NOT NULL,
	"features" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "schools_subdomain_key" ON "schools" USING btree ("subdomain");
--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_school_subdomain_schools_subdomain_fk" FOREIGN KEY ("school_subdomain") REFERENCES "public"."schools"("subdomain") ON DELETE cascade ON UPDATE cascade;
--> statement-breakpoint
CREATE UNIQUE INDEX "leads_reference_number_key" ON "leads" USING btree ("reference_number");--> statement-breakpoint
CREATE INDEX "leads_school_created_idx" ON "leads" USING btree ("school_subdomain","created_at");--> statement-breakpoint
CREATE INDEX "leads_school_status_idx" ON "leads" USING btree ("school_subdomain","status");--> statement-breakpoint
