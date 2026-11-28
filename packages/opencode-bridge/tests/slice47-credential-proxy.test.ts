import { afterEach, describe, expect, test } from "vitest";
import {
  CredentialProxyError,
  EgressCredentialProxy,
  assertAllowedProxyUpstreamUrl,
} from "../src/credential-proxy.js";

describe("Slice 47 — EgressCredentialProxy (Zero-Trust)", () => {
  const activeProxies: EgressCredentialProxy[] = [];

  afterEach(async () => {
    while (activeProxies.length > 0) {
      const p = activeProxies.pop();
      if (p) await p.close();
    }
  });

  test.each([
    {
      providerType: "openai",
      expectedHeader: "authorization",
      expectedValue: "Bearer sk-real-openai-1234",
    },
    {
      providerType: "anthropic",
      expectedHeader: "x-api-key",
      expectedValue: "sk-ant-real-5678",
    },
    {
      providerType: "google",
      expectedHeader: "x-goog-api-key",
      expectedValue: "AIza-real-9012",
    },
  ])(
    "injeta credencial real apenas no egresso para $providerType sem expor no subprocesso",
    async ({ providerType, expectedHeader, expectedValue }) => {
      let capturedHeaders: Headers | null = null;
      let capturedUrl = "";
      const rawKey = expectedValue.replace(/^Bearer\s+/, "");

      const proxy = new EgressCredentialProxy({
        upstreamBaseUrl: "https://api.example.com/v1",
        providerType,
        apiKey: rawKey,
        fetchImpl: async (url, init) => {
          capturedUrl = String(url);
          capturedHeaders = new Headers(init?.headers);
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        },
      });
      activeProxies.push(proxy);

      const proxyUrl = await proxy.start();
      expect(proxyUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect(proxy.dummyToken).toMatch(/^uzina-proxy-/);
      expect(proxy.dummyToken).not.toContain(rawKey);

      const res = await fetch(`${proxyUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${proxy.dummyToken}`,
        },
        body: JSON.stringify({ model: "gpt-4o" }),
      });

      expect(res.status).toBe(200);
      expect(capturedUrl).toBe("https://api.example.com/v1/chat/completions");
      expect(capturedHeaders?.get(expectedHeader)).toBe(expectedValue);
      if (expectedHeader !== "authorization") {
        expect(capturedHeaders?.get("authorization")).toBeNull();
      }
    }
  );

  test("rejeita com 401 quando dummyToken é inválido ou ausente", async () => {
    let calledUpstream = false;
    const proxy = new EgressCredentialProxy({
      upstreamBaseUrl: "https://api.example.com/v1",
      providerType: "openai",
      apiKey: "sk-secret-never-sent",
      fetchImpl: async () => {
        calledUpstream = true;
        return new Response("ok");
      },
    });
    activeProxies.push(proxy);
    const proxyUrl = await proxy.start();

    const r1 = await fetch(`${proxyUrl}/models`);
    expect(r1.status).toBe(401);

    const r2 = await fetch(`${proxyUrl}/models`, {
      headers: { authorization: "Bearer wrong-token" },
    });
    expect(r2.status).toBe(401);
    expect(calledUpstream).toBe(false);
  });

  test.each([
    "http://api.example.com/v1",
    "https://169.254.169.254/latest/meta-data",
    "https://10.0.0.1/v1",
    "https://127.0.0.1:8080/v1",
    "https://[::1]/v1",
    "https://[::ffff:127.0.0.1]/v1",
    "https://localhost/v1",
    "https://user:pass@api.example.com/v1",
  ])("bloqueia SSRF na URL de upstream: %s", (badUrl) => {
    expect(() =>
      assertAllowedProxyUpstreamUrl(badUrl, { providerType: "openai" })
    ).toThrow(CredentialProxyError);
  });

  test("permite loopback apenas para ollama e extrai token via x-api-key / x-goog-api-key", async () => {
    const parsed = assertAllowedProxyUpstreamUrl("http://127.0.0.1:11434/v1", {
      providerType: "ollama",
    });
    expect(parsed.hostname).toBe("127.0.0.1");

    const seenHeaders: string[] = [];
    const proxy = new EgressCredentialProxy({
      upstreamBaseUrl: "https://api.example.com/v1",
      providerType: "anthropic",
      apiKey: "sk-ant-real-header",
      fetchImpl: async (_url, init) => {
        const h = new Headers(init?.headers);
        seenHeaders.push(h.get("x-api-key") ?? "");
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });
    activeProxies.push(proxy);
    const proxyUrl = await proxy.start();

    const r1 = await fetch(`${proxyUrl}/messages`, {
      method: "POST",
      headers: { "x-api-key": proxy.dummyToken },
      body: "{}",
    });
    expect(r1.status).toBe(200);

    const r2 = await fetch(`${proxyUrl}/messages`, {
      method: "POST",
      headers: { "x-goog-api-key": proxy.dummyToken },
      body: "{}",
    });
    expect(r2.status).toBe(200);
    expect(seenHeaders).toEqual(["sk-ant-real-header", "sk-ant-real-header"]);
  });

  test("bloqueia bypass de origem com barra invertida (/\\evil.com)", async () => {
    let calledUpstream = false;
    const proxy = new EgressCredentialProxy({
      upstreamBaseUrl: "https://api.example.com",
      providerType: "openai",
      apiKey: "sk-never-exfiltrated",
      fetchImpl: async () => {
        calledUpstream = true;
        return new Response("ok");
      },
    });
    activeProxies.push(proxy);
    const proxyUrl = await proxy.start();

    const res = await fetch(`${proxyUrl}/\\evil.com/steal`, {
      method: "POST",
      headers: { authorization: `Bearer ${proxy.dummyToken}` },
      body: "{}",
    });
    expect(res.status).toBe(400);
    expect(calledUpstream).toBe(false);
  });

  test("retorna 413 quando payload excede 10MB", async () => {
    const proxy = new EgressCredentialProxy({
      upstreamBaseUrl: "https://api.example.com/v1",
      providerType: "openai",
      apiKey: "sk-large-body-test",
      fetchImpl: async () => new Response("ok"),
    });
    activeProxies.push(proxy);
    const proxyUrl = await proxy.start();

    const oversizedBody = Buffer.alloc(10 * 1024 * 1024 + 1024, "a");
    const res = await fetch(`${proxyUrl}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${proxy.dummyToken}` },
      body: oversizedBody,
    });
    expect(res.status).toBe(413);
  });

  test("redige credencial real em erro de upstream e fecha corretamente", async () => {
    const secret = "sk-ultra-secret-xyz";
    const proxy = new EgressCredentialProxy({
      upstreamBaseUrl: "https://api.example.com/v1",
      providerType: "openai",
      apiKey: secret,
      fetchImpl: async () => {
        throw new Error(`Upstream failed with ${secret}`);
      },
    });
    activeProxies.push(proxy);
    const proxyUrl = await proxy.start();

    const res = await fetch(`${proxyUrl}/responses`, {
      method: "POST",
      headers: { authorization: `Bearer ${proxy.dummyToken}` },
      body: "{}",
    });
    expect(res.status).toBe(502);
    const body = (await res.json()) as { message: string };
    expect(body.message).not.toContain(secret);
    expect(body.message).toContain("[REDACTED_KEY]");

    await proxy.close();
    expect(() => proxy.url).toThrow(CredentialProxyError);
  });
});
