# Desenho — Uzina v2: a fábrica de software da operação, sobre agentes de assinatura

* **Data:** 2026-12-03
* **Status:** rascunho para aprovação
* **Decisão de origem:** reavaliação do Uzina v1 (Slices 0–50) e escolha do **caminho B**: recomeçar enxuto, aproveitando as peças independentes do v1.
* **Documentos relacionados:** `docs/slices/slice-51-0-estabilizacao-ci-integracao-waves.md` (diagnóstico do v1), `docs/especificacao-produto-arquitetura-v2.10.md` (visão original, ainda válida nos princípios), `docs/superpowers/specs/2026-12-03-uzina-v2-prototipacao-e-seguranca.md` (pesquisa de ferramentas e fontes das seções 5.14 e 5.15).

---

## 1. Intenção e porquê

O dono do Uzina vai **começar a vender serviços de desenvolvimento** (primeiro web e SaaS, depois outros tipos de produto) para clientes no Brasil, com foco na **Baixada Fluminense**. O diferencial é entregar com **engenharia de software de verdade adaptada à era da IA**, sem perder construção de produto, qualidade e segurança.

A "equipe" são agentes de IA. O dono acumula dois papéis e precisa enxergar o trabalho por dois ângulos:

* **Modo Dono (gestor e dono da empresa):** portfólio de clientes e projetos, momento atual de cada projeto, entregas feitas e previstas, custo e margem, e o que espera o cliente.
* **Modo Tech Lead (coordena os agentes):** quadro de trabalho dos agentes, estado de cada tarefa, decisões pendentes e evidências de qualidade e segurança de cada entrega.

O Uzina v2 é **ferramenta interna da própria operação**, não um produto para terceiros. O único usuário com login é o dono.

O sistema é **construído primeiro nas duas máquinas do dono** (o computador do trabalho e o de casa), com código e documentação versionados no GitHub. **Antes do primeiro cliente real, passa a rodar na VPS Linux do dono**, que o acessa e gerencia pelo navegador. Nas máquinas e depois na VPS ficam instalados e logados os CLIs dos agentes: **Claude Code**, **Antigravity CLI** (assinatura Google AI Pro), **OpenCode** (assinatura OpenCode Go) e outros que uma avaliação mostrar que valem a pena.

### Por que recomeçar em vez de adaptar
* O v1 foi desenhado para chamar modelos por **API** (Mastra + OpenCode SDK). A decisão nova de rodar os agentes **pelas assinaturas**, através dos CLIs oficiais, muda o coração da execução.
* O miolo do v1 (`agency.ts`, 3.954 linhas; `deliverable-lifecycle.ts`, 5.463 linhas) está acoplado a esse modelo. Boa parte das Waves 1–4 não está ligada ao fluxo real, e o CI ficou vermelho por semanas.
* As peças com valor (contratos, schema, cofre, AppSec, design system, skills, utilitários de domínio) já estão em pacotes independentes e podem ser portadas sem arrastar o miolo.

---

## 2. Objetivos, não objetivos e anti-objetivos

### Objetivos
1. **Entregar o primeiro projeto real de um cliente** pelo sistema. É o critério de sucesso principal, acima de qualquer contagem de funcionalidades.
2. Orquestrar **Claude Code, Antigravity CLI e OpenCode** pelas assinaturas, escolhendo o agente por tipo de trabalho e pela cota disponível, e **acrescentar novos CLIs** sem reescrever a fábrica, depois de medir se valem a pena.
3. **Construir localmente e operar na VPS:** desenvolvimento nas duas máquinas do dono, com o GitHub como fonte única de código, desenho, plano e status; antes do primeiro cliente real, rodar na VPS Linux, gerenciado pelo navegador de qualquer lugar, com o painel protegido como sistema exposto à internet.
4. Medir **consumo e custo** por agente, por projeto e por cliente, incluindo as cotas das assinaturas (janelas de uso e limites semanais).
5. **Verificação fora do agente:** nenhuma entrega chega ao dono sem build, testes, auditoria de testes e AppSec rodados pelo sistema, não pelo agente que escreveu o código.
6. **Protótipo antes do código:** referências visuais, direção de design, fluxos e telas navegáveis aprovados pelo cliente antes da construção (seção 5.14).
7. **Segurança em camadas, inclusive ofensiva:** além da análise estática, ataques automatizados e um agente ofensivo contra um ambiente de teste isolado, com prova de cada falha e teste de regressão (seção 5.15).
8. Os dois modos de visão (Dono e Tech Lead), com estado atual e linha do tempo de entregas.
9. **Página de status por link** para o cliente acompanhar e aprovar entregas, e **resumo pronto para WhatsApp**.
10. **Receitas por tipo de produto**, começando pela receita "SaaS web", e com isso abrir para outros tipos sem reescrever a fábrica.
11. Ficar o mais completo possível **ao longo das ondas**, sempre sobre um núcleo que já funciona de ponta a ponta.

### Não objetivos (por enquanto)
* Multi-usuário, RBAC com vários perfis, multi-organização.
* Portal do cliente com login.
* Empacotamento para terceiros (publicar no npm, instalador `npx`, release para outras empresas).
* Chamar modelos diretamente por API com credenciais da assinatura.
* Voz em tempo real, A2A, canais Slack/Teams/Discord e PWA avançado. Podem voltar como experimento depois da Onda 4, se houver motivo real.

### Anti-objetivos (seria fracasso mesmo "funcionando")
* Um sistema com dezenas de funcionalidades, mas que **nunca entregou um projeto real**.
* Recursos que existem só nos testes, sem estar ligados ao fluxo (o problema do v1).
* Um "verde" que não é verde: comando ou status de documento afirmando algo que o código não faz.
* Violar os termos das assinaturas (por exemplo, usar o login do Claude fora do Claude Code) e arriscar banimento da conta.
* Uma VPS exposta na internet com o painel, o código dos clientes e os logins das assinaturas protegidos só por senha.
* O dono virar gargalo: decisões demais chegando à Caixa de Decisões, ou decisões sem evidência suficiente para decidir rápido.

---

## 3. Restrições

* **Termos das assinaturas:** os créditos da assinatura só podem ser usados através da **ferramenta oficial** de cada fornecedor (`claude`, `agy`, `opencode`). A fábrica comanda esses CLIs como processos e nunca reaproveita o login de um CLI em outro programa. A única credencial que a fábrica guarda é a que o próprio fornecedor emite para uso sem navegador (o token de `claude setup-token`), e ela só é entregue ao processo do `claude`. A política de cobrança de uso automatizado da Anthropic mudou e voltou atrás em 2026, e o Google trocou de CLI em junho de 2026, então limites e ferramentas precisam ser monitorados, não assumidos.
* **Gemini CLI → Antigravity CLI:** desde 18/06/2026 o Gemini CLI não atende mais contas Google AI Pro, Ultra e gratuitas. Quem tem Google AI Pro usa o **Antigravity CLI** (`agy`), que tem modo sem interface (`agy -p`, com `--output-format json` ou `stream-json`) e servidor ACP nativo (`agy acp`). Ainda não há resposta oficial clara sobre orquestração externa do modo sem interface com conta pessoal; o spike S0.1 verifica isso nos termos antes de depender dele.
* **Duas fases (decisão do dono):**
  * **Construção, nas duas máquinas do dono:** o Uzina é desenvolvido e usado localmente (Ondas 0 a 4, incluindo o piloto do Marco 2). O painel fica só em `localhost`, sem exposição à internet.
  * **Operação, na VPS Linux:** na Onda V (entre as Ondas 4 e 5), antes do primeiro cliente real, painel, banco, worker, CLIs logados, repositórios dos clientes e worktrees passam para a VPS. O dono acessa pelo navegador, com HTTPS no domínio da operação, e pelo SSH para tarefas de servidor (como logar um CLI).
* **Linux desde o primeiro dia (decisão de desenho):** nas duas máquinas, tudo roda dentro do **WSL2** (repositório no sistema de arquivos Linux, não em `/mnt/c`), e o sistema inteiro sobe pelo **mesmo Docker Compose** que vai para a VPS. Assim a ida para a VPS é repetir o mesmo arquivo, não migrar, e acabam os problemas de caminho longo do Windows vistos no Slice 51-0. O **alvo de execução é só Linux**, e o CI roda em Linux. A lógica de caminho continua independente de SO.
* **GitHub como fonte única entre as máquinas:** código, desenho, planos, dossiês de slice e status ficam versionados. A memória do Claude Code é de cada máquina, então tudo o que precisa ser lembrado vai para o repositório. O CI do GitHub é o juiz neutro entre os dois computadores (seção 6).
* **Tamanho da VPS (proposta, para a Onda V):** agentes, builds e testes em paralelo pesam. Ponto de partida: 4 vCPU, 8 GB de RAM (16 GB se rodar Playwright e scanners com frequência) e disco SSD de 100 GB ou mais. O worker tem um **limite de tarefas simultâneas** configurável, começando em 2.
* **Self-hosted e open-source** nas dependências centrais. Licenças AGPL só em ferramentas externas usadas como serviço separado, nunca embutidas no código.
* **Stack conhecida pelo dono e pelos agentes:** TypeScript, Next.js, Postgres, Drizzle, Better Auth e Tailwind, a mesma do v1.
* **CI verde é pré-requisito** de cada slice, não opcional (lição do v1).

