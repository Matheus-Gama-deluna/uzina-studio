import {
  LocalSandbox,
  MastraSandbox,
  type CommandResult,
  type ExecuteCommandOptions,
  type SandboxInfo,
} from "@mastra/core/workspace";
import type { LocalSandboxIsolation } from "@uzina/contracts";
import { DockerExecutionWorkspace } from "@uzina/opencode-bridge";

export interface UzinaDockerSandboxOptions {
  id: string;
  workspacePath: string;
  dockerWorkspace?: DockerExecutionWorkspace;
  cpuLimit?: string;
  memoryLimit?: string;
  sandboxCacheKey?: string;
}

export interface UzinaDockerRepoTemplateResult {
  dockerfile: string;
  buildArgs: string[];
  usesBuildSecretsOnly: boolean;
}

const SANDBOX_CACHE = new Map<string, UzinaDockerSandbox>();

export function getOrCreateCachedUzinaDockerSandbox(
  cacheKey: string,
  factory: () => UzinaDockerSandbox
): UzinaDockerSandbox {
  const existing = SANDBOX_CACHE.get(cacheKey);
  if (existing) {
    return existing;
  }
  const created = factory();
  SANDBOX_CACHE.set(cacheKey, created);
  return created;
}

export function clearUzinaSandboxCache(cacheKey: string): boolean {
  return SANDBOX_CACHE.delete(cacheKey);
}

export function getUzinaSandboxCacheSize(): number {
  return SANDBOX_CACHE.size;
}

/**
 * Gera template Dockerfile para repositórios grandes usando exclusivamente Docker BuildKit Secrets
 * (`--mount=type=secret`), garantindo zero vazamento de credenciais em layers (`ARG`/`ENV`).
 */
export function createUzinaDockerRepoTemplate(params: {
  baseImage?: string;
  secretIds?: string[];
  installCommand?: string;
}): UzinaDockerRepoTemplateResult {
  const baseImage = params.baseImage ?? "node:22-bookworm-slim";
  const secretIds = (params.secretIds ?? ["uzina_npm_token"]).filter((id) =>
    /^[a-zA-Z0-9_-]+$/.test(id)
  );
  const installCmd =
    params.installCommand ?? "pnpm install --frozen-lockfile --ignore-scripts";

  if (/[\r\n\0]/.test(baseImage) || /[\r\n\0]/.test(installCmd)) {
    throw new Error(
      "Parâmetros de template Docker não podem conter quebras de linha ou bytes nulos."
    );
  }

  const mountFlags = secretIds
    .map((id) => `--mount=type=secret,id=${id},dst=/run/secrets/${id}`)
    .join(" ");

  const dockerfile = [
    `# syntax=docker/dockerfile:1.7`,
    `FROM ${baseImage}`,
    `WORKDIR /workspace`,
    `COPY package.json pnpm-lock.yaml* ./`,
    mountFlags
      ? `RUN ${mountFlags} ${installCmd}`
      : `RUN ${installCmd}`,
    `USER node`,
  ].join("\n");

  const buildArgs = secretIds.flatMap((id) => [
    "--secret",
    `id=${id},env=${id.toUpperCase()}`,
  ]);

  return {
    dockerfile,
    buildArgs,
    usesBuildSecretsOnly: true,
  };
}

export function resolveUzinaLocalSandboxIsolation(
  preferred: LocalSandboxIsolation = "auto"
): "none" | "bwrap" | "seatbelt" {
  if (preferred === "none" || preferred === "bwrap" || preferred === "seatbelt") {
    return preferred;
  }
  try {
    const detected = LocalSandbox.detectIsolation();
    if (detected && typeof detected === "object" && "backend" in detected) {
      const backend = (detected as { backend?: string }).backend;
      if (backend === "bwrap" || backend === "seatbelt") {
        return backend;
      }
    }
  } catch {
    // Fallback seguro quando bwrap/seatbelt não está disponível (ex.: Windows)
  }
  return "none";
}

export class UzinaDockerSandbox extends MastraSandbox {
  readonly id: string;
  readonly name = "uzina-docker-sandbox";
  readonly provider = "uzina-docker";
  readonly sandboxCacheKey?: string;
  status: "stopped" | "running" | "error" | "starting" | "stopping" = "stopped";
  private readonly workspacePath: string;
  private readonly dockerWorkspace: DockerExecutionWorkspace;
  private lastSnapshotAt: string | null = null;

  constructor(options: UzinaDockerSandboxOptions) {
    super({ name: "uzina-docker-sandbox" });
    this.id = options.id;
    this.workspacePath = options.workspacePath;
    this.sandboxCacheKey = options.sandboxCacheKey;
    this.dockerWorkspace =
      options.dockerWorkspace ??
      new DockerExecutionWorkspace({
        cpus: options.cpuLimit ?? "2",
        memory: options.memoryLimit ?? "2g",
      });
  }

  async start(): Promise<void> {
    this.status = "running";
  }

  async stop(): Promise<void> {
    this.status = "stopped";
  }

  async destroy(): Promise<void> {
    this.status = "stopped";
    if (this.sandboxCacheKey) {
      clearUzinaSandboxCache(this.sandboxCacheKey);
    }
  }

  async getInfo(): Promise<SandboxInfo> {
    return {
      id: this.id,
      name: this.name,
      provider: this.provider,
      status: this.status,
      createdAt: new Date(),
      metadata: {
        workspacePath: this.workspacePath,
        sandboxCacheKey: this.sandboxCacheKey ?? null,
        lastSnapshotAt: this.lastSnapshotAt,
      },
    };
  }

  async executeCommand(
    command: string,
    args: string[] = [],
    options?: ExecuteCommandOptions
  ): Promise<CommandResult> {
    const startedAt = Date.now();
    const cleanEnv = options?.env
      ? Object.fromEntries(
          Object.entries(options.env).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string"
          )
        )
      : undefined;

    const res = await this.dockerWorkspace.exec(command, args, {
      timeoutMs: options?.timeout,
      env: cleanEnv,
    });

    const exitCode = res.exitCode ?? (res.timedOut ? 124 : 1);

    return {
      success: exitCode === 0,
      stdout: res.stdout,
      stderr: res.stderr,
      exitCode,
      executionTimeMs: Date.now() - startedAt,
    };
  }

  async snapshot(): Promise<void> {
    this.lastSnapshotAt = new Date().toISOString();
  }

  getSnapshotMetadata(): {
    sandboxId: string;
    capturedAt: string | null;
    workspacePath: string;
  } {
    return {
      sandboxId: this.id,
      capturedAt: this.lastSnapshotAt,
      workspacePath: this.workspacePath,
    };
  }
}
