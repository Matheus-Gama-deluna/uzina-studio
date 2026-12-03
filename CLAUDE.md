# CLAUDE.md — Uzina Studio (Claude Code)

> **Ao retomar o trabalho, leia primeiro [`docs/status/ONDE-ESTAMOS.md`](docs/status/ONDE-ESTAMOS.md).** Em 2026-12-03 o projeto mudou de rumo para o **Uzina v2** ([desenho](docs/superpowers/specs/2026-12-03-uzina-v2-design.md)). As regras abaixo descrevem o v1 e continuam valendo para mexer nele (S0.0); para o v2, o desenho manda.

Este arquivo adapta as regras do projeto para o **Claude Code**. As regras de engenharia continuam em `AGENTS.md` (fonte única, compartilhada com o Antigravity); não as duplique aqui.

@AGENTS.md
@.agents/rules/uzina-engineering-rules.md

## Regras condicionais do projeto

Leia antes de agir no tema:
- Agentes, workflows, tools, memória ou qualquer código Mastra → `.agents/rules/mastra-core.md` + skill `mastra`.
- Telas, CSS, tokens, MSW ou componentes em `apps/web/` → `.agents/rules/ui-craft-standards.md` + `.uzina/DESIGN.md` + skill `cockpit-ui-craft`.

## Skills disponíveis neste repositório (`.claude/skills/`)

| Quando | Skill |
| :--- | :--- |
| Executar um slice (Plan Gate → TDD → Verify Gate → docs) | `execute-slice` |
| Qualquer código Mastra (APIs mudam a cada versão; confirme na versão instalada) | `mastra` |
| Criar/alterar componentes React e páginas Next.js | `vercel-react-best-practices`, `vercel-composition-patterns`, `cockpit-ui-craft`, `dual-surface-cockpit` |
| Revisar UI/acessibilidade/UX | `web-design-guidelines`, `ui-visual-qa-critic` |
| Auth, RBAC, multi-tenant | `better-auth-multitenant-rbac` |
| Cofre de chaves de provedores | `provider-vault-aes-gcm` |
| Pipeline AppSec/SARIF | `appsec-engine-sarif-pipeline` |

As skills com nome do projeto são atalhos: o conteúdo real fica em `.agents/skills/<nome>/`. As skills `mastra` e `vercel-*`/`web-design-guidelines` são cópias fixadas dos repositórios `mastra-ai/skills` (Apache-2.0) e `vercel-labs/agent-skills` (MIT); veja `docs/AMBIENTE_SKILLS_PLUGINS_HANDOFF.md` para atualizá-las.

**Restrição local:** nunca envie relatórios ao endpoint de feedback da Mastra (nem qualquer código, caminho ou nome do projeto a serviços externos) sem aprovação explícita do usuário no chat.

## Delegação econômica para subagentes (`.claude/agents/`)

Regra geral: **o agente principal decide, integra e escreve o código; tarefas mecânicas, repetitivas ou de leitura ampla vão para subagentes no modelo mais barato capaz.** Cada subagente devolve só um resumo, o que também poupa contexto.

| Subagente | Modelo | Use para |
| :--- | :---: | :--- |
| `fast-scout` | Haiku | Localizar arquivos, símbolos, chamadores e faixas de linhas antes de abrir arquivos grandes (>500 linhas). |
| `test-runner` | Haiku | Rodar typecheck, vitest, `check-no-ee`, `audit-tests`, lint (e `pnpm verify`/E2E quando pedido) e resumir só as falhas. |
| `doc-researcher` | Haiku | Confirmar APIs de bibliotecas na versão instalada (`node_modules`, Context7, docs oficiais). |
| `docs-sync` | Haiku | Atualizar ROADMAP_STATUS, PROGRESS_LOG, checklist e Evidências do dossiê com fatos já apurados; correções mecânicas em Markdown. |
| `visual-probe-runner` | Haiku | Rodar `scripts/qa-sim/visual-audit-probe.mjs` (12 rotas × 3 viewports) e devolver só as violações. QA visual padrão. |
| `plan-gate-reviewer` | Sonnet | Plan Gate do dossiê antes de codar (equivale a `egm-implementation-readiness` + `egm-design`). |
| `spec-test-writer` | Sonnet | Escrever os testes RED a partir dos contratos e do DoD (só arquivos de teste) e confirmar que falham. |
| `test-critic` | Sonnet | Revisar testes do diff contra as regras anti-teatro (AGENTS.md §3.3). |
| `appsec-auditor` | Sonnet | Revisão de segurança do diff quando o slice toca auth, cripto, rotas, uploads, webhooks ou entradas externas. |
| `design-critic` | Sonnet | Crítica de UI/UX/a11y pelo código do diff de `apps/web` (DESIGN.md + web-design-guidelines), sem navegador. |
| `ui-qa-browser` | Sonnet | QA interativo no navegador — **só** se o probe falhar, houver tela nova ou o `design-critic` pedir. |
| `factory-verifier` | herda o principal | Verificação independente **uma vez** no fechamento do slice. |

Também disponíveis via plugins: `feature-dev` (code-explorer, code-architect, code-reviewer) e `pr-review-toolkit` (revisores de PR). Prefira os subagentes do projeto acima quando cobrirem a tarefa, porque já conhecem as regras do Uzina.

Diretrizes:
1. **Leitura ampla** (vários arquivos/pastas só para achar algo) → `fast-scout`, nunca abrir tudo no principal.
2. **Comandos de verificação** com saída longa → `test-runner`; no principal, só o resumo.
3. **Subagentes independentes rodam em paralelo** (ex.: `test-critic` + `appsec-auditor` no mesmo passo).
4. **Não delegue** decisões de arquitetura, edição de código de produção nem o desenho de contratos Zod: isso fica no principal. (`spec-test-writer` escreve só testes.)
5. **QA visual em degraus:** `design-critic` (código) + `visual-probe-runner` (script, Haiku) sempre; `ui-qa-browser` (navegador) só por exceção.

### Ciclo do slice com subagentes (`∥` = em paralelo)

1. **Plano:** principal escreve o dossiê → `plan-gate-reviewer` → principal resolve os apontamentos (e pergunta ao usuário as decisões de produto).
2. **RED:** principal escreve os contratos Zod → `spec-test-writer` → `test-runner` confirma que falham.
3. **GREEN/REFACTOR:** principal implementa, com `fast-scout` ∥ `doc-researcher` de apoio e `test-runner` no loop cirúrgico.
4. **Revisão:** `test-critic` ∥ `appsec-auditor` (se aplicável) ∥ `design-critic` (se `apps/web` mudou) → principal corrige.
5. **Verificação:** `test-runner` (`pnpm verify`, e `pnpm test:e2e` se aplicável) ∥ `visual-probe-runner` (se `apps/web` mudou) → `ui-qa-browser` só por exceção.
6. **Fechamento:** `factory-verifier` 1x → `docs-sync` (status e Evidências do dossiê) → commit.

## Ambiente

- Windows: evite `UZINA_DATA_DIR` dentro do OneDrive e prefira um caminho de pasta curto para o repositório (binários nativos do esbuild/turbo falham com caminhos muito longos).
- Plugins do Claude Code recomendados para este projeto: Superpowers, context7, frontend-design, feature-dev, pr-review-toolkit, typescript-lsp, Security Guidance e playwright.