---

## 4. Abordagens consideradas

| Caminho | Resumo | Trade-off | Decisão |
| :--- | :--- | :--- | :--- |
| **A. Adaptar o v1** | Podar periféricos, trocar os dois motores por um executor de CLIs, Postgres único | Preserva telas, mas o miolo é acoplado a API. Trocar o motor mexe em tudo e carrega 88 mil linhas de decisões antigas | Descartado |
| **B. Recomeçar enxuto aproveitando peças** | Núcleo novo desenhado para assinaturas + peças portadas do v1 | Algumas semanas até recuperar telas existentes; exige disciplina de portar só o necessário | **Escolhido pelo dono** |
| **C. Montar sobre orquestrador pronto** | OpenHands Agent Canvas ou Kandev para os agentes; Uzina só como camada de dono e evidências | Mais rápido para ver agentes rodando, mas duas interfaces, modelo de dados alheio, portões de qualidade "por fora", Kandev em AGPL e Vibe Kanban em descontinuação | Descartado |

A Mastra Factory foi avaliada como base. Ela foi desenhada para chamar modelos por API, e não foi confirmado que rode Claude Code ou Antigravity com login de assinatura. Ela fica como **referência de fluxo** (seção 9), não como base.

---

## 5. Arquitetura do v2

### 5.1 Visão geral

```text
        navegador do dono (HTTPS + 2FA)        cliente (link /s/:token)
                         │                                 │
┌────────────────────────▼──────── Caddy (HTTPS) ──────────▼─────────────────┐
│  painel exige login + 2FA          /s/* é a única área pública             │
└─────────────┬──────────────────────────────────────────────────────────────┘
┌─────────────▼────────────── apps/web (Next.js) ────────────────────────────┐
│  Modo Dono       Modo Tech Lead       Página de status (/s/:token)         │
│  portfólio,      quadro de tarefas,   pública por link, só leitura,        │
│  roadmap,        decisões, execuções  aprovação de entrega                 │
│  custos          ao vivo, evidências                                       │
└─────────────┬──────────────────────────────────────────────────────────────┘
              │ lê/escreve Postgres; assina eventos (SSE via LISTEN/NOTIFY)
┌─────────────▼──────────────────────── Postgres ────────────────────────────┐
│ clientes, projetos, repositórios, entregas, tarefas, execuções, eventos,   │
│ decisões, evidências, uso/custos, receitas, links de status + fila         │
└─────────────▲──────────────────────────────────────────────────────────────┘
              │ consome fila (pg-boss), grava estado e eventos
┌─────────────┴──────────────── apps/worker (Node) ──────────────────────────┐
│ Máquina de estados de entrega/tarefa · Roteador de agentes (papel + cota)  │
│ Executores: Claude · Antigravity · OpenCode · novos CLIs (CLIs oficiais)   │
│ Worktrees por tarefa · Verify Gate (build, testes, auditoria, AppSec)      │
│ Coletor de uso/cotas · Gerador de resumos (via CLI, mesma assinatura)      │
└────────────────────────────────────────────────────────────────────────────┘
                                     VPS Linux do dono
```

**Por que separar web e worker (decisão de desenho):** execuções de agentes duram minutos ou horas, abrem processos filhos e precisam sobreviver a reinício do painel. O processo do Next.js não é lugar para isso. O worker é um processo Node simples, reiniciável, que retoma o que estava na fila. Com Postgres como fonte única, os dois se comunicam só pelo banco. A regra de "processo único" do PGlite no v1 deixa de existir.

### 5.2 Pacotes do monorepo (pnpm + Turborepo, como no v1)

| Pacote | Papel | Origem |
| :--- | :--- | :--- |
| `@uzina/contracts` | Schemas Zod de tudo que cruza fronteira (API, eventos, fila) | Portado do v1 **por recorte** (só o que o v2 usa) + novos |
| `@uzina/db` | Drizzle (`pg-core`), migrações, só Postgres em produção | Portado e recortado. PGlite fica **apenas para testes** |
| `@uzina/core` | Domínio puro: máquina de estados, cofre, guarda de caminhos, redação de segredos, detector de travamento, auditor de testes, diff, segurança de migrações | Portado quase inteiro (seção 7) |
| `@uzina/security-engine` | AppSec com SARIF 2.1.0, triagem, SBOM, scanners nativos/containerizados | Portado inteiro |
| `@uzina/codebase-intel` | Grafo AST e esqueleto do código (para brownfield e contexto) | Portado na Onda 3 |
| `@uzina/runners` (novo) | Interface `AgentRunner`, registro de CLIs e executores Claude/Antigravity/OpenCode; parsing do stream de eventos de cada CLI; executor ACP genérico (quando entrar) | Novo. Aproveita `sanitizeChildEnv`/`assertSafeCommand` do `opencode-bridge` |
| `@uzina/workspaces` (novo) | Worktrees por tarefa, listagem e coleta de órfãos, sync de skills | Extraído de `opencode-bridge/src/workspace.ts` (`LocalGitWorktreeWorkspace`, `listProjectWorktrees`, `removeWorktreeByPathSafe`, `syncSkillsToWorktree`) |
| `@uzina/usage` (novo) | Coleta de uso por execução, leitura de logs locais dos CLIs, cotas por janela, custo equivalente | Novo. Aproveita a ideia de `core/cost.ts` |
| `@uzina/recipes` (novo) | Receitas por tipo de produto: template, skills, checklist, comandos de verificação | Novo. As 17 skills do v1 viram insumo |
| `apps/web` | Painel (Next.js App Router, Better Auth com um usuário, Tailwind v4, Radix) | Novo, portando componentes e o design system |
| `apps/worker` | Orquestrador | Novo |
| `apps/cli` | `uzina doctor` (verifica o ambiente da máquina ou da VPS: WSL2, CLIs instalados e logados, versões validadas, Docker, scanners, `.env`, espaço em disco e, na VPS, backups) e utilitários | Recorte do v1 (`doctor`, `sec scan`) |

**Fronteiras de importação** (mesmas regras do v1): `contracts` não importa nada interno; `db` e `core` só `contracts`; `runners`, `workspaces`, `usage`, `security-engine` e `codebase-intel` só `contracts` e `core`; `recipes` só `contracts`; `apps/*` orquestram.

### 5.3 Executores de agentes (`@uzina/runners`)

Uma interface única para todos os CLIs. Cada CLI suportado é um **adaptador registrado**, e acrescentar um CLI novo é escrever um adaptador (ou, com ACP, só configurar) mais os testes de contrato dele:

```ts
interface AgentRunner {
  /** Identificador do adaptador: "claude", "antigravity", "opencode", ... */
  readonly agent: string;
  /** Verifica se o CLI está instalado e logado, sem gastar cota. */
  healthcheck(): Promise<RunnerHealth>;
  /** Roda uma tarefa num worktree e emite eventos normalizados até terminar. */
  run(input: RunInput, signal: AbortSignal): AsyncIterable<RunEvent>;
}
// RunEvent normalizado: started | message | tool_call | tool_result |
//   file_changed | usage (tokens in/out/cache, modelo) | needs_input |
//   finished (status, resumo, sessionId) | failed (motivo, retryável?)
```

**Modo de integração (decisão de desenho, a validar no Spike S0.1):**
1. **Começar pelo modo sem interface documentado de cada CLI**, que é o caminho mais estável e oficial: `claude -p --output-format stream-json` (documentação oficial), `agy -p --output-format stream-json` (documentação oficial do Antigravity; em timeout devolve a saída parcial com código 3) e `opencode run --format json` (forma mais provável segundo fontes secundárias). Cada tarefa vira um processo com prompt, diretório do worktree, permissões explícitas e timeout.
2. **ACP como evolução**, quando o spike mostrar ganho real: o SDK oficial `@agentclientprotocol/sdk` (`ClientSideConnection`), o Antigravity com ACP nativo (`agy acp`), o OpenCode no registro ACP e o Claude Code pelo adaptador `@zed-industries/claude-code-acp`. Há dois ganhos: a aprovação interativa de ferramentas durante a execução (pausar e perguntar ao dono) em vez de permissões fixas por tarefa, e um **executor ACP genérico**, com o qual um CLI novo compatível com ACP entra só com configuração. O risco é que o adaptador do Claude usa o Claude Agent SDK, e é preciso confirmar como ele consome a assinatura e qual cota usa.
3. **Perfis de agente:** um perfil é um CLI + a conta/assinatura logada + o plano + os limites daquele plano + o diretório de configuração próprio. Isso permite ter **mais de um perfil do mesmo CLI** (por exemplo duas contas do Claude, cada uma com sua cota), desde que cada conta seja da operação e paga. O roteador escolhe perfis, não só CLIs.
4. **Permissões por receita e por papel:** cada tarefa roda com uma lista explícita do que o agente pode fazer (editar só dentro do worktree, comandos permitidos, sem rede quando possível). O **Test Lock** do v1 (arquivos de teste travados para o agente que implementa) é reaplicado por verificação **depois** da execução: se um teste travado mudou, a execução é rejeitada. Isso funciona com qualquer CLI, sem depender de hooks internos.

