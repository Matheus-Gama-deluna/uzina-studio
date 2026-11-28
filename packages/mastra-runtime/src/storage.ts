import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { MastraCompositeStore } from "@mastra/core/storage";
import { LibSQLStore } from "@mastra/libsql";
import { PostgresStore } from "@mastra/pg";
import { resolveDataDir } from "@uzina/db";

export type MastraStorageConfig =
  | {
      mode: "libsql";
      url: string;
      telemetryDatabaseUrl?: string;
    }
  | {
      mode: "postgres";
      connectionString: string;
      schemaName: "mastra";
      telemetryDatabaseUrl?: string;
    };

export interface MastraStorageOptions {
  dataDir?: string;
  databaseUrl?: string;
  telemetryDatabaseUrl?: string;
}

export type UzinaMastraStore = LibSQLStore | PostgresStore | MastraCompositeStore;

interface MastraStorageSingletonState {
  store?: UzinaMastraStore;
  configKey?: string;
  initPromise?: Promise<UzinaMastraStore>;
  closingPromise?: Promise<void>;
  memorySettleCallbacks?: Set<() => Promise<void>>;
}

const SINGLETON_KEY = Symbol.for("@uzina/mastra-runtime/singleton");

function getSingletonState(): MastraStorageSingletonState {
  const holder = globalThis as Record<
    symbol,
    MastraStorageSingletonState | undefined
  >;
  if (!holder[SINGLETON_KEY]) {
    holder[SINGLETON_KEY] = {};
  }
  return holder[SINGLETON_KEY];
}

export function registerMemorySettleHook(cb: () => Promise<void>): () => void {
  const state = getSingletonState();
  if (!state.memorySettleCallbacks) {
    state.memorySettleCallbacks = new Set();
  }
  state.memorySettleCallbacks.add(cb);
  return () => {
    state.memorySettleCallbacks?.delete(cb);
  };
}

export async function settleAllUzinaMemories(): Promise<void> {
  const state = getSingletonState();
  if (!state.memorySettleCallbacks || state.memorySettleCallbacks.size === 0) {
    return;
  }
  const callbacks = Array.from(state.memorySettleCallbacks);
  for (const cb of callbacks) {
    try {
      await cb();
    } catch {
      // Ignora erro em hook de settle durante shutdown/teste
    }
  }
}

export function resolveMastraStorageConfig(
  options: MastraStorageOptions = {}
): MastraStorageConfig {
  const rawDbUrl =
    options.databaseUrl !== undefined
      ? options.databaseUrl
      : process.env.DATABASE_URL;
  const trimmedUrl = rawDbUrl?.trim();
  const rawTelemetryUrl =
    options.telemetryDatabaseUrl !== undefined
      ? options.telemetryDatabaseUrl
      : process.env.MASTRA_TELEMETRY_DATABASE_URL;
  const telemetryDatabaseUrl = rawTelemetryUrl?.trim() || undefined;

  if (trimmedUrl && trimmedUrl.length > 0) {
    return {
      mode: "postgres",
      connectionString: trimmedUrl,
      schemaName: "mastra",
      telemetryDatabaseUrl,
    };
  }

  const rawDataDir =
    options.dataDir ??
    (process.env.VITEST && !process.env.UZINA_DATA_DIR
      ? ":memory:"
      : resolveDataDir());
  if (rawDataDir === ":memory:") {
    return {
      mode: "libsql",
      url: ":memory:",
      telemetryDatabaseUrl,
    };
  }

  const resolvedDir = path.resolve(/*turbopackIgnore: true*/ rawDataDir);
  fs.mkdirSync(/*turbopackIgnore: true*/ resolvedDir, { recursive: true });
  const dbPath = path.join(/*turbopackIgnore: true*/ resolvedDir, "mastra.db");

  return {
    mode: "libsql",
    url: pathToFileURL(dbPath).href,
    telemetryDatabaseUrl,
  };
}

