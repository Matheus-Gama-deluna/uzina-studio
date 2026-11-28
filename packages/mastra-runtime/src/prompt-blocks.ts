import { MastraEditor } from "@mastra/editor";

export interface UzinaPromptBlockRecord {
  id: string;
  role: string;
  status: "draft" | "published";
  version: number;
  content: string;
  updatedAt: string;
}

/**
 * Gerenciador de Prompt Blocks usando @mastra/editor (estritamente Apache-2.0, zero /ee)
 * com ciclo draft -> published, rollback e interpolação controlada por RequestContext.
 */
export class UzinaPromptBlocksManager {
  readonly editor: MastraEditor;
  private readonly blocks = new Map<string, UzinaPromptBlockRecord[]>();

  constructor(editor?: MastraEditor) {
    this.editor = editor ?? new MastraEditor({ source: "db" });
  }

  saveDraft(params: { id: string; role: string; content: string }): UzinaPromptBlockRecord {
    const history = this.blocks.get(params.id) ?? [];
    const nextVersion =
      history.length > 0 ? (history[history.length - 1]?.version ?? 0) + 1 : 1;
    const record: UzinaPromptBlockRecord = {
      id: params.id,
      role: params.role,
      status: "draft",
      version: nextVersion,
      content: params.content,
      updatedAt: new Date().toISOString(),
    };
    history.push(record);
    this.blocks.set(params.id, history);
    return record;
  }

  publish(id: string): UzinaPromptBlockRecord {
    const history = this.blocks.get(id);
    if (!history || history.length === 0) {
      throw new Error(`Prompt block '${id}' não encontrado.`);
    }
    const latest = history[history.length - 1]!;
    const published: UzinaPromptBlockRecord = {
      ...latest,
      status: "published",
      updatedAt: new Date().toISOString(),
    };
    history[history.length - 1] = published;
    return published;
  }

  rollback(id: string): UzinaPromptBlockRecord {
    const history = this.blocks.get(id);
    if (!history || history.length < 2) {
      throw new Error(`Prompt block '${id}' não possui versão anterior para rollback.`);
    }
    const previous = history[history.length - 2]!;
    const restored: UzinaPromptBlockRecord = {
      ...previous,
      status: "published",
      version: (history[history.length - 1]?.version ?? previous.version) + 1,
      updatedAt: new Date().toISOString(),
    };
    history.push(restored);
    return restored;
  }

  getActive(id: string, includeDrafts = false): UzinaPromptBlockRecord | null {
    const history = this.blocks.get(id);
    if (!history || history.length === 0) return null;
    for (let i = history.length - 1; i >= 0; i -= 1) {
      const item = history[i]!;
      if (includeDrafts || item.status === "published") {
        return item;
      }
    }
    return null;
  }

  renderControlled(
    id: string,
    variables: Record<string, string>,
    options?: { includeDrafts?: boolean; allowedKeys?: string[] }
  ): string {
    const block = this.getActive(id, options?.includeDrafts ?? false);
    if (!block) {
      throw new Error(`Prompt block ativo '${id}' não encontrado.`);
    }
    const allowed = options?.allowedKeys ? new Set(options.allowedKeys) : null;
    return block.content.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, key: string) => {
      if (allowed && !allowed.has(key)) {
        return "";
      }
      const val = variables[key];
      return typeof val === "string" ? val : "";
    });
  }
}
