CREATE TABLE "students" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_subdomain" text NOT NULL,
	"admission_no" text NOT NULL,
	"lead_id" uuid,
	"reference_number" text,
	"student_name" text NOT NULL,
	"parent_name" text DEFAULT '' NOT NULL,
	"phone" text NOT NULL,
	"class_name" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"date_of_birth" date,
	"gender" text,
	"address" text DEFAULT '' NOT NULL,
	"blood_group" text,
	"notes" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"enrolled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "students_status_check" CHECK ("students"."status" in ('ACTIVE', 'INACTIVE', 'GRADUATED')),
	CONSTRAINT "students_gender_check" CHECK ("students"."gender" is null or "students"."gender" in ('MALE', 'FEMALE'))
);
--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_school_subdomain_schools_subdomain_fk" FOREIGN KEY ("school_subdomain") REFERENCES "public"."schools"("subdomain") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "students_school_admission_key" ON "students" USING btree ("school_subdomain","admission_no");--> statement-breakpoint
CREATE INDEX "students_school_created_idx" ON "students" USING btree ("school_subdomain","created_at");--> statement-breakpoint
CREATE INDEX "students_school_status_idx" ON "students" USING btree ("school_subdomain","status");--> statement-breakpoint
CREATE INDEX "students_lead_idx" ON "students" USING btree ("lead_id");