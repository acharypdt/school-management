CREATE TABLE "lessons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_subdomain" text NOT NULL,
	"class_name" text NOT NULL,
	"subject" text NOT NULL,
	"teacher_id" uuid,
	"day" text NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"period" integer,
	"room" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lessons_day_check" CHECK ("lessons"."day" in ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY')),
	CONSTRAINT "lessons_time_check" CHECK ("lessons"."end_time" > "lessons"."start_time")
);
--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_school_subdomain_schools_subdomain_fk" FOREIGN KEY ("school_subdomain") REFERENCES "public"."schools"("subdomain") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_teacher_id_staff_members_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."staff_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lessons_school_class_day_idx" ON "lessons" USING btree ("school_subdomain","class_name","day");--> statement-breakpoint
CREATE INDEX "lessons_school_day_idx" ON "lessons" USING btree ("school_subdomain","day");