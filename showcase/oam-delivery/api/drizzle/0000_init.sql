CREATE TYPE "public"."courier_search" AS ENUM('idle', 'searching', 'found', 'none');--> statement-breakpoint
CREATE TYPE "public"."offer_status" AS ENUM('sent', 'accepted', 'declined', 'expired');--> statement-breakpoint
CREATE TYPE "public"."order_kind" AS ENUM('shop', 'parcel', 'goods');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('placed', 'preparing', 'ready', 'on_the_way', 'delivered', 'refused', 'cancelled', 'returned');--> statement-breakpoint
CREATE TYPE "public"."payer" AS ENUM('sender', 'recipient');--> statement-breakpoint
CREATE TYPE "public"."review" AS ENUM('pending', 'approved', 'refused');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('client', 'courier', 'merchant', 'admin');--> statement-breakpoint
CREATE TYPE "public"."shop_kind" AS ENUM('restaurant', 'bakery', 'grocery', 'market', 'hardware');--> statement-breakpoint
CREATE TYPE "public"."size_class" AS ENUM('small', 'medium', 'large', 'bulky', 'freight');--> statement-breakpoint
CREATE TYPE "public"."vehicle_kind" AS ENUM('moto', 'tricycle', 'car', 'truck');--> statement-breakpoint
CREATE TABLE "addresses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"label" text NOT NULL,
	"place" jsonb NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"target" text,
	"details" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "couriers" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"vehicle" "vehicle_kind" NOT NULL,
	"model" text NOT NULL,
	"plate" text NOT NULL,
	"licence" text NOT NULL,
	"review" "review" DEFAULT 'pending' NOT NULL,
	"review_note" text,
	"online" boolean DEFAULT false NOT NULL,
	"position" "geography",
	"heading" real,
	"speed" real,
	"position_at" timestamp with time zone,
	"simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "couriers_plate" UNIQUE("plate")
);
--> statement-breakpoint
CREATE TABLE "images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shop_id" uuid NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "offers" (
	"order_id" uuid NOT NULL,
	"courier_id" uuid NOT NULL,
	"status" "offer_status" DEFAULT 'sent' NOT NULL,
	"approach_meters" integer,
	"approach_seconds" integer,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "offers_order_id_courier_id_pk" PRIMARY KEY("order_id","courier_id")
);
--> statement-breakpoint
CREATE TABLE "order_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "order_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"order_id" uuid NOT NULL,
	"type" text NOT NULL,
	"actor_id" uuid,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"quote_id" uuid,
	"kind" "order_kind" NOT NULL,
	"status" "order_status" NOT NULL,
	"search" "courier_search" DEFAULT 'idle' NOT NULL,
	"search_at" timestamp with time zone,
	"client_id" uuid NOT NULL,
	"shop_id" uuid,
	"courier_id" uuid,
	"recipient_name" text,
	"recipient_phone" text,
	"pickup" jsonb NOT NULL,
	"pickup_point" "geography" NOT NULL,
	"pickup_note" text,
	"dropoff" jsonb NOT NULL,
	"dropoff_point" "geography" NOT NULL,
	"dropoff_note" text,
	"contents" text,
	"size" "size_class" NOT NULL,
	"weight_grams" integer NOT NULL,
	"vehicle" "vehicle_kind" NOT NULL,
	"items" jsonb NOT NULL,
	"items_total" integer NOT NULL,
	"fee" integer NOT NULL,
	"payer" "payer" DEFAULT 'recipient' NOT NULL,
	"distance_meters" integer NOT NULL,
	"duration_seconds" integer NOT NULL,
	"route" "geography" NOT NULL,
	"car_route" boolean NOT NULL,
	"handover_code" text NOT NULL,
	"code_attempts" smallint DEFAULT 0 NOT NULL,
	"code_locked_until" timestamp with time zone,
	"prep_minutes" integer,
	"accepted_at" timestamp with time zone,
	"ready_at" timestamp with time zone,
	"courier_at" timestamp with time zone,
	"at_pickup_at" timestamp with time zone,
	"picked_up_at" timestamp with time zone,
	"at_door_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"reason" text,
	"cash_settled_at" timestamp with time zone,
	"demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_quote" UNIQUE("quote_id"),
	CONSTRAINT "orders_money" CHECK ("orders"."items_total" >= 0 and "orders"."fee" >= 0),
	CONSTRAINT "orders_shop_kind" CHECK (("orders"."kind" = 'shop') = ("orders"."shop_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "positions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "positions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"courier_id" uuid NOT NULL,
	"position" "geography" NOT NULL,
	"heading" real,
	"speed" real,
	"accuracy" real,
	"device_at" bigint NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shop_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"price" integer NOT NULL,
	"section" text NOT NULL,
	"weight_grams" integer NOT NULL,
	"motif" text NOT NULL,
	"image_id" uuid,
	"available" boolean DEFAULT true NOT NULL,
	"removed_at" timestamp with time zone,
	"rank" serial NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_price" CHECK ("products"."price" between 0 and 10000000),
	CONSTRAINT "products_weight" CHECK ("products"."weight_grams" between 0 and 1500000)
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"kind" "order_kind" NOT NULL,
	"shop_id" uuid,
	"pickup" jsonb NOT NULL,
	"pickup_note" text,
	"dropoff" jsonb NOT NULL,
	"dropoff_note" text,
	"items" jsonb NOT NULL,
	"items_total" integer NOT NULL,
	"size" "size_class" NOT NULL,
	"weight_grams" integer NOT NULL,
	"vehicle" "vehicle_kind" NOT NULL,
	"distance_meters" integer NOT NULL,
	"duration_seconds" integer NOT NULL,
	"route" "geography" NOT NULL,
	"car_route" boolean NOT NULL,
	"fee" integer NOT NULL,
	"fee_lines" jsonb NOT NULL,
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
	CONSTRAINT "refresh_tokens_hash" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "shops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" "shop_kind" NOT NULL,
	"motif" text NOT NULL,
	"description" text,
	"phone" text NOT NULL,
	"position" "geography" NOT NULL,
	"place" jsonb NOT NULL,
	"hours" jsonb NOT NULL,
	"prep_minutes" integer DEFAULT 20 NOT NULL,
	"zone_minutes" integer DEFAULT 20 NOT NULL,
	"zone" "geography",
	"paused" boolean DEFAULT false NOT NULL,
	"review" "review" DEFAULT 'pending' NOT NULL,
	"review_note" text,
	"demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shops_owner" UNIQUE("owner_id"),
	CONSTRAINT "shops_prep" CHECK ("shops"."prep_minutes" between 0 and 180),
	CONSTRAINT "shops_zone_minutes" CHECK ("shops"."zone_minutes" between 5 and 40)
);
--> statement-breakpoint
CREATE TABLE "tariffs" (
	"vehicle" "vehicle_kind" PRIMARY KEY NOT NULL,
	"base" integer NOT NULL,
	"included_meters" integer NOT NULL,
	"per_km" integer NOT NULL,
	"max_orders" smallint NOT NULL,
	"max_weight_grams" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tours" (
	"courier_id" uuid PRIMARY KEY NOT NULL,
	"stops" jsonb NOT NULL,
	"route" "geography",
	"distance_meters" integer,
	"duration_seconds" integer,
	"method" text NOT NULL,
	"car_route" boolean NOT NULL,
	"computed_at" timestamp with time zone NOT NULL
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
	CONSTRAINT "users_phone" UNIQUE("phone")
);
--> statement-breakpoint
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "couriers" ADD CONSTRAINT "couriers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "images" ADD CONSTRAINT "images_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_courier_id_couriers_user_id_fk" FOREIGN KEY ("courier_id") REFERENCES "public"."couriers"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_courier_id_couriers_user_id_fk" FOREIGN KEY ("courier_id") REFERENCES "public"."couriers"("user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "positions" ADD CONSTRAINT "positions_courier_id_couriers_user_id_fk" FOREIGN KEY ("courier_id") REFERENCES "public"."couriers"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_image_id_images_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."images"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tours" ADD CONSTRAINT "tours_courier_id_couriers_user_id_fk" FOREIGN KEY ("courier_id") REFERENCES "public"."couriers"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "addresses_user" ON "addresses" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "audit_log_at" ON "audit_log" USING btree ("at");--> statement-breakpoint
CREATE INDEX "couriers_position" ON "couriers" USING gist ("position");--> statement-breakpoint
CREATE INDEX "offers_courier" ON "offers" USING btree ("courier_id");--> statement-breakpoint
CREATE INDEX "order_events_order" ON "order_events" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "orders_client" ON "orders" USING btree ("client_id","created_at");--> statement-breakpoint
CREATE INDEX "orders_shop" ON "orders" USING btree ("shop_id","created_at");--> statement-breakpoint
CREATE INDEX "orders_courier" ON "orders" USING btree ("courier_id","created_at");--> statement-breakpoint
CREATE INDEX "orders_created" ON "orders" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "orders_searching" ON "orders" USING btree ("search_at") WHERE "orders"."search" = 'searching';--> statement-breakpoint
CREATE UNIQUE INDEX "orders_live_code" ON "orders" USING btree ("code") WHERE "orders"."ended_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "positions_once" ON "positions" USING btree ("courier_id","device_at");--> statement-breakpoint
CREATE INDEX "positions_track" ON "positions" USING btree ("courier_id","at");--> statement-breakpoint
CREATE INDEX "products_shop" ON "products" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "quotes_client" ON "quotes" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_family" ON "refresh_tokens" USING btree ("family");--> statement-breakpoint
CREATE INDEX "refresh_tokens_user" ON "refresh_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "shops_position" ON "shops" USING gist ("position");--> statement-breakpoint
CREATE INDEX "shops_zone" ON "shops" USING gist ("zone");