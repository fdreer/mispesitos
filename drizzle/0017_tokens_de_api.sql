CREATE TABLE "api_token" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "api_token_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "api_token" ADD CONSTRAINT "api_token_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "api_token_user_idx" ON "api_token" USING btree ("user_id");--> statement-breakpoint

-- `api_token` es del lado de auth, como `invitation` (0010): la consulta el
-- endpoint MCP para saber de quién es el token, FUERA de withUser(), y la
-- pantalla de Ajustes para listarlos. RLS habilitada, nada para anon ni
-- authenticated, y acceso explícito para `app_user`; el aislamiento por
-- usuario lo hace el código (siempre filtra por `user_id`).
ALTER TABLE "api_token" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON "api_token" FROM anon, authenticated;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "api_token" TO app_user;--> statement-breakpoint
CREATE POLICY "api_token_app_user" ON "api_token" FOR ALL TO app_user
  USING (true) WITH CHECK (true);
