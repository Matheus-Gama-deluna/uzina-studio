# Jornada de uso do Uzina v2: da ideia à operação

* **Data:** 2026-12-03
* **Status:** proposta para discussão, ainda fora do desenho ([`2026-12-03-uzina-v2-design.md`](../../superpowers/specs/2026-12-03-uzina-v2-design.md)).
* **Protótipo:** [`prototipo-telas-v2.html`](prototipo-telas-v2.html), grupo "Jornada de um projeto" da barra lateral (7 telas novas). Dados fictícios.
* **Complementa:** [`analise-visual-referencias.md`](analise-visual-referencias.md), a primeira rodada, focada nas telas de operação diária.

## 1. A jornada em uma frase

Um projeto entra **por uma ideia** (entrevista conversacional) ou **por um sistema que já existe** (raio-x do código e entrevista das lacunas). Os dois caminhos se juntam na spec e seguem por protótipo, plano, construção, aprovação e publicação. A **operação** do sistema no ar gera pedidos e alertas, e eles voltam como novas entregas, sem pular etapas.

```mermaid
flowchart LR
  I([Tenho uma ideia]) --> E[Entrevista]
  X([Sistema existente]) --> R[Raio-X do código] --> L[Entrevista das lacunas]
  E --> S[Spec OpenSpec]
  L --> S
  S -->|você aprova| P[Protótipo]
  P -->|cliente aprova as telas| PL[Plano]
  PL -->|você aprova| C[Construção + Verify Gate]
  C -->|você e o cliente aprovam| A[Entrega aprovada]
  A -->|você autoriza| PUB[Publicação]
  PUB --> O[Operação]
  O -.->|pedidos e alertas| S
```

Cada seta com rótulo é um ponto em que **uma pessoa decide**. O sistema nunca passa dali sozinho.

## 2. Começar por uma ideia: entrevista conversacional

**Tela:** "1 · Novo projeto" e "2a · Entrevista da ideia".

**Como funciona:**
1. **Três portas de entrada:** "Tenho uma ideia", "Já existe um sistema" ou "Já tenho um documento" (proposta comercial, PDF, prints ou a conversa do WhatsApp colada). O documento só encurta a entrevista: o planner monta a ficha e pergunta o que faltar.
2. **Quem participa:** só o dono (preparando a reunião), dono e cliente ao vivo (linguagem de cliente, sem jargão) ou **perguntas enviadas por link**. Nesse caso, o cliente responde pelo celular, na mesma página de status do projeto.
3. **Uma pergunta por vez, sempre com o porquê.** Cada pergunta diz o que a resposta muda no projeto ("buscar por modelo do carro exige uma tabela de compatibilidade"). Opções prontas quando cabem, e sempre resposta livre.
4. **"Não sei" não trava.** A resposta vira **suposição registrada** e aparece na spec para o cliente confirmar depois.
5. **Ficha do projeto ao lado, atualizada a cada resposta,** com cobertura por tema: problema, público, funcionalidades do MVP, fora do escopo, integrações, dados pessoais/LGPD, prazo e orçamento, referências visuais e suposições. Cada tema fica **claro, parcial ou faltando**.
6. **A entrevista termina pela cobertura, não por um número de perguntas.** "Gerar proposta de spec" só libera quando os itens essenciais estão claros (problema, público, MVP e fora do escopo).
7. **Nada toca em código antes da spec aprovada** (decisão `aprovar_spec`).

