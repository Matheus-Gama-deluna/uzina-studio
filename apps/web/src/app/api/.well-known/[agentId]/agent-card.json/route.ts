import { buildSignedUzinaAgentCard } from "@uzina/mastra-runtime";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_AGENT_IDS = new Set([
  "orchestrator",
  "software_architect",
  "ux_designer",
  "tech_lead",
  "qa_appsec",
  "product_discovery",
]);

export async function GET(
  request: Request,
  context: { params: Promise<{ agentId: string }> }
) {
  const { agentId } = await context.params;
  if (!ALLOWED_AGENT_IDS.has(agentId)) {
    return NextResponse.json(
      { error: `Agente A2A '${agentId}' não encontrado.` },
      { status: 404 }
    );
  }

  const signingSecret = process.env.UZINA_A2A_CARD_SIGNING_SECRET?.trim();

  if (!signingSecret) {
    return NextResponse.json(
      { error: "UZINA_A2A_CARD_SIGNING_SECRET não configurada." },
      { status: 503 }
    );
  }

  const canonicalBase =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    new URL(request.url).origin;
  const origin = new URL(canonicalBase).origin;
  const card = buildSignedUzinaAgentCard({
    agentId,
    name: `Uzina Studio (${agentId})`,
    description: `Agente especializado '${agentId}' do Uzina Studio via protocolo A2A v1.0.`,
    endpointUrl: `${origin}/api/a2a/${agentId}`,
    signingSecret,
  });

  return NextResponse.json(card, {
    status: 200,
    headers: { "cache-control": "no-store" },
  });
}
