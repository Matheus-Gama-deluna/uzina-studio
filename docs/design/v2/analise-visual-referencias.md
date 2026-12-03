# Análise visual de referências — Uzina v2

* **Data:** 2026-12-03
* **Status:** proposta para discussão. Ainda não incorporada ao desenho (seção 5.10 de [`2026-12-03-uzina-v2-design.md`](../../superpowers/specs/2026-12-03-uzina-v2-design.md)).
* **Protótipo:** [`prototipo-telas-v2.html`](prototipo-telas-v2.html). É um HTML estático: abra direto no navegador. Dados fictícios.
* **Segunda rodada:** [`jornada-de-uso.md`](jornada-de-uso.md) cobre o caminho completo (entrevista, raio-x de sistema existente, publicação e operação) e acrescenta 7 telas ao mesmo protótipo.

## 1. Objetivo

Antes de escrever código do painel, olhar como produtos parecidos organizam três coisas que o Uzina também precisa organizar:

1. **Trabalho de agentes:** fila, execução, revisão e aprovação.
2. **Visão de negócio:** portfólio de clientes, prazos e saúde dos projetos.
3. **Recursos:** cotas das assinaturas e custo.

Depois, decidir o que copiar, o que adaptar e o que evitar, e mostrar o resultado em telas navegáveis.

## 2. Referências analisadas

| Referência | O que é | O que vale olhar |
| :--- | :--- | :--- |
| **Linear** (issues, projetos, agentes) | Gestão de produto com agentes como membros do time | Painel lateral do agente na issue ("trabalhou por 10 s", arquivos, PR em rascunho); roadmap em linha do tempo com losangos de marco; atualização de projeto com saúde (*On track / At risk / Off track*) e aviso de desatualização; gráfico de tempo de ciclo por agente |
| **Mastra Factory** | Quadro de trabalho de agentes por etapa | Colunas Intake → Triage → Planning → Building → Review → Done; cada cartão tem tipo, chip de status e **um botão com a próxima ação** ("Approve plan", "Review", "Open session"); preview por mudança |
| **Conductor** | Vários agentes em paralelo, cada um no seu workspace | Três painéis: lista de workspaces \| conversa com chamadas de ferramenta recolhidas \| mudanças com +/− por arquivo, checks e "Ready to merge" |
| **OpenHands** | Agente de código com automações | Entrada "What do you want to build?"; automações fixadas com sparkline de atividade; modelos prontos (triagem, revisão de PR, varredura noturna de segurança) |
| **Vibe Kanban** | Kanban que dispara agentes de código | Lista por estado com id da tarefa; +/− por workspace; quebra em subtarefas; troca de agente (Claude, Codex, OpenCode) por tarefa; QA com servidor de dev |
| **Claude Code Usage Monitor** | Monitor de uso da assinatura no terminal | Barras de % por janela, tempo até reiniciar, taxa de consumo e **previsão** ("acaba às 09:45, reinicia às 05:00") |
| **Comentários da Vercel em previews** | Feedback no próprio preview | Comentário fixado no ponto exato da tela, em thread; aviso de "nova versão disponível" |

## 3. Padrões que se repetem

1. **O cartão diz o que fazer agora.** Mastra Factory e Vibe Kanban põem a próxima ação no próprio cartão. Assim, o dono não precisa abrir nada para saber o que o espera.
2. **Três painéis para acompanhar agentes:** lista, conversa/eventos e mudanças (Conductor, Vibe Kanban). Virou padrão de fato.
3. **As ferramentas aparecem recolhidas.** O log bruto fica atrás de um clique; na frente, só resumo e plano.
4. **Saúde do projeto como estado nomeado**, não como porcentagem (Linear), e com aviso quando a atualização está velha.
5. **Uso medido por previsão, não por número absoluto** (Usage Monitor): a pergunta útil é "quando acaba?".
6. **Feedback do cliente preso ao ponto da tela** (Vercel), não em mensagem solta.
7. **Agente como membro visível do time** (Linear, Vibe Kanban): quem fez, quanto tempo levou e qual modelo usou.

## 4. Como isso vira o Uzina

O painel tem **dois modos** no mesmo app, porque o dono é também o tech lead: **Dono** (negócio) e **Tech Lead** (operação). A página do cliente é uma terceira superfície, separada e clara.

