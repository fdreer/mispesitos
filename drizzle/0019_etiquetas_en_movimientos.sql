CREATE TABLE "movement_tag" (
	"user_id" text NOT NULL,
	"movement_id" text NOT NULL,
	"tag_id" text NOT NULL,
	CONSTRAINT "movement_tag_movement_id_tag_id_pk" PRIMARY KEY("movement_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "tag" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "tag_user_id_id_unique" UNIQUE("user_id","id"),
	CONSTRAINT "tag_name_normalized" CHECK ("name" = lower(btrim("name")) AND char_length("name") BETWEEN 1 AND 32)
);
--> statement-breakpoint
ALTER TABLE "movement_tag" ADD CONSTRAINT "movement_tag_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movement_tag" ADD CONSTRAINT "movement_tag_user_id_movement_id_movement_user_id_id_fk" FOREIGN KEY ("user_id","movement_id") REFERENCES "public"."movement"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movement_tag" ADD CONSTRAINT "movement_tag_user_id_tag_id_tag_user_id_id_fk" FOREIGN KEY ("user_id","tag_id") REFERENCES "public"."tag"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tag" ADD CONSTRAINT "tag_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "movement_tag_user_tag_idx" ON "movement_tag" USING btree ("user_id","tag_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tag_user_name_unique" ON "tag" USING btree ("user_id","name");--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- RLS (mismo patrón que 0006 y 0012)
-- ---------------------------------------------------------------------------

ALTER TABLE "tag" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "movement_tag" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tag" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "movement_tag" FORCE ROW LEVEL SECURITY;--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "tag", "movement_tag" TO authenticated;--> statement-breakpoint

CREATE POLICY "tag_own" ON "tag" FOR ALL TO authenticated
  USING (user_id = public.app_user_id()) WITH CHECK (user_id = public.app_user_id());--> statement-breakpoint

CREATE POLICY "movement_tag_own" ON "movement_tag" FOR ALL TO authenticated
  USING (user_id = public.app_user_id()) WITH CHECK (user_id = public.app_user_id());--> statement-breakpoint

REVOKE ALL ON TABLE "tag" FROM anon;--> statement-breakpoint
REVOKE ALL ON TABLE "movement_tag" FROM anon;