**Referências:**
- **Lovable** (modo plano): pergunta antes de propor e nem sempre termina em plano. [Docs](https://docs.lovable.dev/features/plan-mode) · [blog](https://lovable.dev/blog/chat-mode-and-questions)
- **Replit Agent** (Plan mode): conversa e lista de tarefas sem mexer no projeto até o "Build". [Docs](https://docs.replit.com/features/agent/plan-mode)
- **Spec Kit** (`/speckit.clarify`): verificação de ambiguidade por categorias (claro, parcial, faltando), com até 5 perguntas e respostas gravadas na spec. [Template](https://raw.githubusercontent.com/github/spec-kit/main/templates/commands/clarify.md)
- **Kiro:** requisitos, desenho e tarefas, com portões de aprovação entre eles. [Docs](https://kiro.dev/docs/specs/)

**O que já existe no desenho:** S3.1 (descoberta e spec com o `planner`, skill `discovery-interview` do v1). **Novo:** as três portas de entrada, o modo "perguntas por link" para o cliente, a ficha com cobertura e as suposições registradas.

## 3. Começar por um sistema existente: raio-x e entrevista das lacunas

**Tela:** "2b · Raio-X de sistema".

**Como funciona:**
1. **Conectar o repositório** (GitHub com acesso de leitura, ou um arquivo compactado). Repositório de origem desconhecida **só roda no sandbox** (S5.1). Antes dele, a análise é só leitura, sem build nem testes.
2. **O raio-x automático** junta quatro leituras:
   - **Stack e tamanho:** linguagem, framework, banco, linhas e módulos.
   - **Mapa do sistema:** cada módulo com o que faz e em que estado está (completo, lento, pela metade, só a tela, inseguro), mais uma **wiki gerada** com diagrama e glossário.
   - **Onde parou** (arqueologia pelo Git): último commit, branches abandonadas e quanto de cada uma está pronto, TODO/FIXME, migrações sem uso, README que não funciona.
   - **Riscos:** segredos no histórico, criptografia fraca, dependências com falha conhecida, se o build se reproduz.
3. **Como continuar:** proposta de entregas, sempre começando pela **E0 "Rede de segurança"** (testes de caracterização das partes críticas, build reproduzível, segredos trocados). Ela é obrigatória antes de qualquer mudança, um princípio do v1.
4. **Entrevista das lacunas:** perguntas geradas a partir do raio-x ("A NFC-e ainda é prioridade? A branch está 60% pronta."). É o mesmo motor da seção 2, que já começa com a ficha meio preenchida.
5. **Saem duas specs:** a do **estado atual** (o que o sistema faz hoje, como referência) e a de **mudanças** (deltas do OpenSpec).
6. **O relatório do raio-x também vende:** em PDF, em linguagem de cliente, ele serve de diagnóstico pago ou de base para a proposta comercial.

**Referências:**
- **DeepWiki** (Devin): indexa o repositório e gera uma wiki com diagramas de arquitetura, links para o código e resumos. Um arquivo no repositório controla as páginas. [Docs](https://docs.devin.ai/work-with-devin/deepwiki)

**O que já existe no desenho:** S3.5 (trilha brownfield com `codebase-intel`, `brownfield-archaeology` e testes de caracterização) e o risco aceito de só aceitar repositórios de terceiros depois da S5.1. **Novo:** a tela de raio-x, o "onde parou", a E0 obrigatória como entrega e o relatório para o cliente.

## 4. Publicação

**Tela:** "4 · Publicação".

**Como funciona:**
1. **Três ambientes por projeto:**
   - **preview** por branch de entrega, que some ao mesclar;
   - **homologação**, onde o cliente testa;
   - **produção**.
2. **Checklist de go-live** em três grupos:
   - **qualidade:** Verify Gate da versão, aprovação do cliente na homologação, comparação com o protótipo, migrações reversíveis;
   - **segurança:** ataques automatizados, Red Team, ASVS, LGPD, segredos no cofre;
   - **operação:** backup com restauração testada, monitor de disponibilidade, captura de erros, plano de volta, DNS.
   Um item que não rodou aparece como "não rodou", nunca como ok, e um risco aceito aparece como aceito.
3. **"Publicar em produção" vira a decisão `autorizar_publicacao`.** Também dá para agendar fora do horário de movimento.
4. **Histórico com volta em um clique** e volta automática quando o teste de saúde falha depois de publicar.
5. **Notas da versão em linguagem de cliente,** escritas pelo papel `writer`, vão para a página de status.

**Ferramenta (proposta):** o Uzina **não constrói um sistema de deploy**. Ele comanda, pela API, um painel de publicação auto-hospedado instalado no servidor (da operação ou do cliente). Os dois candidatos são **Coolify** (Apache-2.0, mais integrações e previews por branch) e **Dokploy** (mais leve). Os dois rodam Docker Compose, fazem backup de banco e têm API. Decidir num spike, testando os dois na mesma VPS. [Comparação do Coolify](https://coolify.io/compare/coolify-vs-dokploy) · [comparação independente](https://getdeploying.com/guides/coolify-vs-dokploy)

**O que muda no desenho:** hoje (seção 5.6), "o deploy é feito pelo dono fora do sistema" até uma onda futura. **Proposta:** antecipar a **publicação assistida** para a Onda V (um novo **SV.5**, depois da VPS pronta), porque o primeiro cliente real (Marco 3) já precisa de homologação, plano de volta e checklist. Publicar sozinho, sem a decisão do dono, continua fora.

## 5. Operação: depois que está no ar

**Tela:** "5 · Operação".

**Como funciona:**
1. **Visão de todos os sistemas no ar:**
   - disponibilidade dos últimos 30 dias em barras por dia;
   - tempo de resposta e erros nas últimas 24 h;
   - última publicação;
   - validade do certificado e situação do backup.
2. **Cada sinal vira tarefa, investigação e decisão.** Um erro novo depois de uma publicação abre uma tarefa. Um agente investiga a causa provável e prepara a correção com testes, que segue o caminho normal (Verify Gate, revisor, decisão). Quando a correção demora, a tela oferece **voltar para a versão anterior**.
3. **Alertas de dependência** (OSV) e **varreduras de segurança agendadas** viram tarefas automáticas, como já previsto na S6.2.
4. **Relatório mensal ao cliente:** disponibilidade, atualizações publicadas, incidentes, segurança e pedidos de mudança. Gerado pelo `writer`, revisado pelo dono, copiado para o WhatsApp ou enviado em PDF. É a base do **plano mensal de manutenção** (receita recorrente).
5. **Pedidos do cliente** entram pela página de status e viram uma nova entrega, que passa por spec curta, decisão e construção. É a seta pontilhada do mapa.

**Ferramentas (proposta):** o Uzina **lê de ferramentas próprias** em vez de refazer monitoramento:
- **Uptime Kuma** para disponibilidade (auto-hospedado, HTTP/TCP/DNS/ping, página de status). [Docs](https://uptimekuma.org/)
- **Sentry** (serviço) ou **GlitchTip** (código aberto, compatível com o SDK do Sentry) para erros. O Seer, da Sentry, mostra o padrão de causa raiz, solução e PR em rascunho, **parando no PR para o humano aprovar**, e já entrega o contexto a agentes como o Claude Code. [Docs do Seer](https://docs.sentry.io/product/ai-in-sentry/seer/issue-fix)
- **Métricas do servidor** pelo próprio Coolify ou Dokploy.
- **Railway** é a referência visual de métricas com **marcadores de publicação no gráfico**, para ver qual versão causou o pico. [Docs](https://docs.railway.com/observability)

**O que muda no desenho:** a S6.2 já cobre varreduras contínuas e alertas de dependências. **Proposta:** ampliar para **S6.2 Operação**, com monitor de disponibilidade, captura de erros, alerta que vira tarefa com investigação, volta de versão e relatório mensal. A página do cliente ganha a fase "No ar" (disponibilidade e pedidos de mudança).

## 6. Melhorias visuais desta rodada

* **Status com forma, além da cor:** o ponto colorido virou um ícone por estado (visto para ok, triângulo para atenção, X para erro, meio círculo para em andamento, círculo vazio para pendente), cumprindo a regra cor + ícone + rótulo do contrato visual.
* **Ciclo de vida no topo do projeto:** as 7 fases com data e a fase atual destacada. É a resposta a "onde estamos" de cada projeto.
* **Diário do projeto:** a linha do tempo de eventos que importam ao dono, vinda da tabela `events`.
* **Paleta de comandos (Ctrl K):** ações, projetos e telas num só lugar.
* **Mapa da jornada:** tela com o fluxo inteiro e a tabela "quem faz o quê", para o dono e para explicar o processo ao cliente.

## 7. Encaixe nas ondas (proposta)

| Item | Onde | Observação |
| :--- | :--- | :--- |
| Novo projeto com três portas, entrevista com ficha e cobertura | S3.1 ampliado | Modo "perguntas por link" depende da página de status (S4.3) |
| Raio-X, "onde parou", E0 obrigatória, relatório ao cliente | S3.5 ampliado | Repositório de terceiros só depois da S5.1 |
| Projeto com ciclo de vida e diário | S4.1 | A tabela `events` já existe desde a Onda 1 |
| Paleta de comandos | S0.4 (casca) | Barata no começo, cara de encaixar depois |
| Publicação assistida (ambientes, checklist, volta, notas) | **SV.5 (novo)** | Depende da escolha entre Coolify e Dokploy |
| Operação (monitor, erros, alerta vira tarefa, relatório mensal) | S6.2 ampliado | Pode subir para logo depois do Marco 3 se houver plano de manutenção vendido |

## 8. Decisões para o dono

1. **Antecipar a publicação assistida para a Onda V (SV.5)**, em vez de deixar o deploy manual até uma onda futura?
2. **Coolify ou Dokploy:** testar os dois num spike, ou já escolher o Coolify pela licença e pelos previews por branch?
3. **Erros: Sentry (serviço, plano grátis) ou GlitchTip (auto-hospedado)** nos sistemas dos clientes?
4. **Entrevista por link para o cliente:** vale construir logo na Onda 3 ou fica para depois da página de status (S4.3)?
5. **Raio-x como produto pago** (diagnóstico de sistema legado): entra na oferta comercial?