### 5.4 Roteamento de agentes e cotas

* **Papéis** (recorte dos papéis do v1): `planner` (spec e plano), `designer` (referências, direção visual e protótipos), `builder` (implementação), `reviewer` (revisão independente), `tester` (testes e caracterização), `attacker` (Red Team ofensivo, seção 5.15), `writer` (resumos para dono e cliente).
* **Assinaturas (resposta do dono; nas máquinas locais e, depois, na VPS):**
  * **Claude Code** com a assinatura do Claude (hoje Pro). É a menor cota, então é o recurso mais escasso e vai para onde rende mais.
  * **Antigravity CLI** com **Google AI Pro**.
  * **OpenCode** com **OpenCode Go**: US$ 10/mês, modelos abertos (famílias GLM, DeepSeek e outras; a lista muda), limites de uso em valor (na documentação atual, US$ 12 a cada 5 horas, US$ 30 por semana e US$ 60 por mês) e um endpoint de consulta de uso. O plano tem uso extra opcional cobrado do saldo pré-pago; a fábrica o mantém **desligado** para não gerar custo variável sem aviso.
  * **Outros CLIs** entram depois de passar pelo Banco de Provas (S2.7).
* **Política padrão** (configurável por projeto e por receita): cada papel tem uma ordem de preferência de perfis. Ponto de partida, a ajustar com os números do Banco de Provas: `builder: [claude, antigravity, opencode]`, `planner: [claude, antigravity]`, `designer: [claude, antigravity]`, `attacker: [claude, antigravity]`, `reviewer: [antigravity, opencode, claude]`, `tester: [antigravity, opencode, claude]`, `writer: [opencode, antigravity]`. O Claude fica com construção e planejamento, o Antigravity carrega o volume de revisão e testes, e o OpenCode Go fica com resumos e reforço. O revisor **nunca** é o mesmo agente nem a mesma família de modelo do builder da mesma tarefa (anti-autoaprovação, lição do Slice 48 do v1, agora de fato aplicada).
* **Cota:** antes de despachar, o roteador consulta o estado de cota de cada agente (seção 5.5). Se o preferido estiver perto do limite da janela, usa o próximo da lista. Se nenhum tiver cota, a tarefa fica em `aguardando_cota` com previsão de retomada.
* **Sem troca de agente no meio de uma tarefa** (higiene de cache, regra herdada do v1): retentativas podem mudar de agente, a sessão em andamento não.

### 5.5 Uso, cotas e custos (`@uzina/usage`)

Quatro fontes, da mais confiável para a menos:
1. **Eventos `usage` do próprio stream** de cada execução (tokens por modelo). Gravados por execução, ligados a tarefa, entrega, projeto e cliente.
2. **Logs locais dos CLIs**, no estilo do `ccusage` (que lê os logs do Claude Code, Codex e Gemini), para pegar o uso feito **fora** da fábrica, quando o dono usa os CLIs na mão, e assim estimar quanto da cota ainda resta.
3. **Consulta oficial de uso**, quando o fornecedor oferece: o OpenCode Go tem endpoint de uso (janelas de 5 horas, semana e mês).
4. **Limites configurados à mão** por perfil (por exemplo "Claude Pro: janela de 5h e teto semanal"), para quem não tem consulta oficial, como Claude e Antigravity. O sistema mostra "uso estimado da janela atual" e avisa ao se aproximar do teto.

**Custo:** a assinatura é custo fixo mensal. O sistema calcula dois números:
* **Custo equivalente em API** (tokens × tabela de preços), útil para comparar agentes e precificar.
* **Rateio da assinatura** por projeto e cliente, pela proporção de uso. É o número que entra na margem do projeto.

**Orçamento:** teto por projeto (em uso equivalente) com pausa automática (decisão `orcamento_atingido` para o dono), herdando a ideia de `budget_cap_pause` do v1.

### 5.6 Modelo de trabalho e máquinas de estado

**Hierarquia:** Cliente → Projeto (receita, repositório, trilha greenfield/brownfield) → **Entrega** (o que o cliente recebe e aprova; aparece no roadmap) → **Tarefa** (unidade que um agente executa num worktree) → **Execução** (cada tentativa de um agente numa tarefa).

**Estados da Entrega** (o que o dono e o cliente veem):
`ideia → especificando → prototipando → planejada → em_construcao → em_verificacao → aguardando_aprovacao_interna → aguardando_cliente → entregue` (mais `ajustes_solicitados`, `pausada` e `cancelada`).

* `aguardando_cliente → ajustes_solicitados`: o cliente pede mudanças pela página de status (com comentário). O dono transforma o pedido em tarefas novas e a entrega volta para `em_construcao`.
* **"Entregue"** quer dizer: aprovada pelo cliente **e** publicada no ambiente do cliente. Nas Ondas 0–3, o deploy é feito pelo dono fora do sistema, que só registra o link e a confirmação. Deploy automatizado fica para uma onda futura, por receita.

**Branches e aprovações (decisão de desenho):**
* Cada **entrega** tem uma branch `entrega/<id>` no repositório do projeto. Cada **tarefa** trabalha num worktree com a branch `tarefa/<id>`, criada a partir da branch da entrega.
* Ao fim de uma tarefa, o **Verify Gate** e o **revisor independente** rodam automaticamente. Se passarem, o worker faz o merge da tarefa na branch da entrega **sem pedir decisão ao dono**. A tarefa só vira decisão quando falha no gate depois das retentativas, trava, ou pede algo fora da permissão.
* Quando todas as tarefas de uma entrega terminam, o Verify Gate roda de novo **na branch da entrega inteira**, e o pacote de evidências vai para a decisão `aprovar_entrega`. Aprovada, o sistema abre o PR para a `main` (ou faz merge local, se o projeto não tiver remoto).
* Resultado: o dono decide por **entrega**, não por tarefa. É o que impede o dono de virar gargalo mesmo antes das marchas de autonomia.
* **Repositórios dos clientes** ficam na conta ou organização GitHub da operação, com acesso de leitura para o cliente. A transferência ao fim do contrato é uma decisão comercial, fora do sistema.

**Estados da Tarefa** (o que o tech lead vê no quadro):
`pendente → na_fila → executando → verificando → em_revisao → aguardando_decisao → concluida` (mais `aguardando_cota`, `travada`, `falhou`, `cancelada`).

* Transições só pela máquina de estados de `@uzina/core` (portada de `state-machine.ts` do v1, com tabela nova). Tudo gera um `evento` imutável, que é a base da linha do tempo, das notificações e da auditoria.
* **Travada:** quando o detector de travamento (portado de `stuck-detector.ts`) vê loop, repetição ou falta de progresso, a tarefa para e vira decisão para o dono, com o motivo e as últimas ações.
* **Concorrência:** uma tarefa só tem uma execução ativa; reserva atômica no banco (o padrão de `409 Conflict` da referência Paperclip, já usado no v1 com locks SQL).

### 5.7 Specs, planos e método

* **Formato de spec: OpenSpec** dentro do repositório do projeto do cliente (pasta `openspec/`). Motivos: leve, bom para mudanças em sistemas existentes (deltas), avaliado acima do Spec Kit num teste prático, e o v1 já tem a skill `openspec-brownfield-delta`. Compatível com qualquer CLI, porque é só Markdown no repositório.
* **Fluxo:** entrevista de descoberta (skill `discovery-interview` do v1, guiada pelo `planner`) → proposta OpenSpec → **decisão do dono** → **Estúdio de Protótipos** (seção 5.14) → plano em entregas e tarefas → execução. Toda tarefa aponta para o trecho da spec e, quando houver, para a tela do protótipo que a justificam.
* **Trilha brownfield:** diagnóstico com `codebase-intel` + skill `brownfield-archaeology` → testes de caracterização **antes** de qualquer alteração (princípio do v1, mantido).

### 5.8 Verificação e pacote de evidências (Verify Gate)

Rodado pelo **worker**, nunca pelo agente que escreveu o código, num worktree limpo:
1. Instalação e build com os comandos da receita.
2. Testes e cobertura do que mudou; **auditor de testes** (portado de `test-auditor.ts`) para barrar testes sem asserção real.
3. **Test Lock:** nenhum teste travado foi alterado pelo builder.
4. Lint e typecheck.
5. **AppSec** (`security-engine`): SAST, segredos, dependências, com `skipped_missing_binary` explícito quando faltar ferramenta (nunca falso verde).
6. **Segurança de migrações** (portado de `migration-safety.ts`) quando houver mudança de schema.
7. **Revisão independente** pelo papel `reviewer`, com outro agente, sobre o diff e a spec.
8. **Portão de dependências novas** (desde a Onda 1): todo pacote acrescentado pelo agente é conferido no registro (existe, idade, downloads, nome parecido com pacote famoso) e no OSV. Pacote suspeito vira decisão `aprovar_dependencia`. Protege contra pacotes inventados por IA e registrados por atacantes ("slopsquatting"); reaproveita `scanSlopsquattingNative` do v1.
9. Para UI (a partir da Onda 5): Playwright, capturas, acessibilidade e **comparação com as telas do protótipo aprovado**.

