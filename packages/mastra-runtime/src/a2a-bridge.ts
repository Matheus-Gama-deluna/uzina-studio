import crypto from "node:crypto";
import { A2AAgent } from "@mastra/core/a2a";
import {
  A2AAgentPeerConfigSchema,
  A2ATaskDispatchRequestSchema,
  A2ATaskDispatchResponseSchema,
  type A2AAgentPeerConfig,
  type A2ATaskDispatchRequest,
  type A2ATaskDispatchResponse,
} from "@uzina/contracts";
import { and, eq } from "drizzle-orm";
import { clients, deliverables, projects, type UzinaDb } from "@uzina/db";
import { recordExecutionEvent } from "./event-bus.js";

export class A2ATenantScopeError extends Error {
  readonly code = "FORBIDDEN_DELIVERABLE_SCOPE";

  constructor(message: string) {
    super(message);
    this.name = "A2ATenantScopeError";
  }
}

export interface SignedUzinaAgentCard {
  protocolVersion: "1.0";
  id: string;
  name: string;
  description: string;
  url: string;
  capabilities: {
    streaming: boolean;
    pushNotifications: boolean;
  };
  signature: {
    alg: "HS256";
    protected: string;
    signature: string;
  };
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function canonicalPayloadForCard(
  card: Omit<SignedUzinaAgentCard, "signature">
): string {
  return JSON.stringify({
    protocolVersion: card.protocolVersion,
    id: card.id,
    name: card.name,
    description: card.description,
    url: card.url,
    capabilities: card.capabilities,
  });
}

export function buildSignedUzinaAgentCard(params: {
  agentId: string;
  name: string;
  description: string;
  endpointUrl: string;
  signingSecret: string;
}): SignedUzinaAgentCard {
  const base: Omit<SignedUzinaAgentCard, "signature"> = {
    protocolVersion: "1.0",
    id: params.agentId,
    name: params.name,
    description: params.description,
    url: params.endpointUrl,
    capabilities: {
      streaming: true,
      pushNotifications: false,
    },
  };

  const protectedHeader = base64UrlEncode(
    JSON.stringify({ alg: "HS256", typ: "JOSE" })
  );
  const payloadB64 = base64UrlEncode(canonicalPayloadForCard(base));
  const signingInput = `${protectedHeader}.${payloadB64}`;
  const sig = base64UrlEncode(
    crypto
      .createHmac("sha256", params.signingSecret)
      .update(signingInput, "utf8")
      .digest()
  );

  return {
    ...base,
    signature: {
      alg: "HS256",
      protected: protectedHeader,
      signature: sig,
    },
  };
}

export function verifySignedUzinaAgentCard(
  card: SignedUzinaAgentCard,
  signingSecret: string
): boolean {
  if (!signingSecret || card.signature?.alg !== "HS256") {
    return false;
  }
  const { signature, ...rest } = card;
  const payloadB64 = base64UrlEncode(canonicalPayloadForCard(rest));
  const signingInput = `${signature.protected}.${payloadB64}`;
  const expected = base64UrlEncode(
    crypto
      .createHmac("sha256", signingSecret)
      .update(signingInput, "utf8")
      .digest()
  );
  const a = Buffer.from(signature.signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  const maxLen = Math.max(a.length, b.length, 1);
  const pa = Buffer.alloc(maxLen);
  const pb = Buffer.alloc(maxLen);
  a.copy(pa);
  b.copy(pb);
  return crypto.timingSafeEqual(pa, pb) && a.length === b.length;
}

export function createValidatedA2APeerAgent(config: A2AAgentPeerConfig): A2AAgent {
  const parsed = A2AAgentPeerConfigSchema.parse(config);
  return new A2AAgent({
    id: parsed.id,
    name: parsed.name,
    url: parsed.url,
    protocolVersion: "1.0",
  });
}

/**
 * Despacha tarefa A2A v1.0 e persiste seu estado em `execution_events` para contornar
 * o task store in-memory do A2A (Gotcha #10).
 */
export async function dispatchUzinaA2ATaskScoped(
  db: UzinaDb,
  params: {
    agentId: string;
    organizationId: string;
    request: A2ATaskDispatchRequest;
  }
): Promise<A2ATaskDispatchResponse> {
  const parsed = A2ATaskDispatchRequestSchema.parse(params.request);
  const taskId = parsed.taskId ?? `a2a-${crypto.randomUUID()}`;
  const outputText = `Tarefa A2A '${taskId}' recebida pelo agente '${params.agentId}'.`;

  let persistedEvent = false;
  if (parsed.deliverableId) {
    const [scoped] = await db
      .select({ id: deliverables.id })
      .from(deliverables)
      .innerJoin(projects, eq(deliverables.projectId, projects.id))
      .innerJoin(clients, eq(projects.clientId, clients.id))
      .where(
        and(
          eq(deliverables.id, parsed.deliverableId),
          eq(clients.organizationId, params.organizationId)
        )
      )
      .limit(1);

    if (!scoped) {
      throw new A2ATenantScopeError(
        `Entregável '${parsed.deliverableId}' não encontrado na organização autenticada.`
      );
    }

    await recordExecutionEvent(db, {
      deliverableId: parsed.deliverableId,
      stage: `a2a:${params.agentId}`,
      actorRole: "orchestrator",
      eventType: "stage_change",
      payload: {
        a2aTaskId: taskId,
        protocolVersion: "1.0",
        agentId: params.agentId,
        organizationId: params.organizationId,
        state: "completed",
      },
    });
    persistedEvent = true;
  }

  return A2ATaskDispatchResponseSchema.parse({
    taskId,
    agentId: params.agentId,
    protocolVersion: "1.0",
    state: "completed",
    persistedEvent,
    outputText,
    createdAt: new Date().toISOString(),
  });
}
