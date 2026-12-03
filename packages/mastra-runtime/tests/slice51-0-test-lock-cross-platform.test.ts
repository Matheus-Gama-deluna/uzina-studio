import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import {
  assertAllowedUnitTestPath,
  buildLockedPathsMatcher,
} from "../src/workspace-adapter.js";

/**
 * Slice 51-0 — Regressão do Test Lock (Slice 30) fora do Windows.
 *
 * No CI Linux o Builder conseguia sobrescrever um teste travado quando o
 * lock ou a chamada de ferramenta usava "\" como separador, porque a chave
 * só era normalizada em win32. O matcher precisa dar o mesmo veredito em
 * POSIX e Windows, então os dois módulos `path` são exercitados aqui
 * explicitamente, independentemente do SO que roda o teste.
 */

const POSIX_ROOT = "/srv/ws";
const WIN_ROOT = "C:\\ws";

describe("buildLockedPathsMatcher — equivalência de separadores e caixa", () => {
  test.each([
    {
      label: "lock com \\ e escrita com /",
      locked: ["tests\\contract.test.ts"],
      candidate: "./tests/contract.test.ts",
      expected: true,
    },
    {
      label: "lock com / e escrita com \\",
      locked: ["tests/contract.test.ts"],
      candidate: "tests\\contract.test.ts",
      expected: true,
    },
    {
      label: "diretório travado com \\ final",
      locked: ["tests\\"],
      candidate: "tests/unit/deep.test.ts",
      expected: true,
    },
    {
      label: "caixa diferente (macOS/NTFS não diferenciam)",
      locked: ["tests/contract.test.ts"],
      candidate: "TESTS/Contract.test.ts",
      expected: true,
    },
    {
      label: "travessia relativa que volta ao arquivo travado",
      locked: ["tests/contract.test.ts"],
      candidate: "src\\..\\tests\\contract.test.ts",
      expected: true,
    },
    {
      label: "caminho absoluto dentro do workspace",
      locked: ["tests/contract.test.ts"],
      candidate: "/srv/ws/tests/contract.test.ts",
      expected: true,
    },
    {
      label: "arquivo de produção não travado",
      locked: ["tests/contract.test.ts"],
      candidate: "src/app.ts",
      expected: false,
    },
    {
      label: "prefixo parecido não conta como diretório travado",
      locked: ["tests/"],
      candidate: "tests-helpers/util.ts",
      expected: false,
    },
  ])("POSIX: $label", ({ locked, candidate, expected }) => {
    const matcher = buildLockedPathsMatcher(POSIX_ROOT, locked, {
      pathImpl: path.posix,
    });
    expect(matcher.isLocked(candidate)).toBe(expected);
  });

  test.each([
    {
      label: "lock com / e escrita com \\",
      locked: ["tests/contract.test.ts"],
      candidate: "tests\\contract.test.ts",
      expected: true,
    },
    {
      label: "caminho absoluto com letra de unidade em caixa diferente",
      locked: ["tests\\contract.test.ts"],
      candidate: "c:\\WS\\tests\\contract.test.ts",
      expected: true,
    },
    {
      label: "arquivo de produção não travado",
      locked: ["tests\\"],
      candidate: "src\\app.ts",
      expected: false,
    },
  ])("Windows: $label", ({ locked, candidate, expected }) => {
    const matcher = buildLockedPathsMatcher(WIN_ROOT, locked, {
      pathImpl: path.win32,
    });
    expect(matcher.isLocked(candidate)).toBe(expected);
  });

  test("lista vazia não trava nada e informa hasEntries=false", () => {
    const matcher = buildLockedPathsMatcher(POSIX_ROOT, ["  "], {
      pathImpl: path.posix,
    });
    expect(matcher.hasEntries).toBe(false);
    expect(matcher.isLocked("tests/contract.test.ts")).toBe(false);
  });
});

/**
 * Slice 51-0 — Micro-loop (Slice 30) com workspace atrás de alias.
 *
 * Quando a raiz do workspace é um alias (symlink no macOS, `/var` →
 * `/private/var`; junction ou nome 8.3 no Windows), o alvo era resolvido para
 * o caminho canônico, mas o relativo era calculado contra a raiz original.
 * O resultado começava com "..", e todo teste unitário era rejeitado.
 */
describe("assertAllowedUnitTestPath — raiz do workspace atrás de alias", () => {
  const created: string[] = [];

  afterAll(() => {
    for (const dir of created.reverse()) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  const makeAliasedWorkspace = (): string => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), "uzina-s510-"));
    created.push(base);
    const realRoot = path.join(base, "real");
    fs.mkdirSync(path.join(realRoot, "tests"), { recursive: true });
    fs.writeFileSync(path.join(realRoot, "tests", "sample.test.ts"), "", "utf8");
    const aliasRoot = path.join(base, "alias");
    // "junction" dispensa privilégio de admin no Windows; é ignorado em POSIX.
    fs.symlinkSync(realRoot, aliasRoot, "junction");
    return aliasRoot;
  };

  test.each([
    { label: "separador /", input: "tests/sample.test.ts" },
    { label: "separador \\", input: "tests\\sample.test.ts" },
  ])("aceita teste dentro do workspace ($label)", ({ input }) => {
    const aliasRoot = makeAliasedWorkspace();
    expect(assertAllowedUnitTestPath(aliasRoot, input)).toBe(
      "tests/sample.test.ts"
    );
  });

  test("continua rejeitando arquivo que não é de teste", () => {
    const aliasRoot = makeAliasedWorkspace();
    expect(() => assertAllowedUnitTestPath(aliasRoot, "tests/helper.ts")).toThrow(
      /fora do escopo de teste unitário/
    );
  });
});