As camadas de segurança que precisam do sistema rodando (ataques automatizados e Red Team) não rodam em toda tarefa: rodam por entrega, contra um ambiente de teste isolado (seção 5.15).

**De onde vêm os comandos e os testes travados (decisão de desenho):**
* **Onda 1, antes das receitas:** cada projeto tem um arquivo `uzina.project.json` na raiz do repositório com os comandos do gate (`install`, `build`, `test`, `lint`, `typecheck`) e os padrões de arquivos de teste. Na Onda 3, as receitas passam a gerar esse arquivo, e ele continua sendo a fonte que o worker lê.
* **Test Lock na Onda 1:** ficam travados os arquivos de teste que **já existiam** na branch da entrega quando a tarefa começou. O builder pode criar testes novos, mas não alterar nem apagar os existentes.
* **A partir da Onda 3:** tarefas com critério de aceite ganham um passo `tester` antes do `builder`. O tester escreve os testes a partir da spec (RED), e esses testes entram travados na tarefa do builder. É o mesmo ciclo dos slices do v1, agora feito pela fábrica.

O resultado vira um **Pacote de Evidências** (diff resumido, checks com status, achados de segurança, parecer do revisor, custo) anexado à decisão. Um check que não rodou aparece como "não rodou", nunca como "passou".

### 5.9 Decisões (a Caixa de Decisões do Modo Tech Lead)

Tipos iniciais: `aprovar_spec`, `aprovar_plano`, `aprovar_entrega` (com pacote de evidências), `destravar_tarefa`, `orcamento_atingido`, `sem_cota`, `aprovar_dependencia`. Com o Estúdio: `aprovar_direcao_visual` e `aprovar_prototipo`. Com a Torre de Segurança: `triar_falha` (aceitar risco, corrigir ou marcar falso positivo) e `autorizar_teste_producao`. Mais tarde: `aprovar_ferramenta` (com ACP).

Regras para o dono não virar gargalo:
* Cada decisão mostra **o que se pede, o risco, a evidência e a recomendação do sistema**, decidível em menos de um minuto. Aproveita o `DecisionRiskBriefingCard` do v1.
* Agrupamento: aprovar várias tarefas de baixo risco de uma vez.
* **Marchas de autonomia por projeto** (ideia da spec v2.10): *Assistido*, *Supervisionado* (padrão) e *Autônomo controlado* (só tarefas de baixo risco, com teto de uso).

### 5.10 Superfícies e telas

**Modo Dono**
* **Portfólio:** clientes → projetos, com semáforo de saúde, fase atual, próxima entrega, uso e custo do mês.
* **Roadmap / linha do tempo:** entregas feitas, em andamento e previstas por projeto (por data ou por ordem).
* **Projeto (visão de negócio):** resumo do momento, entregas, aprovações pendentes do cliente, custo × valor do contrato.
* **Financeiro de IA:** consumo das assinaturas, rateio por cliente, margem estimada.

**Modo Tech Lead**
* **Quadro:** tarefas por estado (kanban), com filtro por projeto e agente; cada cartão mostra o agente, há quanto tempo está rodando e o uso.
* **Execução ao vivo:** stream de eventos do agente (mensagens, ferramentas, arquivos alterados), com botão de cancelar.
* **Caixa de Decisões** (seção 5.9).
* **Agentes e cotas:** cada perfil com estado do login (válido, expira em, falhou), versão do CLI, uso na janela atual e fila. Quando um login cai, aparece um aviso com o passo a passo para renovar pelo SSH.

**Página de status do cliente (`/s/:token`)**
* Link secreto por projeto, só leitura, sem login, revogável, com expiração opcional.
* Mostra o que foi entregue, o que está em andamento, o que vem a seguir, links de preview e **aprovações pendentes**. O cliente aprova ou pede ajustes por ali.
* **Protótipo:** as telas aprovadas internamente aparecem nos três tamanhos (celular, tablet, desktop) e com link para a versão navegável. O cliente **comenta e aprova tela por tela**.
* **Relatório de segurança da entrega** (seção 5.15), em linguagem de cliente, sem detalhes exploráveis.
* **Valor da aprovação pelo link:** é um registro (nome digitado, data e hora, IP, versão aprovada), não uma assinatura. Vira evidência na linha do tempo e muda o estado da entrega. Não dispara cobrança nem deploy.
* **Hospedagem:** na fase local, a página de status existe só como prévia para o dono. A partir da Onda V, é servida pela VPS, no mesmo domínio do painel. Só as rotas `/s/*` são públicas; todo o resto exige login. Os previews dos projetos dos clientes ficam no ambiente que cada receita definir; na receita SaaS web, um serviço de preview por branch.
* Origem: a superfície `/exec` do v1 (`executive-cockpit.tsx`, barreira de domínio sem caminhos, branches ou custos).

**Resumo para WhatsApp:** o papel `writer` gera, a partir dos eventos da semana, um texto curto em linguagem de cliente com o link da página de status. O dono revisa e copia. Sem integração com a API do WhatsApp nesta fase.

### 5.11 Receitas (`@uzina/recipes`)

Uma receita descreve como a fábrica constrói e verifica um tipo de produto:
* **Template inicial** do repositório (para greenfield).
* **Stack e convenções**, injetadas no contexto dos agentes (o arquivo de contexto que cada CLI lê, como `CLAUDE.md` e `AGENTS.md`, gerado por receita a partir de uma fonte única).
* **Skills** relevantes (vindas das 17 skills do v1).
* **Comandos do Verify Gate** (instalar, build, testar, lint, AppSec) e checklist de entrega.
* **Política de agentes** por papel.

Primeira receita: **SaaS web**, com a mesma stack do Uzina (Next.js, Postgres, Drizzle, Better Auth, Tailwind), mais itens comuns no Brasil (PIX, nota fiscal e LGPD como módulos opcionais documentados, não implementados na Onda 3). Receitas seguintes (Onda 6): site institucional, automação, app mobile.

### 5.12 Dados (núcleo)

Tabelas do v2, com a origem de cada uma:
* `users`, `sessions`, `accounts`, `verifications`: Better Auth, portadas.
* `clients`, `projects`, `project_repositories`: portadas e simplificadas, sem `organizations` (organização única implícita).
* `deliveries` (nova, a partir de `deliverables` do v1), `tasks` (nova), `runs` (nova), `events` (a partir de `execution_events`).
* `decisions` (portada, tipos novos), `evidence_packs` (nova), `security_scans` e `security_findings` (portadas; achados ganham prova de conceito, estado de triagem e teste de regressão vinculado; detalhes cifrados).
* `design_prototypes` e `design_assets` (portadas), `prototype_screens` e `prototype_comments` (novas: tela, capturas por tamanho, requisito da spec ligado, comentários e aprovação do cliente).
* `security_scopes` (nova: hosts autorizados para ataque por projeto e ambiente, validade, autorização registrada).
* `usage_events` e `quota_windows` (novas), `agent_profiles` (nova: CLI, conta, plano, limites, diretório de configuração, estado do login). O login fica com o próprio CLI; o token do `claude setup-token` fica cifrado no cofre AES-GCM e só é injetado no processo do `claude`.
* `recipes` (nova; também em arquivos versionados), `status_links` (nova).
* `provider_profiles` e o cofre AES-GCM ficam **disponíveis** para segredos de projetos de clientes (por exemplo chaves de deploy), não para os agentes.

### 5.13 Implantação na VPS e segurança do servidor (Onda V)

Tudo desta seção é construído na **Onda V**. Antes dela, o Uzina roda nas máquinas do dono, com o mesmo Docker Compose, sem HTTPS público, sem 2FA e sem firewall de servidor. A exceção é o usuário Linux `uzina-gate` do Verify Gate, que já existe no WSL2 das duas máquinas desde a S1.4.

**Topologia (decisão de desenho):**
* **Docker Compose** com `postgres`, `web` e `caddy` (HTTPS automático no domínio da operação), reaproveitando o `docker-compose.vps.yml` e o `Caddyfile` do v1.
* **Worker como serviço `systemd`** fora do Docker, rodando com um usuário Linux próprio (`uzina`), sem `sudo`. Motivo: os CLIs atualizam com frequência e o login deles é interativo pelo SSH. Fora de container, o dono loga e atualiza os CLIs como faria em qualquer servidor, e o worker enxerga exatamente o que o dono configurou.
* **Repositórios e worktrees** em `/srv/uzina/` (ou equivalente), donos do usuário `uzina`.