function createBaseStoreFromUrl(id: string, url: string): LibSQLStore | PostgresStore {
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    return new PostgresStore({
      id,
      connectionString: url,
      schemaName: "mastra",
    });
  }
  return new LibSQLStore({
    id,
    url,
    maxRetries: 5,
    initialBackoffMs: 100,
    connectionTimeoutMs: 5000,
  });
}

export function createMastraStorage(
  options: MastraStorageOptions = {}
): UzinaMastraStore {
  const cfg = resolveMastraStorageConfig(options);
  const primaryStore: LibSQLStore | PostgresStore =
    cfg.mode === "postgres"
      ? new PostgresStore({
          id: "uzina-mastra",
          connectionString: cfg.connectionString,
          schemaName: cfg.schemaName,
        })
      : new LibSQLStore({
          id: "uzina-mastra",
          url: cfg.url,
          maxRetries: 5,
          initialBackoffMs: 100,
          connectionTimeoutMs: 5000,
        });

  if (!cfg.telemetryDatabaseUrl) {
    return primaryStore;
  }

  const telemetryStore = createBaseStoreFromUrl(
    "uzina-mastra-telemetry",
    cfg.telemetryDatabaseUrl
  );

  return new MastraCompositeStore({
    id: "uzina-mastra-composite",
    default: primaryStore,
    domains: {
      ...(telemetryStore.stores?.observability
        ? { observability: telemetryStore.stores.observability }
        : {}),
      ...(telemetryStore.stores?.datasets
        ? { datasets: telemetryStore.stores.datasets }
        : {}),
      ...(telemetryStore.stores?.experiments
        ? { experiments: telemetryStore.stores.experiments }
        : {}),
    },
  });
}

function buildConfigKey(cfg: MastraStorageConfig): string {
  const base =
    cfg.mode === "postgres"
      ? `postgres:${cfg.schemaName}:${cfg.connectionString}`
      : `libsql:${cfg.url}`;
  return cfg.telemetryDatabaseUrl ? `${base}|tel:${cfg.telemetryDatabaseUrl}` : base;
}

export async function getMastraStorageSingleton(
  options: MastraStorageOptions = {}
): Promise<UzinaMastraStore> {
  const state = getSingletonState();
  const cfg = resolveMastraStorageConfig(options);
  const key = buildConfigKey(cfg);

  while (state.closingPromise || state.initPromise) {
    if (state.closingPromise) {
      await state.closingPromise;
    }
    if (state.initPromise) {
      try {
        await state.initPromise;
      } catch {
        // init falhou, loop tenta novamente se necessário
      }
    }
  }

  if (state.store && state.configKey === key) {
    return state.store;
  }

  if (state.store && state.configKey !== key) {
    await closeMastraStorage();
  }

  state.initPromise = (async () => {
    const store = createMastraStorage(options);
    await store.init();
    state.store = store;
    state.configKey = key;
    return store;
  })();

  try {
    return await state.initPromise;
  } catch (err) {
    state.store = undefined;
    state.configKey = undefined;
    throw err;
  } finally {
    state.initPromise = undefined;
  }
}

export async function closeMastraStorage(): Promise<void> {
  const state = getSingletonState();
  if (state.closingPromise) {
    return state.closingPromise;
  }

  state.closingPromise = (async () => {
    await settleAllUzinaMemories();
    if (state.initPromise) {
      try {
        await state.initPromise;
      } catch {
        // Ignore initialization error while closing
      }
    }
    const store = state.store;
    state.store = undefined;
    state.configKey = undefined;
    if (store) {
      await store.close();
    }
  })();

  try {
    await state.closingPromise;
  } finally {
    state.closingPromise = undefined;
  }
}

export async function resetMastraStorageForTests(): Promise<void> {
  await closeMastraStorage();
  const state = getSingletonState();
  state.memorySettleCallbacks?.clear();
}
