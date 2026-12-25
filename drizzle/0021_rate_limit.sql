CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);--> statement-breakpoint
CREATE INDEX "rate_limit_last_request_idx" ON "rate_limit" USING btree ("last_request");--> statement-breakpoint

-- `rate_limit` es del lado de auth/borde, como `invitation` (0010) y
-- `api_token` (0017): la consultan Better Auth y los rate limiters de API
-- FUERA de withUser() con el rol `app_user`. RLS habilitada, nada para anon
-- ni authenticated, y acceso explícito para `app_user`.
ALTER TABLE "rate_limit" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON "rate_limit" FROM anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "rate_limit" TO app_user;--> statement-breakpoint
CREATE POLICY "rate_limit_app_user" ON "rate_limit" FOR ALL TO app_user
  USING (true) WITH CHECK (true);