**Login dos CLIs num servidor sem navegador:**
* **Claude:** `claude setup-token` gera um token de longa duração (1 ano segundo as fontes) feito para uso sem navegador. O dono gera o token e cadastra no painel; ele vai cifrado para o cofre. Há relatos de falha na renovação automática em servidores, por isso o painel mostra a validade e avisa antes de expirar.
* **Antigravity:** login com a conta Google pelo SSH (o CLI mostra um endereço; o retorno chega por encaminhamento de porta). O procedimento exato é validado no spike S0.1.
* **OpenCode:** `opencode auth login` com a assinatura OpenCode Go.
* O `uzina doctor` e a tela "Agentes e cotas" verificam cada login **sem gastar cota** e avisam quando algum cai.

**Proteção do painel e do servidor:**
* Login do único usuário com **senha forte + 2FA (TOTP)** pelo plugin do Better Auth, limite de tentativas e cookies seguros. Opcional: uma camada extra na frente do painel (Cloudflare Access ou Tailscale), deixando `/s/*` público.
* Firewall só com 80/443 e SSH por chave; atualizações automáticas de segurança do sistema.
* O Verify Gate roda os comandos dos projetos com **outro usuário Linux** (`uzina-gate`), sem acesso de leitura aos diretórios de configuração dos CLIs nem ao cofre. Assim, um script malicioso no build ou nos testes não alcança os logins das assinaturas. O agente em si continua com acesso ao próprio login, porque é ele quem usa a assinatura.
* **Backups:** `pg_dump` diário com cópia para fora da VPS, e os repositórios espelhados no GitHub. A restauração é testada uma vez na Onda 0.
* **Versões dos CLIs fixadas:** o worker só usa versões validadas pelos testes de contrato dos adaptadores. Atualizar um CLI é uma ação explícita, verificada pelo `uzina doctor`.

### 5.14 Estúdio de Protótipos (antes do código)

Entra entre a spec aprovada e o plano de tarefas, subindo a fidelidade em degraus. Cada degrau pode ser pulado quando o projeto não precisa (uma API sem tela pula tudo). Quem executa é o papel `designer`.

1. **Referências:** o agente busca como produtos reais resolvem as mesmas telas (Mobbin ou Refero via MCP, depois de testar qual vale a assinatura), junta a marca do cliente e monta uma página de referências com o porquê de cada uma.
2. **Direção visual:** `DESIGN.md` do projeto (cores, tipografia, espaçamento, tom) e moodboard. Quando o cliente não tem marca, 2 ou 3 direções para escolher (decisão `aprovar_direcao_visual`). Imagens geradas (Nano Banana) servem só para moodboard e ilustrações, nunca como tela final.
3. **Fluxos:** fluxos de usuário em Mermaid, gerados a partir da spec (`core/prototypes.ts` do v1).
4. **Telas:** protótipo HTML navegável, escrito pelos agentes **com os componentes da receita**, para que boa parte seja reaproveitada no código. O Stitch entra para variações rápidas quando fizer sentido. O HTML passa pela sanitização do v1 antes de ser servido.
5. **Imagens:** capturas do Playwright em celular, tablet e desktop.
6. **Aprovação:** primeiro interna (o dono), depois do cliente, tela por tela, na página de status (decisão `aprovar_prototipo`).

**Depois da aprovação o protótipo vira contrato:** o `DESIGN.md` e os tokens valem para os agentes que constroem; cada tela fica ligada aos requisitos da spec e às tarefas do plano; as capturas aprovadas são a referência da **comparação visual** do Verify Gate (S5.6); o revisor confere implementação contra protótipo e spec.

**Uso manual:** para propostas comerciais importantes, o dono pode usar o Claude Design (incluído no Claude Pro) e importar o resultado como protótipo do projeto.

### 5.15 Torre de Segurança (depois do código)

Segurança em camadas, da mais barata e frequente para a mais profunda:

1. **Em toda tarefa (Verify Gate):** SAST, segredos, dependências vulneráveis, segurança de migrações e o portão de dependências novas (seção 5.8).
2. **Em toda entrega, contra um ambiente de teste efêmero:** o worker sobe o projeto num container isolado, com dados de teste que incluem dois usuários (e duas organizações, se houver), e roda ZAP (API e varredura autenticada), Nuclei, cabeçalhos e TLS, Schemathesis contra o OpenAPI gerado dos contratos e **testes de autorização entre usuários** (o usuário A tenta ler ou alterar dados do usuário B, as falhas BOLA/IDOR).
3. **Red Team (marcos e antes do go-live):** o papel `attacker`, rodado por um CLI de assinatura dentro de um **container de ataque** com Nuclei, ZAP, sqlmap, ffuf e httpx. Ele lê o código (caixa-branca) e ataca o ambiente de teste (caixa-preta) atrás do que scanners não acham: lógica de negócio, quebra de autenticação, escalada de privilégio, injeções, SSRF e abuso de limites.
   * Toda falha exige **prova de conceito reproduzível**; sem prova é "suspeita".
   * Toda falha confirmada vira **teste de regressão travado** no projeto.
   * O Strix pode entrar como motor especializado se o dono aceitar pagar API por projeto (custo repassável no pacote de segurança).
4. **Produtos com IA:** promptfoo contra os recursos de LLM do produto do cliente.
5. **Antes do go-live:** lista de verificação do **OWASP ASVS 5.0** (nível 1 para sites e sistemas simples, nível 2 para SaaS com dados pessoais ou pagamentos) e da **LGPD** (mapa de dados pessoais, base legal, consentimento, retenção, canal do titular, plano de incidente). Gera o **relatório de segurança da entrega** para o cliente.
6. **Depois do go-live:** varreduras agendadas no site publicado e alertas de novas vulnerabilidades nas dependências viram tarefas automáticas. É a base de um **plano mensal de manutenção e segurança** (receita recorrente).

**Regras do ofensivo:**
* **Escopo por projeto** (`security_scopes`): só os hosts do ambiente de teste. O container de ataque tem a rede bloqueada para todo o resto, com a lógica do `dast-guard.ts` do v1 (bloqueia IPs internos e de metadados de nuvem).
* **Produção só com autorização escrita do cliente** (decisão `autorizar_teste_producao`), com janela de horário e sem ataques destrutivos.
* Detalhes de falhas são dados sensíveis: ficam cifrados, e o cliente vê só o resumo.
* **O próprio Uzina é o primeiro alvo:** ZAP passivo e Nuclei contra o painel desde a implantação (SV.4), e o primeiro Red Team (S5.4) ataca o Uzina antes de qualquer cliente.

---

## 6. Repositório e migração

* **Mesmo repositório GitHub.** Antes de começar: aplicar o Slice 51-0 (CI verde) na `main` e criar a tag `v1-final`, para o v1 continuar acessível e executável.
* **O v2 nasce numa branch `v2` com árvore limpa**, portando arquivos do v1 por cópia, com o commit indicando a origem (`portado de v1: packages/core/src/vault.ts`). Quando a Onda 1 estiver concluída, o v2 substitui a `main` (merge da branch `v2`), e o v1 fica na tag.
* **Documentação:** `docs/v1/` guarda os documentos do v1 que continuam como referência (spec v2.10, ADRs, auditorias). Os painéis de status do v2 começam do zero, com o formato do v1 enxuto.
* **Trabalho nas duas máquinas (decisão de desenho):**
  * **Branch por slice**, com commit e push ao fim de **toda** sessão de trabalho, mesmo com o slice incompleto.
  * **`docs/status/ONDE-ESTAMOS.md`**: arquivo curto atualizado ao fim de cada sessão (slice atual, último passo feito, próximo passo, decisões abertas, máquina onde o piloto roda). Junto com o `PROGRESS_LOG.md`, é o que o dono e os agentes leem primeiro na outra máquina.
  * **Ao começar numa máquina:** `git pull`, `pnpm install` e `uzina doctor`.
  * **Dados:** cada máquina tem seu Postgres. No desenvolvimento os dados são descartáveis e recriados por scripts de dados iguais nas duas. Quando o piloto começar, ele roda **numa máquina designada** até a Onda V, quando os dados migram para a VPS.
  * **Segredos:** `.env` e chave do cofre ficam fora do Git, um por máquina, com `.env.example` versionado.
  * **Cota compartilhada:** as assinaturas valem para as duas máquinas, com a mesma cota. Não deixar agentes rodando nas duas ao mesmo tempo; a coleta de uso de cada máquina mostra só o próprio uso, então o limite configurado é a referência.
  * **Computador do trabalho:** confirmar que é permitido usá-lo com as assinaturas pessoais e com código de clientes.
* **Processo de slice:** a skill `execute-slice` continua, com dois ajustes de DoD: (1) link para o **run verde do CI**; (2) o recurso precisa estar **ligado ao fluxo real** e demonstrado (nada que exista só em teste).

---

## 7. O que portar do v1