| Tela do Uzina | Modo | Referência principal | Adaptação |
| :--- | :--- | :--- | :--- |
| **Portfólio** | Dono | Linear (atualizações de projeto) | Tabela de clientes com fase, saúde, próxima entrega e gasto de IA no mês; feed de atualizações com **"Copiar para WhatsApp"** e aviso quando a última atualização tem mais de 7 dias |
| **Roadmap de entregas** | Dono | Linear (timeline) | Entregas, e não tarefas, numa linha do tempo de meses, com losango no marco e linha de hoje |
| **Página do cliente (prévia)** | Dono → cliente | Vercel (comentários) + etapas | Tema claro, 5 etapas em linguagem de cliente, telas para aprovar com marcador de comentário, "Aprovar tela / Pedir ajuste". **Sem custos, branches, logs ou nomes de agentes** (barreira de domínio do v1) |
| **Quadro de tarefas** | Tech Lead | Mastra Factory + Vibe Kanban | Colunas com os estados reais do worker: Na fila → Executando → Verificando → Em revisão → **Aguardando você** → Concluídas; chip do agente e botão de próxima ação em cada cartão |
| **Execução ao vivo** | Tech Lead | Conductor | Três painéis: execuções \| eventos (plano, ferramentas recolhidas, aviso de Test Lock) \| mudanças +/− e verificação prévia |
| **Caixa de decisões** | Tech Lead | Linear (Inbox) + Factory ("Prepare approval") | Lista à esquerda; à direita, um cartão de decisão: o que se pede, risco, recomendação do agente, custo, evidências do Verify Gate e Aprovar / Pedir ajuste / Ver diff |
| **Agentes e cotas** | Tech Lead | Usage Monitor | Por perfil: validade do login, janela atual e semana em barras, previsão de esgotamento e fila; abaixo, a política de roteamento por papel |

A barra superior mostra sempre o uso das três assinaturas numa linha. Também há um atalho `Ctrl K` previsto.

## 5. O que fica de fora, e por quê

* **Cor em excesso.** As referências usam muita cor de status. Aqui vale a regra 90/10 do contrato visual: tela neutra, âmbar só no único CTA primário, e status sempre como **cor + ícone + rótulo**.
* **Cartões empilhados para tudo.** Portfólio, cotas e decisões são **tabelas e listas**; cartão só onde ele é o objeto (quadro, telas para aprovar).
* **Conversa como tela principal.** No Conductor e no OpenHands, o chat é o centro. No Uzina, o centro é a **entrega e a decisão**: o agente trabalha sozinho, e a conversa aparece só na execução ao vivo.
* **"What do you want to build?" na abertura.** O pedido nasce da spec do cliente (Onda 3), não de um prompt solto. A entrada livre pode existir, mas não é a página inicial.
* **Sparklines e gráficos decorativos.** Só entram quando respondem a uma pergunta ("quando acaba a cota?"). O gráfico de tempo de ciclo por agente fica para o Banco de Provas (S2.7), não para o painel diário.
* **Telas de marketing e gradientes**, proibidos pelo contrato visual.

## 6. Onde cada tela entra nas ondas

| Tela | Primeira versão | Observação |
| :--- | :--- | :--- |
| Casca com dois modos e navegação | S0.4 | Vazia, com os 5 estados de dados |
| Quadro de tarefas, Execução ao vivo | Onda 1 (S1.5–S1.6) | Marco 1: uma tarefa ponta a ponta no painel local |
| Caixa de decisões | Onda 1, aprovação por entrega | Evidências do Verify Gate obrigatórias no cartão |
| Agentes e cotas | S2.3 | A previsão depende do registro de uso da S2.3 |
| Portfólio, Roadmap | Onda 3–4 | Quando houver mais de um projeto real |
| Página do cliente | S4.3 | Etapa "Telas" ligada ao Estúdio de Protótipos (S3.3); etapa "Testes e segurança" ligada à Torre (Onda 5) |

## 7. Perguntas em aberto

1. **Comentário no ponto da tela:** construir (marcadores sobre a imagem da tela) ou aproveitar o comentário de uma ferramenta de protótipo (Penpot, Stitch). Decidir na S3.3.
2. **"Copiar para WhatsApp" basta**, ou vale integração de envio na Onda 6 (S6.3)?
3. **Mobile do dono:** a Caixa de decisões e o Portfólio precisam funcionar no celular desde a Onda 1? A proposta é que sim, só esses dois.
