-- Tokens de API con alcance y vencimiento, y el origen de cada movimiento.
--
-- * `api_token.scope`: "read" (sólo consultar) o "write" (además cargar,
--   corregir y deshacer). Los tokens existentes quedan en "write", que es lo
--   que ya podían hacer.
-- * `api_token.expires_at`: null = no vence.
-- * `movement.api_token_id`: el token con el que lo cargó un agente, o null si
--   se cargó desde la app. `undo_movements` sólo borra lo que cargó el mismo
--   token: antes alcanzaba cualquier movimiento de las últimas 24 h, también
--   los cargados a mano.
--
-- La FK es compuesta con `user_id` (como todas desde la 0006): los triggers de
-- integridad referencial ven filas de todos los usuarios, y con una FK de una
-- columna se podría apuntar al token de otro. Por eso el UNIQUE va primero.
ALTER TABLE "api_token" ADD COLUMN "scope" text DEFAULT 'write' NOT NULL;--> statement-breakpoint
ALTER TABLE "api_token" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "api_token" ADD CONSTRAINT "api_token_scope_valid" CHECK ("scope" IN ('read', 'write'));--> statement-breakpoint
ALTER TABLE "api_token" ADD CONSTRAINT "api_token_user_id_id_unique" UNIQUE("user_id","id");--> statement-breakpoint
ALTER TABLE "movement" ADD COLUMN "api_token_id" text;--> statement-breakpoint
ALTER TABLE "movement" ADD CONSTRAINT "movement_user_id_api_token_id_api_token_user_id_id_fk" FOREIGN KEY ("user_id","api_token_id") REFERENCES "public"."api_token"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "movement_api_token_idx" ON "movement" USING btree ("api_token_id");