| Peça do v1 | Destino no v2 | Ação |
| :--- | :--- | :--- |
| `core/vault.ts`, `redact.ts`, `path-guard.ts` | `@uzina/core` | Portar como está (com as correções do 51-0) |
| `core/state-machine.ts` | `@uzina/core` | Portar o mecanismo; tabelas de transição novas |
| `core/stuck-detector.ts` | `@uzina/core` | Portar; alimentar com eventos normalizados dos runners |
| `core/test-auditor*.ts`, `diff.ts`, `migration-safety.ts`, `mutation-pbt.ts` | `@uzina/core` | Portar (Verify Gate) |
| `core/skills-loader.ts`, `skills-lock.ts` | `@uzina/recipes` | Adaptar para gerar contexto por CLI |
| `core/discovery.ts`, `brownfield.ts`, `strategy-router.ts` | `@uzina/core` | Portar na Onda 3 |
| `core/qmd.ts` (memória híbrida) | — | Adiar para a Onda 6 |
| `core/design-md.ts`, `prototypes.ts` (sanitização de HTML, tokens W3C, wireframe Mermaid da spec) | `@uzina/core` | Portar na Onda 3 (Estúdio de Protótipos) |
| `security-engine/dast-guard.ts`, `dast-passive.ts`, `native-scanners.ts` (slopsquatting, injeção de prompt) | `@uzina/security-engine` | Portar com o pacote (S0.3); `dast-guard` vira a base do bloqueio de rede do container de ataque |
| `security-engine` inteiro + `rules/` | `@uzina/security-engine` | Portar como está |
| `codebase-intel` inteiro | `@uzina/codebase-intel` | Portar na Onda 3 |
| `opencode-bridge/workspace.ts` (worktrees), `sanitizeChildEnv`, `assertSafeCommand` | `@uzina/workspaces`, `@uzina/runners` | Extrair |
| `opencode-bridge/docker-workspace.ts` (hardening) | `@uzina/workspaces` | Portar na Onda 5 (sandbox, S5.1) |
| `opencode-bridge/runner.ts`, `transport.ts`, `credential-proxy.ts` | — | Descartar (o modelo era API) |
| `contracts/*` | `@uzina/contracts` | Recorte: `clients`, `projects`, `deliverables`, `decisions`, `security*`, `execution`, `errors`, `health`, `enums` (revisados); descartar `acp-channels`, `advanced-factory`, `voice`, `mcp-config`, `handoffs-v2`, `role-tools` e similares |
| `db/schema/*` | `@uzina/db` | Recorte conforme a seção 5.12; migrações novas desde a `0000` |
| `mastra-runtime` (35 mil linhas) | — | **Não portar.** Consultar como referência: `two-stage-verifier.ts` e `stages/structured-handoffs.ts` (ideias do Verify Gate e handoffs), `executive-copilot.ts` (prompts do resumo executivo), `finops.ts` (cálculos) |
| `apps/web`: `cockpit-shell`, `command-palette`, `theme-toggle`, `markdown-prose`, `decision-risk-briefing-card`, `tool-trace-timeline`, `executive-cockpit`, `security-audit-console`, `finops-dashboard`, `login-form`, `globals.css` | `apps/web` | Portar e adaptar aos dados novos |
| `.uzina/DESIGN.md` (Warm Stone, OKLCH, anti-AI-slop) | `.uzina/DESIGN.md` | Manter como contrato visual |
| 17 skills de `packages/skills/` | `@uzina/recipes` | Manter; revisar uma a uma ao entrar numa receita |
| `.claude/`, `.agents/`, `AGENTS.md`, `CLAUDE.md` | raiz | Manter, atualizando para o v2 (sem regras de Mastra/PGlite de processo único) |
| `scripts/check-no-ee.mjs`, `audit-tests.mjs` | `scripts/` | Portar `audit-tests`; `check-no-ee` só se Mastra voltar |
| Testes do v1 | — | Não portar em massa; portar junto com cada peça os testes daquela peça |

---

## 8. Stack e decisões técnicas do v2

| Tema | Decisão | Motivo |
| :--- | :--- | :--- |
| Linguagem e monorepo | TypeScript strict, pnpm + Turborepo | Igual ao v1; domínio do dono e dos agentes |
| Painel | Next.js App Router, Tailwind v4, Radix, TanStack Query | Reaproveita componentes e o design system |
| Auth | Better Auth com **um** usuário administrador; 2FA obrigatório a partir da Onda V | Única pessoa usando; painel exposto à internet só na VPS |
| Banco | **Postgres sempre** (Docker Compose nas máquinas e na VPS); PGlite só em testes | Elimina o modo duplo e a regra de processo único do v1 |
| Ambiente | WSL2 nas duas máquinas do dono, mesmo Docker Compose da VPS | Paridade com a produção; fim dos problemas de caminho do Windows |
| Implantação (Onda V) | VPS Linux: Docker Compose (Postgres, web, Caddy) + worker em `systemd` (seção 5.13) | CLIs logados e atualizados como em qualquer servidor; HTTPS automático |
| ORM | Drizzle (`pg-core`) | Igual ao v1 |
| Fila e jobs | **pg-boss** | Postgres-only, retentativas com backoff, prioridade, dead letter; dispensa Redis. Graphile Worker é a alternativa se o spike mostrar problema |
| Tempo real no painel | SSE alimentado por `LISTEN/NOTIFY` do Postgres | Sem infraestrutura extra; o v1 já tinha SSE retomável |
| Orquestração de agentes | Código próprio no worker (máquina de estados + runners); **Mastra fora do núcleo** | Mastra foi escolhido para chamar modelos por API; com CLIs de assinatura, a orquestração é de processos e estado, não de LLM. Pode voltar pontualmente se houver ganho claro |
| Integração com CLIs | Modo sem interface oficial primeiro; ACP depois do spike | Estabilidade e termos de uso |
| Specs | OpenSpec no repositório do cliente | Leve, bom para brownfield, já tem skill no v1 |
| Observabilidade | Eventos no Postgres (fonte da linha do tempo); OpenTelemetry/Langfuse só se necessário | Evitar mais um sistema para manter |
| Testes | Vitest; PGlite em memória para integração de banco; Playwright para E2E | Igual ao v1 |
| CI | GitHub Actions rodando em `main`, `v2`, `feat/**`, `fix/**`, `chore/**` | Lição do 51-0 |

---

## 9. Referências: o que aprender de cada uma

| Referência | O que aprender | Como usar |
| :--- | :--- | :--- |
| **Google Stitch** (SDK e MCP oficiais) | Variações visuais rápidas; exporta HTML, imagens e `DESIGN.md` | Ferramenta MCP do `designer` no Estúdio |
| **Claude Design** (Anthropic Labs) | Protótipos interativos e apresentações por conversa, com entrega para o Claude Code | Uso manual do dono em propostas; resultado importado como protótipo |
| **Mobbin MCP / Refero MCP** | Bibliotecas de telas reais de produtos para o agente consultar antes de desenhar | Referências visuais do Estúdio (assinar uma depois de testar) |
| **ZAP, Nuclei, Schemathesis** | Varredura dinâmica, modelos de vulnerabilidades conhecidas, fuzzing guiado por OpenAPI | Camada 2 da Torre de Segurança |
| **Strix / Shannon / PentAGI / CAI** | Agentes de pentest com IA; Strix confirma cada falha com prova de conceito | Modelo para o papel `attacker`; Strix como motor opcional se houver orçamento de API |
| **OWASP ASVS 5.0 / Top 10:2025** | Requisitos de verificação por nível; cadeia de suprimentos no Top 10 | Lista de verificação antes do go-live |
| **promptfoo / garak** | Ataques a recursos de LLM (jailbreak, injeção, RAG) | Camada 4, quando o produto do cliente tiver IA |
| **Mastra Factory** | Etapas Intake → Triagem → Planejamento → Build → Review → Done, cada uma em modo manual ou automático; cartão de review por PR | Modelo para a máquina de estados da tarefa e para as marchas de autonomia; ler o template antes da Onda 1 |
| **OpenHands Agent Canvas** | Um painel para vários agentes (Claude Code, Codex, Gemini, ACP), servidores de agentes separados do painel | Validar a separação web/worker e o desenho dos runners |
| **Kandev / Vibora / Vibe Kanban** | UX de quadro com um worktree por tarefa, revisão humana e PR | Inspiração de UX do Modo Tech Lead (só olhar; Kandev é AGPL) |
| **ccusage / Claude Code Usage Monitor** | Leitura dos logs locais dos CLIs (os logs ficam onde os CLIs rodam: nas máquinas locais e, depois, na VPS); janela de 5h e teto semanal | Base do `@uzina/usage` (usar como dependência se a licença permitir, ou reimplementar a leitura) |
| **ACP (`@agentclientprotocol/sdk`)** | Protocolo padrão cliente↔agente, aprovações interativas | Evolução dos runners após o spike |
| **OpenSpec / GitHub Spec Kit / Kiro** | Specs versionadas, deltas, requisitos no formato EARS, hooks | OpenSpec como formato; EARS como estilo dos critérios de aceite |
| **Paperclip** (já citado no v1) | Reserva atômica de tarefa (`409 Conflict`) | Concorrência das tarefas |
| **Linear** | Clareza visual de estados, ciclos e roadmap | Referência de UX do Modo Dono |
| **Spec v2.10 do próprio Uzina** | Princípios (estado antes do agente, evidência antes da aprovação, brownfield seguro) | Continua sendo a constituição do produto |

