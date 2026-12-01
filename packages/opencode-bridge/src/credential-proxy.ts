import crypto from "node:crypto";
import http from "node:http";
import net from "node:net";

const MAX_PROXY_BODY_BYTES = 10 * 1024 * 1024; // 10 MB

export interface EgressCredentialProxyOptions {
  upstreamBaseUrl: string;
  providerType: string;
  apiKey: string;
  allowLoopbackUpstreamForTest?: boolean;
  fetchImpl?: typeof fetch;
}

export class CredentialProxyError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = "CredentialProxyError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function isBlockedIpLiteral(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    clean === "localhost" ||
    clean === "0.0.0.0" ||
    clean === "::" ||
    clean === "::1" ||
    clean.endsWith(".localhost") ||
    clean.endsWith(".local")
  ) {
    return true;
  }

  const ipVersion = net.isIP(clean);
  if (ipVersion === 4) {
    const parts = clean.split(".").map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b !== undefined && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b !== undefined && b >= 64 && b <= 127) return true;
    return false;
  }

  if (ipVersion === 6) {
    if (
      clean === "::1" ||
      clean.startsWith("fc") ||
      clean.startsWith("fd") ||
      clean.startsWith("fe80:") ||
      clean.startsWith("64:ff9b:") ||
      clean.startsWith("::ffff:")
    ) {
      return true;
    }
  }

  return false;
}

export function assertAllowedProxyUpstreamUrl(
  rawUrl: string,
  options?: { providerType?: string; allowLoopbackUpstreamForTest?: boolean }
): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new CredentialProxyError(
      "INVALID_UPSTREAM_URL",
      "URL de upstream do proxy é inválida."
    );
  }

  const isLocalOllama =
    options?.providerType === "ollama" &&
    (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
  const isLoopbackAllowed =
    Boolean(options?.allowLoopbackUpstreamForTest) || isLocalOllama;

  if (!isLoopbackAllowed) {
    if (parsed.protocol !== "https:") {
      throw new CredentialProxyError(
        "SSRF_PROTOCOL_BLOCKED",
        "Upstream do Credential Proxy exige HTTPS."
      );
    }
    if (isBlockedIpLiteral(parsed.hostname)) {
      throw new CredentialProxyError(
        "SSRF_HOST_BLOCKED",
        `Host bloqueado por política anti-SSRF: ${parsed.hostname}`
      );
    }
  } else if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new CredentialProxyError(
      "SSRF_PROTOCOL_BLOCKED",
      "Protocolo inválido no upstream."
    );
  }

  if (parsed.username || parsed.password) {
    throw new CredentialProxyError(
      "SSRF_USERINFO_BLOCKED",
      "Credenciais embutidas na URL de upstream são proibidas."
    );
  }

  return parsed;
}

function constantTimeTokenMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  const maxLen = Math.max(a.length, b.length, 1);
  const pa = Buffer.alloc(maxLen);
  const pb = Buffer.alloc(maxLen);
  a.copy(pa);
  b.copy(pb);
  return crypto.timingSafeEqual(pa, pb) && a.length === b.length;
}

function extractIncomingProxyToken(headers: http.IncomingHttpHeaders): string | null {
  const auth = headers.authorization;
  if (typeof auth === "string") {
    const match = auth.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]) return match[1].trim();
  }
  const xApiKey = headers["x-api-key"];
  if (typeof xApiKey === "string" && xApiKey.trim().length > 0) {
    return xApiKey.trim();
  }
  const xGoogKey = headers["x-goog-api-key"];
  if (typeof xGoogKey === "string" && xGoogKey.trim().length > 0) {
    return xGoogKey.trim();
  }
  return null;
}

function redactSecretFromText(text: string, secret: string): string {
  if (!secret || secret.length < 4) return text;
  return text.split(secret).join("[REDACTED_KEY]");
}

/**
 * Proxy HTTP efêmero em 127.0.0.1:0 que mantém a credencial real do Cofre AES-256-GCM
 * fora do ambiente e dos argumentos do processo filho (OpenCode), injetando-a apenas no egresso.
 */
export class EgressCredentialProxy {
  readonly dummyToken: string;
  private readonly upstreamBase: URL;
  private readonly providerType: string;
  private realApiKey: string | null;
  private readonly fetchImpl: typeof fetch;
  private server: http.Server | null = null;
  private listeningUrl: string | null = null;

