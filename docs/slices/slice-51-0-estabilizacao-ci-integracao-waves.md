# Dossiê do Slice 51-0 — Estabilização do CI, Honestidade de Escopo e Integração das Waves 1–4

* **Status:** `Em Codificação` (Bloco A em andamento; Blocos B–E aguardam Plan Gate)
* **Branch:** a definir pelo usuário (o trabalho inicial foi feito sobre `main` local, sem push)
* **Estratégia Aplicada:** Stabilize-First + Evidence-Based Scope (nenhuma feature nova até o CI ficar verde e cada recurso das Waves 1–4 ter status real)
* **Antecede:** Slice 51 (Cockpit v3). O Slice 51 constrói telas sobre recursos das Waves 1–4; este slice garante que esses recursos existam de fato no fluxo de produção antes disso.
* **Origem:** reavaliação técnica de 2026-12-03 (leitura de código + histórico público do GitHub Actions).

---

## 1. Objetivo e Escopo Estrito

Devolver ao projeto uma linha de base confiável antes de avançar:

1. **CI verde de verdade** em `main` (não só `pnpm verify` local).
2. **Zero falso verde**: nenhum comando, rota ou status de documento afirmando algo que o código não faz.
3. **Inventário com decisão por recurso** das Waves 1–4: integrar, manter como experimental atrás de flag documentada, ou remover.
4. **Documentação alinhada** ao estado real.

**Fora de escopo:** qualquer UI nova do Cockpit v3 (Slice 51), novos protocolos/integrações e refatoração ampla de `agency.ts` / `deliverable-lifecycle.ts` (apenas o mínimo necessário para ligar o que for decidido no Bloco C).

---

## 2. Diagnóstico (evidências)

### 2.1 CI vermelho desde 2026-11-25

Histórico público do workflow `Uzina Studio CI`: último `main` verde em `ca5df84` (Slice 25). A partir dos Slices 27–34 **todos** os runs de `main` e das branches de feature falharam, embora `ROADMAP_STATUS.md` e `PROGRESS_LOG.md` registrem `pnpm verify` verde (execuções apenas locais, em Windows). O `release.yml` falhou nas 51 execuções que aparecem na listagem.

Duas falhas encadeadas, a segunda escondida pela primeira:

| Período | Passo que falha | Causa raiz |
| :--- | :--- | :--- |
| Wave 4 → `a767b22` (HEAD) | `pnpm install --frozen-lockfile` | `ERR_PNPM_IGNORED_BUILDS`: o pnpm 12 aborta o install limpo porque `@google/genai` e `protobufjs` têm scripts de build que não estão em `allowBuilds`. Reproduzido localmente com clone limpo + store vazio; não aparece em máquina de dev porque o `node_modules` já existe. |
| Slices 27–34 → Wave 3 | `pnpm verify` → `@uzina/mastra-runtime test` | `slice30-builder-harness.test.ts:334-335`: o **Test Lock** (anti-reward-hacking do Slice 30) é contornado no Linux. O Builder sobrescreve o teste travado (`export const hacked = true`). |
| Anteriores (Slices 25–34, intermitentes) | lint `security-engine` (`'path' is defined but never used`) e `slice23-...:288` (`expected 3 to be >= 4`) | Já não aparecem nos runs mais recentes; reconfirmar quando o CI voltar a passar do install. |

### 2.2 Falha de segurança real: Test Lock dependente do SO

`normalizeTrackerKey` (`packages/mastra-runtime/src/workspace-adapter.ts`) só unificava separadores e caixa em `win32`. Em Linux (VPS, Docker e CI, que é onde o produto roda), um lock declarado como `tests\contract.test.ts` não casava com a escrita em `./tests/contract.test.ts` e vice-versa. **Impacto:** o agente Builder podia alterar o teste que deveria provar a correção (reward hacking), exatamente o que o Slice 30 se propunha a impedir.

### 2.2.1 Micro-loop do Builder quebrado com workspace atrás de alias

`assertAllowedUnitTestPath` (mesmo arquivo) recebia o alvo já canônico de `resolveCandidateInsideRoot`, mas calculava o relativo contra a raiz original. Com a raiz atrás de alias (symlink no macOS, `/var` → `/private/var`; junction ou nome 8.3 no Windows, como `C:\Users\MATHEU~1.LUN\...\Temp`), o relativo começava com `..` e **todo** `run_scoped_unit_test` era rejeitado. As 3 falhas de `slice30-builder-harness.test.ts` (`run_scoped_*`) em Windows com `TEMP` 8.3 vinham daqui. No Linux do CI não aparecia, porque `/tmp` não é alias.

