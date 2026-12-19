CREATE SCHEMA IF NOT EXISTS "conferencia";--> statement-breakpoint
CREATE TABLE "conferencia"."audit_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"actor" text NOT NULL,
	"actor_user_id" uuid,
	"action" text NOT NULL,
	"subject" text,
	"before" jsonb,
	"after" jsonb,
	"rule_version" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conferencia"."closings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"module" text NOT NULL,
	"period" text NOT NULL,
	"version" integer NOT NULL,
	"status" text NOT NULL,
	"cutoff" date NOT NULL,
	"rule_version" text NOT NULL,
	"input_hash" text NOT NULL,
	"totals" jsonb NOT NULL,
	"coverage" jsonb NOT NULL,
	"missing" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"changes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "closings_period_format" CHECK ("conferencia"."closings"."period" ~ '^[0-9]{4}-[0-9]{2}$')
);
--> statement-breakpoint
CREATE TABLE "conferencia"."issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"module" text NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"severity" text NOT NULL,
	"title" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"subject" text,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"evidence_hash" text NOT NULL,
	"proposal" jsonb,
	"status" text DEFAULT 'open' NOT NULL,
	"deferred_until" date,
	"resolution" text,
	"resolved_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "conferencia"."links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"module" text NOT NULL,
	"kind" text NOT NULL,
	"left_ref" text NOT NULL,
	"right_ref" text NOT NULL,
	"origin" text NOT NULL,
	"rule_version" text NOT NULL,
	"note" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"undone_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "conferencia"."runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"routine" text NOT NULL,
	"trigger" text NOT NULL,
	"input_hash" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"result" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "conferencia"."sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"module" text NOT NULL,
	"subject" text NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"fingerprint" text NOT NULL,
	"ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "sources_period_order" CHECK ("conferencia"."sources"."period_start" <= "conferencia"."sources"."period_end")
);
--> statement-breakpoint
ALTER TABLE "conferencia"."audit_events" ADD CONSTRAINT "audit_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conferencia"."closings" ADD CONSTRAINT "closings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conferencia"."issues" ADD CONSTRAINT "issues_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conferencia"."links" ADD CONSTRAINT "links_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conferencia"."runs" ADD CONSTRAINT "runs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conferencia"."sources" ADD CONSTRAINT "sources_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_events_workspace_idx" ON "conferencia"."audit_events" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "closings_version_key" ON "conferencia"."closings" USING btree ("workspace_id","module","period","version");--> statement-breakpoint
CREATE UNIQUE INDEX "issues_key" ON "conferencia"."issues" USING btree ("workspace_id","key");--> statement-breakpoint
CREATE INDEX "issues_status_idx" ON "conferencia"."issues" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "links_active_key" ON "conferencia"."links" USING btree ("workspace_id","kind","left_ref","right_ref") WHERE "conferencia"."links"."active";--> statement-breakpoint
CREATE INDEX "links_left_idx" ON "conferencia"."links" USING btree ("workspace_id","left_ref");--> statement-breakpoint
CREATE INDEX "links_right_idx" ON "conferencia"."links" USING btree ("workspace_id","right_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "runs_input_key" ON "conferencia"."runs" USING btree ("workspace_id","routine","input_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "sources_fingerprint_key" ON "conferencia"."sources" USING btree ("workspace_id","module","fingerprint");--> statement-breakpoint
CREATE INDEX "sources_subject_idx" ON "conferencia"."sources" USING btree ("workspace_id","module","subject");
--> statement-breakpoint
ALTER TABLE "conferencia"."sources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conferencia"."sources" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "conferencia"."sources" USING (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces())) WITH CHECK (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces()));
--> statement-breakpoint
ALTER TABLE "conferencia"."issues" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conferencia"."issues" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "conferencia"."issues" USING (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces())) WITH CHECK (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces()));
--> statement-breakpoint
ALTER TABLE "conferencia"."links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conferencia"."links" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "conferencia"."links" USING (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces())) WITH CHECK (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces()));
--> statement-breakpoint
ALTER TABLE "conferencia"."closings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conferencia"."closings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "conferencia"."closings" USING (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces())) WITH CHECK (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces()));
--> statement-breakpoint
ALTER TABLE "conferencia"."runs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conferencia"."runs" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant" ON "conferencia"."runs" USING (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces())) WITH CHECK (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces()));
--> statement-breakpoint
-- Log de auditoria: só ler e acrescentar. Sem política de UPDATE nem DELETE, nenhum
-- papel sujeito a RLS altera ou apaga uma linha (as exclusões em cascata da
-- conta passam por fora da RLS, como toda ação de chave estrangeira).
ALTER TABLE "conferencia"."audit_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conferencia"."audit_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_read" ON "conferencia"."audit_events" FOR SELECT USING (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces()));--> statement-breakpoint
CREATE POLICY "tenant_append" ON "conferencia"."audit_events" FOR INSERT WITH CHECK (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces()));