import path from "node:path";
import {
  MultiRepoProjectBindingSchema,
  type MultiRepoProjectBinding,
  type MultiRepoRole,
} from "@uzina/contracts";
import { assertPathInsideWorkspace } from "@uzina/core";
import { SymbolLockManager } from "./symbol-locks.js";

export interface CoordinatedRepoWorktree {
  repositoryId: string;
  repositoryName: string;
  role: MultiRepoRole;
  worktreePath: string;
  branchName: string;
  linkedDeliveryTag: string;
  lockedSymbols: string[];
}

export interface MultiRepoCoordinationResult {
  projectId: string;
  deliverableId: string;
  linkedDeliveryTag: string;
  worktrees: CoordinatedRepoWorktree[];
  releaseAllLocks: () => void;
}

/**
 * Coordena múltiplos repositórios (backend, frontend, infra, shared) para um mesmo entregável,
 * garantindo contenção de paths (`assertPathInsideWorkspace`) e isolamento de locks AST por repositório.
 */
export function coordinateMultiRepoWorktrees(params: {
  binding: MultiRepoProjectBinding;
  worktreesBaseDir: string;
  symbolLockManager?: SymbolLockManager;
  symbolsByRepoId?: Record<string, string[]>;
}): MultiRepoCoordinationResult {
  const parsed = MultiRepoProjectBindingSchema.parse(params.binding);
  const lockManager = params.symbolLockManager ?? new SymbolLockManager();
  const shortDeliv = parsed.deliverableId.slice(0, 8);
  const linkedDeliveryTag = `uzina-delivery-${shortDeliv}`;
  const acquiredDeliverableKeys: string[] = [];

  const worktrees: CoordinatedRepoWorktree[] = [];

  try {
    for (const repo of parsed.repositories) {
      const safeRepoSlug = repo.name
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "") || repo.id.slice(0, 8);

      const candidateDir = path.join(
        params.worktreesBaseDir,
        `task-${shortDeliv}-${safeRepoSlug}`
      );
      const containedPath = assertPathInsideWorkspace(
        params.worktreesBaseDir,
        candidateDir
      );

      const rawSymbols = params.symbolsByRepoId?.[repo.id] ?? [];
      const scopedSymbols = rawSymbols.map((sym) => `${repo.id}::${sym}`);
      const lockOwnerKey = `${parsed.deliverableId}:${repo.id}`;

      if (scopedSymbols.length > 0) {
        const lockResult = lockManager.tryAcquire({
          projectId: parsed.projectId,
          deliverableId: lockOwnerKey,
          symbols: scopedSymbols,
        });
        if (!lockResult.acquired) {
          throw new Error(
            `Conflito de lock AST no repositório '${repo.name}': símbolos ocupados por outro entregável.`
          );
        }
        acquiredDeliverableKeys.push(lockOwnerKey);
      }

      worktrees.push({
        repositoryId: repo.id,
        repositoryName: repo.name,
        role: repo.role,
        worktreePath: containedPath,
        branchName: `uzina/${repo.role}/${shortDeliv}`,
        linkedDeliveryTag,
        lockedSymbols: scopedSymbols,
      });
    }
  } catch (err) {
    for (const ownerKey of acquiredDeliverableKeys) {
      lockManager.release({
        projectId: parsed.projectId,
        deliverableId: ownerKey,
      });
    }
    throw err;
  }

  return {
    projectId: parsed.projectId,
    deliverableId: parsed.deliverableId,
    linkedDeliveryTag,
    worktrees,
    releaseAllLocks: () => {
      for (const ownerKey of acquiredDeliverableKeys) {
        lockManager.release({
          projectId: parsed.projectId,
          deliverableId: ownerKey,
        });
      }
    },
  };
}
