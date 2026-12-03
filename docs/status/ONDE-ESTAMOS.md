# Onde estamos — Uzina Studio

> Arquivo curto, atualizado **ao fim de toda sessão de trabalho**, em qualquer máquina. É a primeira coisa a ler (dono e agentes) ao retomar. A memória do Claude Code é de cada máquina; o que importa fica aqui e nos documentos citados.

* **Última atualização:** 2026-12-03, no computador do trabalho
* **Branch de trabalho:** `docs/uzina-v2-desenho` (criada a partir de `fix/slice-51-0-ci-estabilizacao`, então contém também as correções do Slice 51-0)
* **Máquina onde o piloto roda:** nenhuma ainda (o piloto só começa no Marco 2)

---

## 1. Decisão de rumo

Depois da reavaliação do v1 (Slices 0–50), o dono escolheu o **caminho B: recomeçar enxuto como Uzina v2, aproveitando as peças independentes do v1**. O v1 foi desenhado para chamar modelos por API (Mastra + OpenCode SDK); o v2 orquestra os agentes **pelas assinaturas**, através dos CLIs oficiais.

Resumo do v2 (detalhes no desenho):
* **Para quê:** ferramenta interna da operação do dono (software house, clientes no Brasil, foco na Baixada Fluminense; web e SaaS primeiro). Um único usuário, que é dono e tech lead. Os agentes são a equipe.
* **Agentes:** Claude Code (assinatura Claude, hoje Pro), **Antigravity CLI** (Google AI Pro; o Gemini CLI deixou de atender esse plano em 18/06/2026) e OpenCode com **OpenCode Go**. Outros CLIs entram depois do Banco de Provas.
* **Arquitetura:** painel Next.js + worker Node separados, comunicando-se só pelo Postgres; fila pg-boss; Verify Gate rodado pelo sistema, nunca pelo agente; o dono aprova por **entrega**, não por tarefa.
* **Método:** spec OpenSpec → **Estúdio de Protótipos** (referências, direção visual, telas navegáveis, aprovação do cliente) → plano → construção → **Torre de Segurança** (análise estática, ataques automatizados, Red Team com agente ofensivo, ASVS/LGPD).
* **Onde roda:** construção **nas duas máquinas do dono** (trabalho e casa), em **WSL2 + o mesmo Docker Compose** da produção, com o GitHub como fonte única. **Ida para a VPS Linux na Onda V**, antes do primeiro cliente real.

## 2. Documentos

| Documento | Para quê |
| :--- | :--- |
| [`docs/superpowers/specs/2026-12-03-uzina-v2-design.md`](../superpowers/specs/2026-12-03-uzina-v2-design.md) | **Desenho do Uzina v2**: objetivos, arquitetura, o que portar do v1, ondas e slices, riscos e registro de 35 decisões (seção 13) |
| [`docs/superpowers/specs/2026-12-03-uzina-v2-prototipacao-e-seguranca.md`](../superpowers/specs/2026-12-03-uzina-v2-prototipacao-e-seguranca.md) | Pesquisa de ferramentas de prototipação e segurança ofensiva, com fontes |
| [`docs/design/v2/analise-visual-referencias.md`](../design/v2/analise-visual-referencias.md) + [`prototipo-telas-v2.html`](../design/v2/prototipo-telas-v2.html) | Análise visual de produtos parecidos (Linear, Mastra Factory, Conductor, OpenHands, Vibe Kanban, Usage Monitor, Vercel) e protótipo navegável de 14 telas do painel. Proposta, ainda fora do desenho |
| [`docs/design/v2/jornada-de-uso.md`](../design/v2/jornada-de-uso.md) | Jornada completa: entrevista da ideia, raio-x de sistema existente, publicação e operação, com 5 decisões abertas para o dono. Proposta, ainda fora do desenho |
| [`docs/slices/slice-51-0-estabilizacao-ci-integracao-waves.md`](../slices/slice-51-0-estabilizacao-ci-integracao-waves.md) | Diagnóstico do v1 e correções do CI (vira o S0.0 do v2) |

## 3. Estado atual

* **Desenho do v2:** escrito, revisado por um revisor independente e ajustado com as respostas do dono. **Falta a aprovação formal** para gerar o plano de implementação.
* **Slice 51-0 (v1):** correções do Bloco A feitas e enviadas (install do pnpm 12, Test Lock independente de SO, raiz com alias, `release.yml` válido, CI rodando em `fix/**` e `chore/**`). **Pendente:** o CI ainda falha em `apps/cli/tests/slice6-cli.test.ts:48` (timeout de 5 s no Linux). Depois dele, confirmar que o resto da suíte passa no Linux.
* **Nada do v2 foi implementado ainda.**

## 4. Próximos passos, em ordem

1. **Aprovar o desenho do v2** (ou pedir ajustes). Conferir as decisões da seção 13 do desenho.
2. **Gerar o plano de implementação da Onda 0** a partir do desenho (skill `superpowers:writing-plans`).
3. **S0.0 — Fechar o v1:** corrigir o timeout do `slice6-cli` no CI, CI verde, merge na `main`, tag `v1-final`.
4. **S0.1 — Spike dos executores** no WSL2, incluindo o login de cada CLI dentro de um container sem navegador.
5. **S0.2 a S0.5:** esqueleto do v2 na branch `v2`, portar a base, casca do painel, ambiente reproduzível nas duas máquinas.

## 5. Decisões abertas (podem esperar)

* Assinar Mobbin ou Refero para referências visuais: decidir depois de testar as duas (S3.2).
* Pagar API por projeto para usar o Strix no Red Team: só se houver orçamento (S5.4).
* Confirmar que o computador do trabalho pode ser usado com as assinaturas pessoais e com código de clientes.

## 6. Rotina entre as máquinas

* **Ao começar:** `git pull`, ler este arquivo, `pnpm install` (e `uzina doctor` quando existir).
* **Ao terminar:** atualizar este arquivo, commit e push, **mesmo com o slice incompleto**.
* `.env` e chave do cofre ficam fora do Git, um por máquina (usar `.env.example`).
* As assinaturas são as mesmas nas duas máquinas: não deixar agentes rodando nas duas ao mesmo tempo.
* No Windows, trabalhar com o repositório **dentro do WSL2** (caminho Linux), não em pasta do Windows.

## 7. Como retomar com o Claude Code na outra máquina

Abrir o Claude Code na pasta do repositório (dentro do WSL2), na branch `docs/uzina-v2-desenho`, e pedir algo como:

> Leia `docs/status/ONDE-ESTAMOS.md` e o desenho `docs/superpowers/specs/2026-12-03-uzina-v2-design.md`. Estamos no Uzina v2, caminho B. Quero revisar e aprovar o desenho e depois gerar o plano de implementação da Onda 0.

Observação: `AGENTS.md`, `CLAUDE.md` e `ROADMAP_STATUS.md` ainda descrevem as regras e o roadmap do **v1** (Mastra, PGlite, Slice 51). Valem para mexer no v1 (S0.0). Para o v2, o desenho manda; esses arquivos serão reescritos na S0.2.
