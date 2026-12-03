import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { runScopedMutationAndPbt } from "../src/mutation-pbt.js";

/**
 * Slice 51-0 — Mutation/PBT (Slice 34) com workspace atrás de alias.
 *
 * `validateMutationTargetFiles` recebia o alvo canônico de
 * `assertPathInsideWorkspace`, mas calculava o relativo contra a raiz crua.
 * Com a raiz atrás de alias (symlink no macOS, junction ou nome 8.3 no
 * Windows), todo alvo parecia "escapar" do workspace.
 */
describe("runScopedMutationAndPbt — raiz do workspace atrás de alias", () => {
  const created: string[] = [];

  afterAll(() => {
    for (const dir of created.reverse()) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  const makeAliasedWorkspace = (): string => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), "uzina-s510-mut-"));
    created.push(base);
    const realRoot = path.join(base, "real");
    fs.mkdirSync(path.join(realRoot, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(realRoot, "src", "domain.ts"),
      "export const add = (a: number, b: number) => a + b;\n",
      "utf8"
    );
    const aliasRoot = path.join(base, "alias");
    // "junction" dispensa privilégio de admin no Windows; é ignorado em POSIX.
    fs.symlinkSync(realRoot, aliasRoot, "junction");
    return aliasRoot;
  };

  test("aceita alvo dentro do workspace e repassa o caminho relativo ao Stryker", async () => {
    const aliasRoot = makeAliasedWorkspace();
    const seenArgs: string[][] = [];

    const report = await runScopedMutationAndPbt({
      workspaceRoot: aliasRoot,
      targetFiles: ["src/domain.ts"],
      strykerBinaryOverride: "stryker",
      runSubprocess: async (_bin, args) => {
        seenArgs.push([...args]);
        return {
          exitCode: 0,
          stdout: "Killed: 3\nSurvived: 1\nMutation score: 75.00%",
          stderr: "",
        };
      },
    });

    expect(report.targetFiles).toEqual(["src/domain.ts"]);
    expect(report.mutationStatus).toBe("executed");
    expect(seenArgs).toHaveLength(1);
    expect(seenArgs[0]).toContain("src/domain.ts");
  });

  test("continua barrando travessia para fora do workspace", async () => {
    const aliasRoot = makeAliasedWorkspace();
    await expect(
      runScopedMutationAndPbt({
        workspaceRoot: aliasRoot,
        targetFiles: ["../real/src/domain.ts"],
        strykerBinaryOverride: null,
      })
    ).rejects.toThrow(/inválido para mutation testing/);
  });
});
