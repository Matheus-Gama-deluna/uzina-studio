import type { McpTransport, OrgRole } from "@uzina/contracts";
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { organizations } from "./auth.js";
import { projects } from "./workspace.js";

export const mcpServers = pgTable(
  "mcp_servers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    transport: text("transport").$type<McpTransport>().notNull(),
    url: text("url"),
    command: text("command"),
    argsJson: jsonb("args_json").$type<string[]>().notNull().default([]),
    encryptedAuthHeader: text("encrypted_auth_header"),
    authHeaderPreview: text("auth_header_preview"),
    allowedHostsJson: jsonb("allowed_hosts_json")
      .$type<string[]>()
      .notNull()
      .default([]),
    requireToolApproval: boolean("require_tool_approval")
      .notNull()
      .default(true),
    enabled: boolean("enabled").notNull().default(true),
    allowedRolesJson: jsonb("allowed_roles_json")
      .$type<OrgRole[]>()
      .notNull()
      .default(["owner", "admin", "developer"]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("mcp_servers_org_project_idx").on(
      table.organizationId,
      table.projectId
    ),
  ]
);
