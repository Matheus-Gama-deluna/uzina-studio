import crypto from "node:crypto";
import { CompositeVoice } from "@mastra/core/voice";
import { GeminiLiveVoice } from "@mastra/voice-google-gemini-live";
import { OpenAIRealtimeVoice } from "@mastra/voice-openai-realtime";
import {
  RealtimeVoiceSessionConfigSchema,
  RealtimeVoiceSessionResponseSchema,
  type RealtimeVoiceProvider,
  type RealtimeVoiceSessionConfig,
  type RealtimeVoiceSessionResponse,
} from "@uzina/contracts";
import { decryptSecret } from "@uzina/core";
import { and, eq } from "drizzle-orm";
import { providerProfiles, type UzinaDb } from "@uzina/db";

export interface RealtimeVoiceSessionHandle {
  response: RealtimeVoiceSessionResponse;
  voiceInstance: GeminiLiveVoice | OpenAIRealtimeVoice | CompositeVoice | null;
  interrupt: () => void;
}

function resolveProviderTypeForRealtime(
  provider: RealtimeVoiceProvider
): "google" | "openai_compatible" {
  return provider === "google_live" ? "google" : "openai_compatible";
}

function defaultModelForRealtime(provider: RealtimeVoiceProvider): string {
  return provider === "google_live"
    ? "gemini-2.5-flash-native-audio-preview-12-2025"
    : "gpt-4o-realtime-preview";
}

/**
 * Cria sessão isolada de voz Speech-to-Speech Realtime (Gemini Live / OpenAI Realtime)
 * lendo credenciais exclusivamente do Cofre AES-256-GCM em memória (nunca retornadas no DTO),
 * com suporte a barge-in (`interrupt`) e fallback transparente para voz de turno (Slice 37).
 */
export async function createUzinaRealtimeVoiceSessionScoped(
  db: UzinaDb,
  params: {
    organizationId: string;
    masterKey?: Buffer;
    config: RealtimeVoiceSessionConfig;
    overrideApiKeyForTest?: string;
  }
): Promise<RealtimeVoiceSessionHandle> {
  const parsed = RealtimeVoiceSessionConfigSchema.parse(params.config);
  const sessionId = `rts-${crypto.randomUUID()}`;
  const modelId = defaultModelForRealtime(parsed.provider);
  const vaultProviderType = resolveProviderTypeForRealtime(parsed.provider);

  let resolvedKey: string | null = params.overrideApiKeyForTest ?? null;
  if (!resolvedKey && params.masterKey) {
    const [profile] = await db
      .select()
      .from(providerProfiles)
      .where(
        and(
          eq(providerProfiles.organizationId, params.organizationId),
          eq(providerProfiles.providerType, vaultProviderType)
        )
      )
      .limit(1);

    if (profile?.encryptedApiKey) {
      try {
        resolvedKey = decryptSecret({
          encrypted: profile.encryptedApiKey,
          masterKey: params.masterKey,
          organizationId: params.organizationId,
          providerType: vaultProviderType,
        });
      } catch {
        resolvedKey = null;
      }
    }
  }

  if (!resolvedKey) {
    if (!parsed.fallbackToTurnVoice) {
      throw new Error(
        `Credencial '${vaultProviderType}' indisponível no Cofre para voz Realtime.`
      );
    }
    return {
      response: RealtimeVoiceSessionResponseSchema.parse({
        sessionId,
        provider: parsed.provider,
        transport: "turn_voice_fallback",
        enableBargeIn: parsed.enableBargeIn,
        modelId,
        fallbackReason: `Credencial '${vaultProviderType}' ausente no Cofre; usando fluxo STT/TTS de turno (Slice 37).`,
        createdAt: new Date().toISOString(),
      }),
      voiceInstance: null,
      interrupt: () => undefined,
    };
  }

  let voiceInstance: GeminiLiveVoice | OpenAIRealtimeVoice | CompositeVoice;
  try {
    if (parsed.provider === "google_live") {
      voiceInstance = new GeminiLiveVoice({
        apiKey: resolvedKey,
        model: "gemini-2.5-flash-native-audio-preview-12-2025",
      });
    } else {
      voiceInstance = new OpenAIRealtimeVoice({
        apiKey: resolvedKey,
        model: modelId,
        speaker: parsed.voiceName ?? "alloy",
      });
    }
  } catch {
    // Fallback limpo se inicialização do adapter realtime falhar em ambiente offline
    return {
      response: RealtimeVoiceSessionResponseSchema.parse({
        sessionId,
        provider: parsed.provider,
        transport: "turn_voice_fallback",
        enableBargeIn: parsed.enableBargeIn,
        modelId,
        fallbackReason:
          "Falha ao inicializar sessão WebSocket realtime; degradado para STT/TTS de turno (Slice 37).",
        createdAt: new Date().toISOString(),
      }),
      voiceInstance: null,
      interrupt: () => undefined,
    };
  }

  return {
    response: RealtimeVoiceSessionResponseSchema.parse({
      sessionId,
      provider: parsed.provider,
      transport: "websocket_realtime",
      enableBargeIn: parsed.enableBargeIn,
      modelId,
      fallbackReason: null,
      createdAt: new Date().toISOString(),
    }),
    voiceInstance,
    interrupt: () => {
      if (
        parsed.enableBargeIn &&
        "close" in voiceInstance &&
        typeof voiceInstance.close === "function"
      ) {
        try {
          voiceInstance.close();
        } catch {
          // noop
        }
      }
    },
  };
}
