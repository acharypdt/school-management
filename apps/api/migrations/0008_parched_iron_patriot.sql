CREATE TABLE "student_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_subdomain" text NOT NULL,
	"student_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"exam_name" text NOT NULL,
	"term" text DEFAULT '' NOT NULL,
	"marks_obtained" integer NOT NULL,
	"max_marks" integer NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_results_marks_check" CHECK ("student_results"."marks_obtained" >= 0 and "student_results"."max_marks" > 0 and "student_results"."marks_obtained" <= "student_results"."max_marks")
);
--> statement-breakpoint
ALTER TABLE "student_results" ADD CONSTRAINT "student_results_school_subdomain_schools_subdomain_fk" FOREIGN KEY ("school_subdomain") REFERENCES "public"."schools"("subdomain") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "student_results" ADD CONSTRAINT "student_results_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "student_results_school_student_idx" ON "student_results" USING btree ("school_subdomain","student_id");--> statement-breakpoint
CREATE INDEX "student_results_school_exam_idx" ON "student_results" USING btree ("school_subdomain","exam_name");