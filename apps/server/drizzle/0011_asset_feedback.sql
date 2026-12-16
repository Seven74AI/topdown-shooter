CREATE TABLE "asset_feedback" (
	"account_id" uuid NOT NULL,
	"asset_id" text NOT NULL,
	"verdict" text NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asset_feedback_pk" PRIMARY KEY("account_id","asset_id"),
	CONSTRAINT "asset_feedback_verdict_check" CHECK ("asset_feedback"."verdict" in ('keep', 'rework'))
);
--> statement-breakpoint
ALTER TABLE "asset_feedback" ADD CONSTRAINT "asset_feedback_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asset_feedback_updated_idx" ON "asset_feedback" USING btree ("updated_at");