---

## 10. Ondas e slices

Regras: **um slice por vez**, CI verde com link no dossiê, recurso ligado ao fluxo real e demonstrado. Cada onda termina com algo **usável**.

### Onda 0 — Fundação e provas
* **S0.0 — Fechar o v1:** concluir o Bloco A do Slice 51-0 (CI verde, incluindo o timeout do `slice6-cli`), merge na `main`, tag `v1-final`.
* **S0.1 — Spike dos executores (descartável):** no WSL2, logar Claude Code, Antigravity CLI e OpenCode (Go) e rodar cada um sem interface num repositório de teste. Repetir o login **dentro de um container sem navegador**, como será na VPS, porque é a maior incógnita do projeto e não pode aparecer só na Onda V. Medir: procedimento de login e renovação, formato dos eventos, uso informado, cancelamento, comportamento ao bater cota, permissões e diferenças entre os três. Testar também o caminho ACP (`agy acp` e o adaptador do Claude). Conferir nos termos do Google se a orquestração do `agy -p` com conta pessoal é permitida. **Saída:** relatório com a decisão "headless primeiro ou ACP direto", o mapeamento de eventos para `RunEvent` e o roteiro de login de cada CLI.
* **S0.2 — Esqueleto do v2:** branch `v2`, monorepo, Postgres via Docker Compose, `apps/web` + `apps/worker` vazios conversando pelo banco, CI verde desde o primeiro commit.
* **S0.3 — Portar a base:** `contracts` (recorte), `db` (schema núcleo), `core` (cofre, caminhos, redação, máquina de estados, auditor de testes), `security-engine`, com os testes de cada peça.
* **S0.4 — Casca do painel:** login de um usuário, layout com os dois modos, design system e componentes base portados.
* **S0.5 — Ambiente reproduzível nas duas máquinas:** WSL2, Docker Compose com o sistema inteiro, scripts de dados, `.env.example`, `uzina doctor` verde nas duas máquinas e a rotina de sessão (`ONDE-ESTAMOS.md`, commit e push ao fim de cada sessão). **Prova:** o mesmo slice começado numa máquina e terminado na outra, com o CI verde.

### Onda 1 — Primeiro ciclo de ponta a ponta (um agente)
* **S1.1 — Clientes, projetos e repositórios:** cadastro e vínculo de repositório local/GitHub; worktrees por tarefa (`@uzina/workspaces`).
* **S1.2 — Worker, fila e máquina de estados** de entrega e tarefa, com eventos e reserva atômica.
* **S1.3 — ClaudeRunner:** executar uma tarefa num worktree, stream de eventos normalizado, cancelamento e detector de travamento.
* **S1.4 — Verify Gate e Pacote de Evidências**, rodando com o usuário `uzina-gate` (build, testes, auditor de testes, Test Lock, lint, AppSec, portão de dependências novas).
* **S1.5 — Caixa de Decisões:** aprovar entrega com evidência, destravar tarefa; ao aprovar, abrir PR ou fazer merge local.
* **S1.6 — Quadro do Tech Lead e execução ao vivo.**
* **Marco 1:** uma tarefa real (num projeto interno, por exemplo o próprio Uzina) sai de "pendente" e chega a "concluída" com evidências e aprovação, tudo pelo painel local, acessado do navegador.

### Onda 2 — Vários agentes, cotas e custos
* **S2.1 — Executor do Antigravity** (`agy`).
* **S2.2 — Executor do OpenCode** com OpenCode Go.
* **S2.3 — Perfis de agente, coleta de uso e cotas** (eventos de stream, logs locais, endpoint do OpenCode Go e limites configurados), tela "Agentes e cotas" com estado dos logins.
* **S2.4 — Roteador por papel, perfil e cota**, com fallback e estado `aguardando_cota`.
* **S2.5 — Revisor independente** (outro agente e outra família de modelo) como passo obrigatório do Verify Gate.
* **S2.6 — Custo por projeto e cliente, orçamento e pausa automática.**
* **S2.7 — Banco de Provas de agentes:** um conjunto fixo de tarefas de referência (correção de bug, funcionalidade pequena, teste de caracterização, revisão de diff com defeito plantado) rodado em cada perfil. Compara taxa de aprovação no Verify Gate, achados do revisor, tempo e cota gasta. É como se decide se um CLI ou plano novo **vale a pena** e como ajustar a política de roteamento.

### Onda 3 — Método: specs, planos, brownfield e a receita SaaS
* **S3.1 — Descoberta e spec OpenSpec** (entrevista guiada pelo `planner`, decisão `aprovar_spec`).
* **S3.2 — Referências visuais e direção:** busca de referências (teste de Mobbin e Refero antes de assinar), `DESIGN.md` do projeto, moodboard, decisão `aprovar_direcao_visual`.
* **S3.3 — Protótipo navegável:** fluxos Mermaid, telas HTML com os componentes da receita, capturas do Playwright, decisão `aprovar_prototipo` (interna até a página de status existir).
* **S3.4 — Plano em entregas e tarefas** a partir da spec e do protótipo, com rastreabilidade tela ↔ requisito ↔ tarefa.
* **S3.5 — Trilha brownfield:** `codebase-intel` portado, diagnóstico e testes de caracterização antes de alterar.
* **S3.6 — Receita "SaaS web":** template, contexto por CLI, skills, passos do Estúdio, comandos de verificação e checklist.
* **Marco 2 — projeto-piloto completo** com escopo de cliente, entregue pelo sistema de ponta a ponta. Ainda não há cliente fechado (resposta do dono), então o piloto vem antes. O primeiro cliente real entra depois do Marco 2, e o critério de sucesso do v2 continua sendo entregá-lo pelo sistema.

### Onda 4 — Visão do dono e do cliente
* **S4.1 — Portfólio e saúde dos projetos.**
* **S4.2 — Roadmap e linha do tempo de entregas.**
* **S4.3 — Página de status por link:** andamento, protótipo com comentários e aprovação por tela, aprovação de entregas e relatório de segurança.
* **S4.4 — Resumo semanal para WhatsApp** (papel `writer`).
* **S4.5 — Financeiro de IA:** rateio das assinaturas, custo × contrato, margem.

### Onda V — Ida para a VPS (antes do primeiro cliente real)
* **SV.1 — Servidor e implantação:** VPS, Docker Compose (Postgres, web, Caddy com HTTPS no domínio da operação), worker em `systemd` com o usuário `uzina`, usuário `uzina-gate`, firewall e SSH só por chave.
* **SV.2 — Acesso seguro:** 2FA obrigatório, limite de tentativas, cookies seguros, `/s/*` como única área pública.
* **SV.3 — CLIs no servidor e operação:** logins sem navegador pelo roteiro do spike, validade dos logins no painel, backup diário com cópia fora da VPS e restauração testada, `uzina doctor` verde na VPS.
* **SV.4 — Virada:** migração dos dados do piloto para a VPS, ZAP passivo + Nuclei contra o painel sem achados altos, ensaio de uma entrega completa na VPS.
* **Marco 3 — primeiro cliente real operando pela VPS**, com a página de status acessível pela internet. A partir daqui, todo slice termina implantado e demonstrado na VPS.

### Onda 5 — Qualidade e segurança profundas
* **S5.1 — Sandbox Docker** (antecipado da Onda 6, hardening do v1): ambiente de teste efêmero por entrega e execução isolada do código dos agentes. Fecha o risco aceito de rodar sem sandbox.
* **S5.2 — AppSec completo no gate** (Semgrep/OpenGrep, Gitleaks, OSV, Trivy com cache offline), com triagem (decisão `triar_falha`).
* **S5.3 — Ataques automatizados por entrega:** ZAP, Nuclei, Schemathesis, cabeçalhos/TLS e testes de autorização entre usuários, contra o ambiente de teste.
* **S5.4 — Red Team com agente ofensivo:** papel `attacker`, container de ataque com escopo e rede bloqueada, prova de conceito obrigatória, falha confirmada vira teste de regressão. Primeiro alvo: o próprio Uzina.
* **S5.5 — Lista ASVS 5.0 e LGPD, e relatório de segurança da entrega** para o cliente.
* **S5.6 — QA visual:** Playwright, acessibilidade e comparação com as telas do protótipo aprovado.
* **S5.7 — Mutation testing e PBT seletivos** em módulos críticos.
* **S5.8 — Marchas de autonomia** por projeto (assistido, supervisionado, autônomo controlado).