O mesmo defeito existia em `validateMutationTargetFiles` (`packages/core/src/mutation-pbt.ts`, Slice 34): com raiz atrás de alias, todo alvo do Stryker era rejeitado como "escapou do workspace".

Outros dois testes falham só em máquinas com `TEMP` 8.3 e ficam registrados como limitação conhecida (não são falha de segurança):
* `slice24-worktrees-api-and-studio-history.test.ts:272`: a rota devolve o caminho canônico do worktree removido e o teste compara com o caminho cru. É artefato do teste; basta comparar com `fs.realpathSync.native`.
* `slice19-controller-workflow-bridge.integration.test.ts:645` (`AgentsMDInjector`): a base é canônica, mas os caminhos das ferramentas chegam crus ao injector da Mastra, e o `AGENTS.md` deixa de ser injetado. O efeito é degradado e seguro (nada vaza). A correção depende do comportamento interno do `AgentsMDInjector` e fica para o Bloco A (item A6).

### 2.3 Recursos das Waves 1–4 sem uso em produção

Busca por chamadores fora do arquivo de definição e de `index.ts` (HEAD `a767b22`):

| Recurso | Slice | Situação |
| :--- | :---: | :--- |
| `createUzinaAgencySupervisor`, `createGoalDrivenBuilderVerifierLoop` | 48 | Sem chamador; o fluxo continua em `agency.ts` manual |
| `UzinaPromptBlocksManager`, `registerUzinaMaintenanceSchedules` | 48 | Sem chamador |
| `runSpeculativeBranching`, `coordinateMultiRepoWorktrees` | 50 | Sem chamador |
| `createValidatedA2APeerAgent`, `createUzinaAcpAgent` | 49/50 | Sem chamador |
| `captureFailureTraceToDatasetScoped`, `runUzinaHarnessAudit` | 46/48 | Sem chamador |
| `copyThreadForForkedSubagent`, `createReadOnlyAuditorMemory`, `mergeUzinaWorkingMemoryScoped` | 44 | Sem chamador |
| `resolveFallbackChainForRole`, `runAgentBrowserVisualEvidence` | 43/45 | Sem chamador |
| `recoverActiveRunsOnBoot` | 47 | Definido no serviço; nada o chama (não há `instrumentation.ts` em `apps/web`) |
| `createDurableAgent` | 47 | Só com `UZINA_DURABLE_BUILDER=true`, sem teste |

### 2.4 Falsos verdes

* `uzina harness audit` (`apps/cli/src/cli.ts`): sem `deps.harnessAudit` injetado (o `index.ts` não injeta), imprime relatório fixo `decision: "no_candidate"` e sai com `0`.
* `uzina acp`: sem `deps.acpServer`, imprime `ready: true` e encerra sem abrir servidor JSON-RPC.
* `POST /api/a2a/[agentId]`: grava evento e devolve "Tarefa recebida"; nenhum agente executa.
* `POST /api/webhooks/factory`: triagem retorna `auto_plan`, mas nada é planejado; sem vínculo com organização.

### 2.5 Integrações incompatíveis com as plataformas reais

* **Canais (Slice 49):** Discord assina com **Ed25519** e Teams usa **JWT do Bot Framework**; a rota verifica ambos com HMAC-SHA256 genérico. Segredo, projeto e allowlist vêm de variáveis de ambiente globais; `controllerId` da URL não é validado no banco; a rota não aciona agente nem responde no canal.
* **A2A Agent Card (Slice 50):** assinado com **HS256** (chave simétrica). Peers externos não conseguem verificar sem receber o segredo; o padrão esperado é assinatura assimétrica (EdDSA/ES256) com JWKS público.

### 2.6 Documentação e processo

* 216 links `file:///c:/Users/gamam/OneDrive/...` em 15 documentos (quebrados no GitHub).
* README/steering alternam entre 16 e 17 skills (existem 17 em `packages/skills/`).
* `AGENTS.md` ainda descreve "Fase 1" e "1 slice por vez (0→6)", mas os Slices 43–50 foram entregues em 4 ondas (o plano v3 aprovado previa 6), com dossiês de 22–46 linhas e sem E2E.
* Guards anti-replay (`FactoryWebhookReplayGuard`, canais) e cache de sandbox são `Map` em memória: perdem estado em restart e não funcionam com mais de uma instância.

---

## 3. Plano em Blocos

