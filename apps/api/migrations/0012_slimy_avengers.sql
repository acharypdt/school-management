CREATE TABLE "exams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_subdomain" text NOT NULL,
	"title" text NOT NULL,
	"exam_type" text DEFAULT 'EXAM' NOT NULL,
	"class_name" text,
	"term" text DEFAULT '' NOT NULL,
	"exam_date" date,
	"max_marks" integer DEFAULT 100 NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exams_type_check" CHECK ("exams"."exam_type" in ('EXAM', 'ASSIGNMENT')),
	CONSTRAINT "exams_max_marks_check" CHECK ("exams"."max_marks" > 0)
);
--> statement-breakpoint
ALTER TABLE "student_results" ADD COLUMN "exam_id" uuid;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_school_subdomain_schools_subdomain_fk" FOREIGN KEY ("school_subdomain") REFERENCES "public"."schools"("subdomain") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "exams_school_created_idx" ON "exams" USING btree ("school_subdomain","created_at");--> statement-breakpoint
CREATE INDEX "exams_school_type_idx" ON "exams" USING btree ("school_subdomain","exam_type");--> statement-breakpoint
ALTER TABLE "student_results" ADD CONSTRAINT "student_results_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE set null ON UPDATE no action;