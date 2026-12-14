CREATE TABLE "fee_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_subdomain" text NOT NULL,
	"student_id" uuid NOT NULL,
	"structure_id" uuid,
	"amount_paise" integer NOT NULL,
	"kind" text DEFAULT 'PAYMENT' NOT NULL,
	"mode" text DEFAULT 'CASH' NOT NULL,
	"paid_at" date NOT NULL,
	"receipt_no" text NOT NULL,
	"recorded_by" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_payments_amount_check" CHECK ("fee_payments"."amount_paise" <> 0),
	CONSTRAINT "fee_payments_kind_check" CHECK ("fee_payments"."kind" in ('PAYMENT', 'REFUND', 'ADJUSTMENT')),
	CONSTRAINT "fee_payments_mode_check" CHECK ("fee_payments"."mode" in ('CASH', 'UPI', 'CHEQUE', 'ONLINE'))
);
--> statement-breakpoint
CREATE TABLE "fee_structures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_subdomain" text NOT NULL,
	"title" text NOT NULL,
	"class_name" text NOT NULL,
	"amount_paise" integer NOT NULL,
	"frequency" text DEFAULT 'MONTHLY' NOT NULL,
	"academic_year" text NOT NULL,
	"due_date" date,
	"active" boolean DEFAULT true NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_structures_amount_check" CHECK ("fee_structures"."amount_paise" > 0),
	CONSTRAINT "fee_structures_year_check" CHECK ("fee_structures"."academic_year" ~ '^[0-9]{4}-[0-9]{2}$'),
	CONSTRAINT "fee_structures_frequency_check" CHECK ("fee_structures"."frequency" in ('MONTHLY', 'QUARTERLY', 'ANNUAL', 'ONE_TIME'))
);
--> statement-breakpoint
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_school_subdomain_schools_subdomain_fk" FOREIGN KEY ("school_subdomain") REFERENCES "public"."schools"("subdomain") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_structure_id_fee_structures_id_fk" FOREIGN KEY ("structure_id") REFERENCES "public"."fee_structures"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_school_subdomain_schools_subdomain_fk" FOREIGN KEY ("school_subdomain") REFERENCES "public"."schools"("subdomain") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "fee_payments_school_receipt_key" ON "fee_payments" USING btree ("school_subdomain","receipt_no");--> statement-breakpoint
CREATE INDEX "fee_payments_school_student_idx" ON "fee_payments" USING btree ("school_subdomain","student_id","paid_at");--> statement-breakpoint
CREATE INDEX "fee_payments_school_paid_idx" ON "fee_payments" USING btree ("school_subdomain","paid_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fee_structures_school_class_title_year_key" ON "fee_structures" USING btree ("school_subdomain","class_name","title","academic_year");--> statement-breakpoint
CREATE INDEX "fee_structures_school_year_class_idx" ON "fee_structures" USING btree ("school_subdomain","academic_year","class_name");