### Onda 6 — Escala e expansão
* **S6.1 — Segunda máquina de execução** (opcional): workers em outra VPS quando a primeira saturar, consumindo a mesma fila.
* **S6.2 — Varredura contínua pós-go-live:** varreduras agendadas e alertas de dependências virando tarefas; base do plano mensal de manutenção e segurança.
* **S6.3 — Notificações** (Web Push do v1) para decisões e entregas.
* **S6.4 — Novas receitas:** site institucional, automação, app mobile.
* **S6.5 — Memória institucional** (QMD do v1) e lições aprendidas entre projetos.
* **S6.6 — Executor ACP genérico e aprovação interativa de ferramentas**, se não tiver entrado antes. A partir dele, CLIs novos compatíveis com ACP entram só com configuração e uma rodada do Banco de Provas.
* **S6.7 — Estúdio ampliado:** geração de imagens para moodboard, Penpot com MCP para design editável, e promptfoo para receitas com recursos de IA.

---

## 11. Riscos e como tratar

| Risco | Tratamento |
| :--- | :--- |
| Mudança de termos, de cobrança ou do próprio CLI (como a troca do Gemini CLI pelo Antigravity CLI em 2026) | Usar só os CLIs oficiais; adaptadores isolados por CLI; o roteador permite mudar de perfil; Banco de Provas para validar substitutos; tabela de preços equivalente pronta para virar custo real |
| Login dos CLIs num servidor sem navegador (expiração, falha de renovação) | Teste em container sem navegador já no spike (S0.1); roteiro validado; validade e estado de cada login no painel, com aviso antecipado; `uzina doctor` |
| Diferenças entre as duas máquinas, ou entre elas e a VPS | WSL2 e o mesmo Docker Compose em todos os lugares; `uzina doctor`; CI como juiz neutro |
| Perder o fio entre as máquinas (onde parou, o que falta) | Commit e push ao fim de toda sessão; `ONDE-ESTAMOS.md`; nada importante só na memória local do Claude Code |
| Ida para a VPS virar uma migração grande no fim | Onda V antes do primeiro cliente real, não depois de tudo; mesma composição desde a Onda 0; ensaio de entrega completa na SV.4 |
| VPS exposta na internet | Seção 5.13: 2FA, firewall, SSH por chave, `/s/*` como única área pública, backups fora da VPS |
| Cotas insuficientes para o volume de projetos | Coleta de uso desde a Onda 2; fila com prioridade por projeto; previsão de retomada |
| Formatos de evento dos CLIs mudando entre versões | Spike S0.1; parsers isolados por runner com testes de contrato (exemplos reais gravados); versão mínima validada pelo `uzina doctor` |
| Código dos agentes rodando sem sandbox na máquina onde estão os logins das assinaturas (local e, depois, VPS) (**risco aceito pelo dono**; fecha na S5.1, antecipada da Onda 6) | Desde a Onda 1: Verify Gate com o usuário `uzina-gate`, sem acesso aos logins nem ao cofre (seção 5.13); scripts de instalação de dependências bloqueados por padrão (`allowBuilds` do pnpm); ambiente dos processos limpo (`sanitizeChildEnv`); antes da S5.1, só projetos internos, o piloto e repositórios de origem conhecida. Repositório de terceiros de origem desconhecida (brownfield) espera o sandbox da S5.1 |
| Teste ofensivo atingir alvo errado ou produção | Escopo por projeto, rede do container de ataque bloqueada fora do escopo (`dast-guard`), produção só com `autorizar_teste_producao` |
| Protótipo bonito que não vira produto (promessa visual impossível) | Telas feitas com os componentes da receita; revisor e comparação visual contra o protótipo; mudança de escopo volta para a spec |
| Cota do Claude pequena para o volume | Roteamento coloca o volume no Antigravity e no OpenCode Go (seção 5.4); medição desde a S2.3; upgrade de plano ou novo perfil decidido com os números do Banco de Provas |
| Repetir o v1 (largura antes de profundidade) | Marcos 1, 2 e 3 bloqueiam as ondas seguintes; DoD exige recurso ligado ao fluxo e demonstrado |
| O dono virar gargalo de decisões | Pacotes de evidência decidíveis em menos de 1 minuto; aprovação em lote; marchas de autonomia na Onda 5 |

---

## 12. O que fica a cargo de quem constrói

* Nomes finais de tabelas e colunas, e o formato exato de `RunEvent` (depois do spike).
* Escolha final entre pg-boss e Graphile Worker se o spike de fila mostrar algum problema.
* Layout detalhado das telas, seguindo `.uzina/DESIGN.md` e as skills de UI.
* Quais componentes do v1 valem portar e quais é mais simples refazer, caso a caso.
* Comandos exatos de cada CLI e flags de permissão, conforme a versão instalada.

---

## 13. Registro de decisões

### Decididas pelo dono
* Caminho B: recomeçar enxuto aproveitando as peças do v1.
* Uso próprio: a ferramenta é da operação, com um único usuário (o dono, que também é o tech lead).
* Agentes pelas assinaturas, com controle de custos e espaço para novos CLIs quando valerem a pena.
* **Construir primeiro nas duas máquinas do dono**, com documentação e código versionados no GitHub, e **ir para a VPS Linux** (gerenciada pela web) antes do primeiro cliente real.
* Assinaturas: **Claude** (hoje Pro), **Google AI Pro** (pelo Antigravity CLI, já que o Gemini CLI deixou de atender esse plano) e **OpenCode Go**.
* Ainda não há cliente fechado: o **piloto vem antes** (Marco 2).
* **Risco aceito até o sandbox:** código dos agentes rodando sem sandbox na máquina com os logins, com as mitigações das seções 5.13 e 11. O sandbox foi antecipado para a S5.1.
* **Incorporar o Estúdio de Protótipos e a Torre de Segurança** (seções 5.14 e 5.15).

### Decididas por quem desenhou (para o dono conferir)
1. Painel e worker separados, comunicando-se só pelo Postgres (5.1).
2. Mastra fora do núcleo; orquestração própria no worker (8).
3. Executores começam pelo modo sem interface dos CLIs; ACP só depois do spike (5.3).
4. pg-boss como fila; Postgres sempre, PGlite só em testes (8).
5. OpenSpec como formato de spec (5.7).
6. Na VPS: Postgres, web e Caddy em Docker Compose; worker em `systemd` com usuário próprio, fora do Docker (5.13).
7. O dono aprova por **entrega**; tarefas que passam no gate e no revisor entram na branch da entrega sem decisão (5.6).
8. Repositórios dos clientes ficam no GitHub da operação (5.6).
9. "Entregue" = aprovada pelo cliente e publicada; deploy manual até uma onda futura (5.6).
10. Estado `ajustes_solicitados` para quando o cliente pede mudanças (5.6).
11. Aprovação pelo link vale como registro, sem disparar cobrança ou deploy (5.10).
12. Painel na própria VPS com 2FA obrigatório; `/s/*` como única área pública (5.10, 5.13).
13. `uzina.project.json` com os comandos do gate desde a Onda 1; Test Lock trava os testes existentes e, a partir da Onda 3, os testes escritos pelo `tester` (5.8).
14. Política inicial por papel: Claude constrói e planeja, Antigravity revisa e testa, OpenCode Go faz resumos e reforço (5.4).
15. OpenCode Go entra na Onda 2 (S2.2), com o uso extra pago desligado (5.4).
16. Mesmo repositório GitHub: tag `v1-final`, branch `v2`, merge na `main` após a Onda 1 (6).
17. Perfis de agente (CLI + conta + plano + limites), permitindo mais de uma conta do mesmo CLI (5.3).
18. Token do `claude setup-token` cifrado no cofre e injetado só no processo do `claude` (5.12, 5.13).
19. Verify Gate rodando com o usuário `uzina-gate`, sem acesso aos logins (5.13).
20. Banco de Provas (S2.7) como critério para adotar CLIs e planos novos (10).
21. Ida para a VPS como **Onda V**, entre as Ondas 4 e 5, antes do primeiro cliente real; o piloto do Marco 2 roda local (10).
22. VPS inicial de 4 vCPU e 8 GB, com 2 tarefas simultâneas (3).
23. Protótipo HTML feito com os componentes da receita como caminho principal; Stitch para variações; Claude Design só manual (5.14).
24. Assinatura de Mobbin ou Refero só depois de testar as duas na S3.2 (5.14).
25. Novos papéis `designer` e `attacker`; estado de entrega `prototipando` (5.4, 5.6).
26. Sandbox Docker antecipado para a S5.1 (10).
27. Red Team pelos CLIs de assinatura; Strix só com orçamento de API aprovado por projeto (5.15).
28. Ataques só no ambiente de teste; produção com autorização escrita do cliente (5.15).
29. ASVS 5.0 nível 1 para sistemas simples e nível 2 para SaaS com dados pessoais ou pagamentos (5.15).
30. O próprio Uzina é o primeiro alvo dos testes ofensivos (5.15).
31. WSL2 e o mesmo Docker Compose da VPS nas duas máquinas desde a Onda 0 (3, 8).
32. Rotina entre máquinas: branch por slice, push ao fim de toda sessão, `docs/status/ONDE-ESTAMOS.md` (6).
33. Dados descartáveis por scripts no desenvolvimento; piloto numa máquina designada até a Onda V (6).
34. Login dos CLIs testado em container sem navegador já no spike (S0.1).
35. 2FA, HTTPS, firewall e backups entram na Onda V, não na Onda 0 (5.13).