  constructor(options: EgressCredentialProxyOptions) {
    if (!options.apiKey || options.apiKey.trim().length === 0) {
      throw new CredentialProxyError(
        "EMPTY_API_KEY",
        "API key real obrigatória para iniciar EgressCredentialProxy."
      );
    }
    this.upstreamBase = assertAllowedProxyUpstreamUrl(options.upstreamBaseUrl, {
      providerType: options.providerType,
      allowLoopbackUpstreamForTest: options.allowLoopbackUpstreamForTest,
    });
    this.providerType = options.providerType;
    this.realApiKey = options.apiKey;
    this.dummyToken = `uzina-proxy-${crypto.randomBytes(32).toString("hex")}`;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  get url(): string {
    if (!this.listeningUrl) {
      throw new CredentialProxyError(
        "PROXY_NOT_STARTED",
        "EgressCredentialProxy ainda não foi iniciado.",
        500
      );
    }
    return this.listeningUrl;
  }

  async start(): Promise<string> {
    if (this.listeningUrl) {
      return this.listeningUrl;
    }

    const srv = http.createServer((req, res) => {
      void this.handleRequest(req, res);
    });

    await new Promise<void>((resolve, reject) => {
      srv.once("error", reject);
      srv.listen(0, "127.0.0.1", () => {
        srv.off("error", reject);
        resolve();
      });
    });

    const address = srv.address();
    if (!address || typeof address === "string") {
      srv.close();
      throw new CredentialProxyError(
        "PROXY_BIND_FAILED",
        "Falha ao obter porta loopback do EgressCredentialProxy.",
        500
      );
    }

    this.server = srv;
    this.listeningUrl = `http://127.0.0.1:${address.port}`;
    return this.listeningUrl;
  }

  private async handleRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    if (!this.realApiKey) {
      res.writeHead(503, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "PROXY_CLOSED" }));
      return;
    }

    const incomingToken = extractIncomingProxyToken(req.headers);
    if (!incomingToken || !constantTimeTokenMatches(incomingToken, this.dummyToken)) {
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "INVALID_PROXY_TOKEN" }));
      return;
    }

    const reqUrl = req.url ?? "/";
    if (
      !reqUrl.startsWith("/") ||
      reqUrl.startsWith("//") ||
      reqUrl.includes("\\") ||
      reqUrl.includes("..") ||
      /^https?:/i.test(reqUrl)
    ) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "INVALID_PROXY_PATH" }));
      return;
    }

    const declaredLen = Number(req.headers["content-length"] ?? "0");
    if (Number.isFinite(declaredLen) && declaredLen > MAX_PROXY_BODY_BYTES) {
      await new Promise<void>((resolve) => {
        req.on("end", resolve);
        req.on("error", resolve);
        req.resume();
      });
      res.writeHead(413, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "PAYLOAD_TOO_LARGE" }));
      return;
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let tooLarge = false;

    await new Promise<void>((resolve) => {
      req.on("data", (chunk: Buffer) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_PROXY_BODY_BYTES) {
          tooLarge = true;
          chunks.length = 0;
          return;
        }
        chunks.push(chunk);
      });
      req.on("end", resolve);
      req.on("error", resolve);
    });

    if (tooLarge) {
      res.writeHead(413, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "PAYLOAD_TOO_LARGE" }));
      return;
    }

    const basePath = this.upstreamBase.pathname.replace(/\/+$/, "");
    const targetUrl = new URL(`${basePath}${reqUrl}`, this.upstreamBase.origin);
    if (targetUrl.origin !== this.upstreamBase.origin) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "INVALID_PROXY_ORIGIN" }));
      return;
    }

    const forwardHeaders = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      const lower = k.toLowerCase();
      if (
        lower === "host" ||
        lower === "connection" ||
        lower === "content-length" ||
        lower === "authorization" ||
        lower === "x-api-key" ||
        lower === "x-goog-api-key"
      ) {
        continue;
      }
      if (typeof v === "string") {
        forwardHeaders.set(lower, v);
      } else if (Array.isArray(v)) {
        forwardHeaders.set(lower, v.join(", "));
      }
    }

    const activeSecret = this.realApiKey;
    if (this.providerType === "anthropic") {
      forwardHeaders.set("x-api-key", activeSecret);
    } else if (this.providerType === "google") {
      forwardHeaders.set("x-goog-api-key", activeSecret);
    } else {
      forwardHeaders.set("authorization", `Bearer ${activeSecret}`);
    }

    const method = (req.method ?? "POST").toUpperCase();
    const body =
      method === "GET" || method === "HEAD" ? undefined : Buffer.concat(chunks);

    try {
      const upstreamRes = await this.fetchImpl(targetUrl.toString(), {
        method,
        headers: forwardHeaders,
        body,
        redirect: "error",
      });

      const responseHeaders: Record<string, string> = {};
      upstreamRes.headers.forEach((val, key) => {
        const lower = key.toLowerCase();
        if (lower !== "transfer-encoding" && lower !== "content-encoding") {
          responseHeaders[lower] = val;
        }
      });

      const responseBuf = Buffer.from(await upstreamRes.arrayBuffer());
      res.writeHead(upstreamRes.status, responseHeaders);
      res.end(responseBuf);
    } catch (err) {
      const rawMessage =
        err instanceof Error ? err.message : "Erro de egresso no proxy.";
      const safeMessage = redactSecretFromText(rawMessage, activeSecret);
      res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "UPSTREAM_EGRESS_ERROR", message: safeMessage }));
    }
  }

  async close(): Promise<void> {
    this.realApiKey = null;
    this.listeningUrl = null;
    const srv = this.server;
    this.server = null;
    if (!srv) return;
    srv.closeAllConnections?.();
    await new Promise<void>((resolve) => {
      srv.close(() => resolve());
    });
  }
}
