CREATE TYPE "public"."offer_status" AS ENUM('pending', 'accepted', 'declined', 'expired', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."driver_review" AS ENUM('pending', 'approved', 'rejected', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."ride_status" AS ENUM('searching', 'assigned', 'arrived', 'in_progress', 'completed', 'cancelled', 'unserved');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('client', 'driver', 'admin');--> statement-breakpoint
CREATE TYPE "public"."vehicle_kind" AS ENUM('moto', 'car');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"target" text,
	"detail" jsonb,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "drivers" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"review" "driver_review" DEFAULT 'pending' NOT NULL,
	"review_note" text,
	"licence" text NOT NULL,
	"online" boolean DEFAULT false NOT NULL,
	"online_since" timestamp with time zone,
	"simulated" boolean DEFAULT false NOT NULL,
	"position" "geography",
	"heading" real,
	"speed" real,
	"position_at" timestamp with time zone,
	CONSTRAINT "online_needs_approval" CHECK (not "drivers"."online" or "drivers"."review" = 'approved')
);
--> statement-breakpoint
CREATE TABLE "fares" (
	"kind" "vehicle_kind" PRIMARY KEY NOT NULL,
	"base" integer NOT NULL,
	"per_km" integer NOT NULL,
	"per_minute" integer NOT NULL,
	"minimum" integer NOT NULL,
	"night_percent" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ride_id" uuid NOT NULL,
	"driver_id" uuid NOT NULL,
	"status" "offer_status" DEFAULT 'pending' NOT NULL,
	"approach_meters" integer NOT NULL,
	"approach_seconds" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"answered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "positions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"driver_id" uuid NOT NULL,
	"position" "geography" NOT NULL,
	"heading" real,
	"speed" real,
	"accuracy" real,
	"device_at" bigint NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"kind" "vehicle_kind" NOT NULL,
	"pickup" jsonb NOT NULL,
	"dropoff" jsonb NOT NULL,
	"distance_meters" integer NOT NULL,
	"duration_seconds" integer NOT NULL,
	"route" "geography" NOT NULL,
	"rule" jsonb NOT NULL,
	"fare" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"family" uuid NOT NULL,
	"hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"rotated_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refresh_tokens_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "ride_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"ride_id" uuid NOT NULL,
	"status" "ride_status" NOT NULL,
	"actor_id" uuid,
	"note" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"client_id" uuid NOT NULL,
	"driver_id" uuid,
	"quote_id" uuid,
	"kind" "vehicle_kind" NOT NULL,
	"status" "ride_status" DEFAULT 'searching' NOT NULL,
	"pickup" jsonb NOT NULL,
	"pickup_at" "geography" NOT NULL,
	"dropoff" jsonb NOT NULL,
	"dropoff_at" "geography" NOT NULL,
	"pickup_area" text,
	"note" text,
	"distance_meters" integer NOT NULL,
	"duration_seconds" integer NOT NULL,
	"route" "geography" NOT NULL,
	"rule" jsonb NOT NULL,
	"fare" jsonb NOT NULL,
	"price" integer,
	"final_fare" jsonb,
	"pickup_seconds" integer,
	"driven_meters" integer,
	"track" "geography",
	"matched" "geography",
	"stars" smallint,
	"comment" text,
	"cancelled_by" "role",
	"cancel_reason" text,
	"demo" boolean DEFAULT false NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"assigned_at" timestamp with time zone,
	"arrived_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	CONSTRAINT "rides_quote_id_unique" UNIQUE("quote_id"),
	CONSTRAINT "stars_range" CHECK ("rides"."stars" is null or "rides"."stars" between 1 and 5),
	CONSTRAINT "driver_when_engaged" CHECK ("rides"."status" not in ('assigned', 'arrived', 'in_progress', 'completed') or "rides"."driver_id" is not null),
	CONSTRAINT "price_when_completed" CHECK ("rides"."status" <> 'completed' or "rides"."price" is not null)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role" "role" NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"password_hash" text NOT NULL,
	"suspended" boolean DEFAULT false NOT NULL,
	"demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
CREATE TABLE "vehicles" (
	"driver_id" uuid PRIMARY KEY NOT NULL,
	"kind" "vehicle_kind" NOT NULL,
	"model" text NOT NULL,
	"color" text NOT NULL,
	"plate" text NOT NULL,
	CONSTRAINT "vehicles_plate_unique" UNIQUE("plate")
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_ride_id_rides_id_fk" FOREIGN KEY ("ride_id") REFERENCES "public"."rides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_driver_id_drivers_user_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "positions" ADD CONSTRAINT "positions_driver_id_drivers_user_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_events" ADD CONSTRAINT "ride_events_ride_id_rides_id_fk" FOREIGN KEY ("ride_id") REFERENCES "public"."rides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_events" ADD CONSTRAINT "ride_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rides" ADD CONSTRAINT "rides_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rides" ADD CONSTRAINT "rides_driver_id_drivers_user_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_driver_id_drivers_user_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_time" ON "audit_log" USING btree ("at");--> statement-breakpoint
CREATE INDEX "drivers_position" ON "drivers" USING gist ("position");--> statement-breakpoint
CREATE INDEX "drivers_online" ON "drivers" USING btree ("online","position_at");--> statement-breakpoint
CREATE UNIQUE INDEX "one_offer_per_ride" ON "offers" USING btree ("ride_id","driver_id");--> statement-breakpoint
CREATE UNIQUE INDEX "one_pending_offer" ON "offers" USING btree ("driver_id") WHERE status = 'pending';--> statement-breakpoint
CREATE INDEX "offers_expiry" ON "offers" USING btree ("expires_at") WHERE status = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "positions_once" ON "positions" USING btree ("driver_id","device_at");--> statement-breakpoint
CREATE INDEX "positions_time" ON "positions" USING btree ("driver_id","at");--> statement-breakpoint
CREATE INDEX "quotes_expiry" ON "quotes" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "refresh_family" ON "refresh_tokens" USING btree ("family");--> statement-breakpoint
CREATE INDEX "refresh_user" ON "refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "events_ride" ON "ride_events" USING btree ("ride_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "one_ride_per_driver" ON "rides" USING btree ("driver_id") WHERE status in ('assigned', 'arrived', 'in_progress');--> statement-breakpoint
CREATE UNIQUE INDEX "one_ride_per_client" ON "rides" USING btree ("client_id") WHERE status in ('searching', 'assigned', 'arrived', 'in_progress');--> statement-breakpoint
CREATE INDEX "rides_client" ON "rides" USING btree ("client_id","requested_at");--> statement-breakpoint
CREATE INDEX "rides_driver" ON "rides" USING btree ("driver_id","ended_at");--> statement-breakpoint
CREATE INDEX "rides_requested" ON "rides" USING btree ("requested_at");--> statement-breakpoint
CREATE INDEX "rides_status" ON "rides" USING btree ("status");--> statement-breakpoint
CREATE INDEX "users_role" ON "users" USING btree ("role","created_at");