### Bloco A — CI verde (em andamento)
- [x] A1. `pnpm-workspace.yaml`: negar explicitamente os builds de `@google/genai` (preinstall no-op) e `protobufjs` (postinstall de checagem de versão). Install limpo com `--frozen-lockfile` passou.
- [x] A2. Test Lock independente de SO: `normalizeTrackerKey` unifica `\`/`/` e ignora caixa; `buildLockedPathsMatcher` exportado com `pathImpl` injetável; teste dedicado `slice51-0-test-lock-cross-platform.test.ts` exercitando `path.posix` e `path.win32`.
- [x] A2.1. `assertAllowedUnitTestPath` calcula o relativo contra a raiz canônica; teste com raiz atrás de junction/symlink no mesmo arquivo.
- [x] A2.2. `validateMutationTargetFiles` (core) com a mesma correção; teste `packages/core/tests/slice51-0-mutation-target-alias.test.ts`.
- [ ] A6. Ajustar `slice24` (comparar com o caminho canônico) e investigar o `AgentsMDInjector` com raiz atrás de alias (ver 2.2.1).
- [ ] A3. Push em branch e confirmar o primeiro run verde no GitHub Actions (único ambiente Linux disponível). Corrigir o que mais aparecer depois do install, incluindo os itens antigos da tabela 2.1.
- [x] A4. `release.yml`: o arquivo era rejeitado pelo GitHub porque `if: ${{ secrets.NPM_TOKEN != '' }}` no nível do job usa um contexto que não existe ali. Cada push gerava um run "failure" sem nenhum job, e a release por tag `v*` nunca rodou de fato. O segredo foi movido para `env` do job e a checagem foi para os passos (aviso quando ausente).
- [x] A4.1. `ci.yml` passa a rodar também em `fix/**` e `chore/**` (antes só `main` e `feat/**`, então branches de correção não eram validadas).
- [ ] A5. Proteção de branch em `main` exigindo o check `Verify Gate` antes do merge (configuração no GitHub, feita pelo dono do repositório).

### Bloco B — Zero falso verde
- [ ] B1. `uzina harness audit` e `uzina acp` sem implementação real: sair com código ≠ 0 e mensagem "não implementado" (ou ligar a implementação real, se o Bloco C decidir integrar).
- [ ] B2. `/api/a2a/[agentId]` e `/api/webhooks/factory`: responder `501 NOT_IMPLEMENTED` para ações que não executam, ou ficar atrás de flag desligada por padrão.
- [ ] B3. Regra nova no `execute-slice`: um slice só é "Concluído" com link para run verde do CI.

### Bloco C — Inventário e decisão por recurso (exige decisão do usuário)
Para cada linha da tabela 2.3, decidir **Integrar**, **Experimental (flag, desligado, documentado)** ou **Remover**. Proposta inicial para o Plan Gate:

| Recurso | Proposta | Motivo |
| :--- | :--- | :--- |
| `recoverActiveRunsOnBoot` | Integrar via `instrumentation.ts` | Barato e protege workflows suspensos após restart |
| `resolveFallbackChainForRole` | Integrar no `model-resolver` | Resiliência direta a falha de provedor |
| `createReadOnlyAuditorMemory` | Integrar para `security_reviewer` e Co-piloto | Reforça isolamento já prometido |
| `createUzinaAgencySupervisor` + `assertNotSelfApproval` | Integrar só a trava anti-autoaprovação no fluxo atual | Supervisor completo exige refatorar `agency.ts` (fora de escopo) |
| Speculative Branching, Multi-Repo, Prompt Blocks, Schedules | Experimental | Sem UI nem fluxo que os consuma ainda |
| A2A, ACP, Canais | Experimental até 2.5 ser resolvido | Hoje não interoperam com peers/plataformas reais |
| `createDurableAgent` | Experimental + teste | Já tem flag; falta cobertura |

### Bloco D — Correções de integração
- [ ] D1. Canais: verificação nativa por plataforma (Slack HMAC `v0`, Telegram secret token, Discord Ed25519, Teams JWT) e binding por `controllerId` persistido, ou reduzir o escopo declarado a Slack/Telegram.
- [ ] D2. A2A: assinatura assimétrica (EdDSA/ES256) com JWKS em `/.well-known`.
- [ ] D3. Anti-replay persistido no banco (tabela com TTL) no lugar dos `Map` em memória.

### Bloco E — Documentação
- [ ] E1. Converter os 216 links `file:///` para relativos.
- [ ] E2. Corrigir contagem de skills e descrições divergentes.
- [ ] E3. Atualizar `AGENTS.md` para o modelo real de ondas, mantendo DoD com evidência de CI.
- [ ] E4. Marcar no `ROADMAP_STATUS.md` e no checklist os recursos experimentais como tal.

---

## 4. Persistência, Segurança e Decisões Técnicas

* **Test Lock:** a chave canônica agora ignora caixa em todos os SOs. Em Linux isso pode travar um arquivo que só difere na caixa do caminho travado; é aceitável, porque o lock deve errar para o lado de bloquear e esses nomes são raros em repositórios reais.
* **Builds negados (`false`) em vez de permitidos:** menor privilégio na cadeia de suprimentos. Se um pacote passar a precisar do script, o install volta a falhar de forma visível em vez de executar código silenciosamente.
* **Ambiente Windows:** o install só funciona em caminho curto (limitação do binário do esbuild com caminhos longos, já registrada no `CLAUDE.md`).

## 5. Plano de Testes

* **Unitário (Tests as Data):** `packages/mastra-runtime/tests/slice51-0-test-lock-cross-platform.test.ts`, com 8 casos POSIX, 3 Windows e 1 de lista vazia para o Test Lock, mais 3 casos de micro-loop com raiz atrás de alias (junction no Windows, symlink em POSIX). `packages/core/tests/slice51-0-mutation-target-alias.test.ts` cobre o Stryker com raiz atrás de alias e a travessia continuando barrada.
* **Regressão existente:** `slice30-builder-harness.test.ts` (Test Lock com WRITE/EDIT/DELETE/APPLY_PATCH) deve passar no CI Linux.
* **Blocos B–D:** testes definidos no Plan Gate de cada bloco.

## 6. Critérios de Pronto (DoD)

- [ ] Run verde do `Uzina Studio CI` em `main` (link registrado neste dossiê).
- [ ] Nenhum comando/rota com sucesso fictício (Bloco B).
- [ ] Cada recurso da tabela 2.3 com decisão registrada e aplicada.
- [ ] Documentação sem links `file:///` e com status real dos recursos.
- [ ] `pnpm verify` local + CI verdes; `check-no-ee` = 0.

## 7. Revisão Pré-Código (Plan Gate)

Pendente para os Blocos B–E. O Bloco A foi executado direto por se tratar de correção de CI e de uma falha de segurança comprovada por teste existente.

## 8. Evidências Reais Pós-Código (Verify Gate)

* **Install limpo (`CI=true pnpm install --frozen-lockfile`, store vazio, clone de `a767b22`):** antes `ERR_PNPM_IGNORED_BUILDS` (`@google/genai@1.52.0`, `protobufjs@7.6.6`); depois `Done in 11.7s`, exit 0.
* **RED (código original):** `slice51-0-test-lock-cross-platform.test.ts` 12/12 falhando (matcher não exportado nem independente de SO); depois, os 2 casos de alias falhando com "Arquivo fora do escopo de teste unitário".
* **GREEN (Windows, Node 22.16, pnpm 12.21.0):** `slice51-0-test-lock-cross-platform.test.ts` + `slice30-builder-harness.test.ts` = **43/43 passed**. Antes da correção A2.1, os 3 testes `run_scoped_*` do slice30 falhavam nesta máquina (falha pré-existente, confirmada sem as mudanças).
* **Mutation/PBT (core):** RED com "Caminho alvo escapou do workspace: 'src/domain.ts'"; GREEN com `@uzina/core` em **231/231** (inclui o teste do slice34 que falhava com `TEMP` 8.3).
* **Verify completo (Windows, base `a767b22` + este diff, `TEMP`/`TMP` no formato longo):** `check-no-ee` OK; `turbo build` OK; `audit-tests`: **118 arquivos, 442 testes, 2 suprimidos, 0 violações**; `turbo typecheck lint test`: **34/34 tasks OK**.
* **Com `TEMP` 8.3 (`MATHEU~1.LUN`):** ficam só as 2 falhas registradas em 2.2.1 (`slice24:272` e `slice19:645`). Ambas existem também sem este diff.
* **Observação:** neste ambiente, `pnpm verify` redirecionado para arquivo retornou exit 0 com o log truncado no build do `web`. Por isso os passos foram rodados separadamente com `--ui=stream`. Vale investigar se o CI pode estar sujeito ao mesmo efeito.
* **Limitação:** não havia Linux disponível (WSL/Docker parados). A equivalência POSIX está coberta por `path.posix` injetado; a confirmação final é o run do CI (A3).
