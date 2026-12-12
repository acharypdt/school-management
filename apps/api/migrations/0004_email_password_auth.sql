CREATE TABLE "password_resets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_subdomain" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "schools" ALTER COLUMN "admin_pin_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "admin_password_hash" text;--> statement-breakpoint
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_school_subdomain_schools_subdomain_fk" FOREIGN KEY ("school_subdomain") REFERENCES "public"."schools"("subdomain") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "password_resets_token_hash_key" ON "password_resets" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "password_resets_school_created_idx" ON "password_resets" USING btree ("school_subdomain","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "schools_admin_email_key" ON "schools" USING btree ("admin_email");