create extension if not exists postgis;
--> statement-breakpoint
create extension if not exists unaccent;
--> statement-breakpoint
CREATE TYPE "public"."contribution_kind" AS ENUM('new_place', 'edit', 'report');--> statement-breakpoint
CREATE TYPE "public"."contribution_status" AS ENUM('pending', 'accepted', 'rejected', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."place_status" AS ENUM('published', 'hidden');--> statement-breakpoint
CREATE TYPE "public"."report_reason" AS ENUM('closed', 'wrong_position', 'duplicate', 'not_a_place', 'other');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('member', 'moderator', 'admin');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" text,
	"actor_name" text NOT NULL,
	"action" text NOT NULL,
	"subject" text NOT NULL,
	"subject_id" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contribution" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "contribution_kind" NOT NULL,
	"status" "contribution_status" DEFAULT 'pending' NOT NULL,
	"author_id" text NOT NULL,
	"place_id" text,
	"place_name" text NOT NULL,
	"category" text NOT NULL,
	"location" geometry(Point, 4326) NOT NULL,
	"locality_name" text,
	"before" jsonb,
	"after" jsonb,
	"reason" "report_reason",
	"message" text,
	"reviewer_id" text,
	"review_note" text,
	"reviewed_at" timestamp with time zone,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contribution_shape" CHECK (("contribution"."kind" = 'new_place' and "contribution"."after" is not null)
        or ("contribution"."kind" = 'edit' and "contribution"."after" is not null and "contribution"."before" is not null and "contribution"."place_id" is not null)
        or ("contribution"."kind" = 'report' and "contribution"."reason" is not null and "contribution"."place_id" is not null)),
	CONSTRAINT "contribution_rejection_has_note" CHECK ("contribution"."status" <> 'rejected' or length(trim(coalesce("contribution"."review_note", ''))) > 0)
);
--> statement-breakpoint
CREATE TABLE "guide_index" (
	"locality_id" text NOT NULL,
	"category" text NOT NULL,
	"locality_name" text NOT NULL,
	"count" integer NOT NULL,
	"center" geometry(Point, 4326) NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "guide_index_locality_id_category_pk" PRIMARY KEY("locality_id","category")
);
--> statement-breakpoint
CREATE TABLE "place" (
	"id" text PRIMARY KEY NOT NULL,
	"oam_id" text,
	"status" "place_status" DEFAULT 'published' NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"location" geometry(Point, 4326) NOT NULL,
	"landmark" text,
	"street" text,
	"phone" text,
	"website" text,
	"opening_hours" text,
	"locality_id" text,
	"locality_name" text,
	"area_name" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "place_oam_id_unique" UNIQUE("oam_id")
);
--> statement-breakpoint
CREATE TABLE "quota" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "quota_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" "user_role" DEFAULT 'member' NOT NULL,
	"suspended_at" timestamp with time zone,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contribution" ADD CONSTRAINT "contribution_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contribution" ADD CONSTRAINT "contribution_reviewer_id_user_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "place" ADD CONSTRAINT "place_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "audit_log_created_idx" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "contribution_status_idx" ON "contribution" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "contribution_author_idx" ON "contribution" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "contribution_place_idx" ON "contribution" USING btree ("place_id");--> statement-breakpoint
CREATE INDEX "place_location_idx" ON "place" USING gist (("location"::geography));--> statement-breakpoint
CREATE INDEX "place_category_idx" ON "place" USING btree ("category","status");--> statement-breakpoint
CREATE INDEX "place_locality_idx" ON "place" USING btree ("locality_id");--> statement-breakpoint
CREATE INDEX "session_user_idx" ON "session" USING btree ("user_id");