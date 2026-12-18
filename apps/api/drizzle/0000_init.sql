CREATE TYPE "public"."category" AS ENUM('concert', 'party', 'owambe', 'festival', 'food', 'comedy', 'gospel');--> statement-breakpoint
CREATE TYPE "public"."event_source" AS ENUM('manual', 'submission', 'csv', 'api');--> statement-breakpoint
CREATE TYPE "public"."event_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"category" "category" NOT NULL,
	"city" text NOT NULL,
	"area" text NOT NULL,
	"venue" text NOT NULL,
	"address" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"price_min" integer DEFAULT 0 NOT NULL,
	"price_max" integer,
	"ticket_url" text NOT NULL,
	"ticket_platform" text,
	"flyer_url" text,
	"featured" boolean DEFAULT false NOT NULL,
	"status" "event_status" DEFAULT 'pending' NOT NULL,
	"source" "event_source" DEFAULT 'manual' NOT NULL,
	"dedupe_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "events_dedupe_key_idx" ON "events" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "events_status_starts_idx" ON "events" USING btree ("status","starts_at");--> statement-breakpoint
CREATE INDEX "events_city_idx" ON "events" USING btree ("city");--> statement-breakpoint
CREATE INDEX "events_category_idx" ON "events" USING btree ("category");