import { withSseHeartbeat } from "@mastra/ai-sdk";
import {
  CreateMcpServerSchema,
  CreateProviderProfileSchema,
  McpJsonRpcRequestSchema,
  UpdateMcpServerSchema,
} from "@uzina/contracts";
import { describe, expect, it, vi } from "vitest";

describe("Slice 45 — Contratos Web, MCP & Streaming SSE (@mastra/ai-sdk)", () => {
  it.each([
    {
      name: "bloqueia loopback em streamable_http",
      payload: {
        name: "bad-local",
        transport: "streamable_http",
        url: "http://127.0.0.1:9000/mcp",
      },
      shouldPass: false,
    },
    {
      name: "bloqueia comando fora da allowlist em stdio",
      payload: {
        name: "bad-cmd",
        transport: "stdio",
        command: "bash",
        args: ["-c", "whoami"],
      },
      shouldPass: false,
    },
    {
      name: "aceita servidor remoto HTTPS válido",
      payload: {
        name: "valid-remote",
        transport: "streamable_http",
        url: "https://mcp.example.com/sse",
      },
      shouldPass: true,
    },
    {
      name: "aceita comando stdio seguro na allowlist",
      payload: {
        name: "valid-npx",
        transport: "stdio",
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-filesystem"],
      },
      shouldPass: true,
    },
  ])("CreateMcpServerSchema: $name", ({ payload, shouldPass }) => {
    const res = CreateMcpServerSchema.safeParse(payload);
    expect(res.success).toBe(shouldPass);
  });

  it("UpdateMcpServerSchema rejeita array vazio em allowedHosts (anti-bypass)", () => {
    expect(
      UpdateMcpServerSchema.safeParse({ allowedHosts: [] }).success
    ).toBe(false);
    expect(
      UpdateMcpServerSchema.safeParse({ allowedHosts: ["mcp.example.com"] })
        .success
    ).toBe(true);
  });

  it("CreateProviderProfileSchema valida google_stitch e bloqueia baseUrl diferente do oficial", () => {
    const ok = CreateProviderProfileSchema.safeParse({
      name: "Google Stitch",
      providerType: "google_stitch",
      baseUrl: "https://stitch.googleapis.com/mcp",
      apiKey: "AIzaSy-stitch-1234",
    });
    expect(ok.success).toBe(true);

    const invalidUrl = CreateProviderProfileSchema.safeParse({
      name: "Google Stitch SSRF",
      providerType: "google_stitch",
      baseUrl: "http://127.0.0.1:8080/mcp",
      apiKey: "AIzaSy-stitch-1234",
    });
    expect(invalidUrl.success).toBe(false);
  });

  it("McpJsonRpcRequestSchema aceita métodos read-only padrão e rejeita métodos arbitrários", () => {
    expect(
      McpJsonRpcRequestSchema.safeParse({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
      }).success
    ).toBe(true);

    expect(
      McpJsonRpcRequestSchema.safeParse({
        jsonrpc: "2.0",
        id: 2,
        method: "shell/exec",
      }).success
    ).toBe(false);
  });

  it("withSseHeartbeat emite comentário ': heartbeat' em stream ocioso e preserva headers", async () => {
    vi.useFakeTimers();
    const encoder = new TextEncoder();
    let controllerRef: ReadableStreamDefaultController<Uint8Array> | null = null;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controllerRef = controller;
      },
    });
    const base = new Response(stream, {
      status: 200,
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "x-uzina-stream-resumable": "true",
      },
    });

    const wrapped = withSseHeartbeat(base, 20);
    expect(wrapped.status).toBe(200);
    expect(wrapped.headers.get("x-uzina-stream-resumable")).toBe("true");
    const textPromise = wrapped.text();
    await vi.advanceTimersByTimeAsync(45);
    controllerRef!.enqueue(encoder.encode('event: status\ndata: {"ok":true}\n\n'));
    controllerRef!.close();
    const text = await textPromise;
    vi.useRealTimers();
    expect(text).toContain("event: status");
    expect(text).toContain(": heartbeat");
  });
});
