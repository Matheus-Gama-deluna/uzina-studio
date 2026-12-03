# Pesquisa — Prototipação antes do código e segurança ofensiva depois do código (Uzina v2)

* **Data:** 2026-12-03
* **Status:** incorporada ao desenho `2026-12-03-uzina-v2-design.md` (seções 5.14 e 5.15, Ondas 3 a 6); este arquivo guarda a pesquisa e as fontes
* **Pergunta do dono:** como melhorar o fluxo com (1) prototipação antes de implementar (telas, imagens, referências visuais) e (2) testes de segurança depois da codificação, inclusive ofensivos, para evitar riscos futuros.

---

## Parte 1 — Prototipação antes do código

### 1.1 O que existe no mercado (dezembro de 2026)

| Ferramenta | O que faz | Encaixe no Uzina v2 |
| :--- | :--- | :--- |
| **Agente CLI gerando HTML/Tailwind na stack da receita** | Claude Code ou Antigravity escrevem as telas como páginas HTML reais, com os componentes da receita (shadcn/Tailwind) | **Caminho principal.** Roda pelas assinaturas, sem ferramenta nova. O protótipo usa os mesmos componentes do produto final, então muito dele é reaproveitado no código |
| **Playwright** (já usado no v1) | Abre o protótipo e tira capturas em vários tamanhos de tela | Transforma o protótipo em **imagens** para o cliente e serve de referência para comparar com a implementação depois |
| **Google Stitch** | Gera telas a partir de texto; SDK oficial (`google-labs-code/stitch-sdk`) com servidor MCP e chave de API criada no próprio Stitch; exporta HTML, imagens e `DESIGN.md` | **Exploração rápida de variações visuais.** Entra como ferramenta MCP para os agentes. O v1 já tinha integração com Stitch |
| **Claude Design** (Anthropic Labs, abril de 2026) | Protótipos interativos, sistemas de design e apresentações a partir de conversa, arquivos ou código; entrega para o Claude Code; incluído no Claude Pro (prévia) | **Uso manual pelo dono**, para propostas e apresentações importantes. Não dá para comandar pela fábrica, mas o resultado pode ser importado como protótipo |
| **Mobbin MCP** / **Refero MCP** | Bibliotecas de telas reais de produtos (Mobbin: cerca de 620 mil telas, MCP remoto só de leitura, planos Pro/Team; Refero: cerca de 125 mil telas e 8 mil fluxos, com regras de estilo para agentes) | **Referências visuais antes do código.** O agente busca como produtos reais resolvem a mesma tela (login, checkout, painel) e justifica as escolhas. Assinatura paga: adotar uma das duas depois de testar |
| **Geração de imagem (Nano Banana / Gemini)** | Imagens de conceito, ilustrações, moodboards; o Google mostra o Antigravity gerando e iterando mockups | **Moodboard e imagens de marca**, não telas finais (imagem gerada erra textos e não vira código). Disponibilidade pelo `agy` sem interface precisa ser confirmada no spike |
| **Penpot** (código aberto, auto-hospedável) + MCP oficial | Ferramenta de design editável, alternativa aberta ao Figma, com servidor MCP ainda limitado | **Opcional, mais tarde**, se algum cliente pedir arquivo de design editável |
| **Mermaid / Excalidraw** | Fluxos de usuário e wireframes de baixa fidelidade | Fluxos gerados a partir da spec; o v1 já gera wireframe Mermaid da spec |

### 1.2 Peças do v1 que entram aqui
* `core/prototypes.ts`: sanitização do HTML do protótipo (limite de tamanho), extração de tokens de design no formato W3C, **wireframe Mermaid gerado a partir da spec** e escrita dos tokens no `DESIGN.md`.
* `core/design-md.ts`: gera o contrato visual `DESIGN.md` de cada projeto.
* Tabelas `design_prototypes` e `design_assets`, decisões `visual_approve`/`prototype_approve`, skills `cockpit-ui-craft` e `ui-visual-qa-critic` (regras anti "cara de IA").

### 1.3 Fluxo proposto: o Estúdio de Protótipos

Entra entre a spec aprovada e o plano de tarefas, subindo a fidelidade em degraus. Cada degrau pode ser pulado quando o projeto não precisa (uma API sem tela pula tudo).

```text
Spec aprovada
  → 1. Referências   agente busca telas reais (Mobbin/Refero) + marca do cliente
                     → página de referências com o porquê de cada uma
  → 2. Direção       DESIGN.md do projeto (cores, tipografia, espaçamento, tom)
                     + moodboard; 2 ou 3 direções quando o cliente não tem marca
  → 3. Fluxos        fluxos de usuário em Mermaid, gerados da spec
  → 4. Telas         protótipo HTML navegável na stack da receita
                     (variações rápidas pelo Stitch quando fizer sentido)
  → 5. Imagens       capturas do Playwright em celular, tablet e desktop
  → 6. Aprovação     cliente vê e comenta tela por tela na página de status;
                     decisão aprovar_prototipo
  → Plano de tarefas, com cada tela ligada aos requisitos da spec
```

Depois da aprovação, o protótipo vira **contrato visual**:
* O `DESIGN.md` e os tokens passam a valer para os agentes que constroem.
* As capturas aprovadas viram a **referência de comparação visual** no Verify Gate (S5.6): a tela implementada é comparada com a tela aprovada, e uma diferença grande vira achado.
* O revisor confere se o que foi construído bate com o protótipo e a spec.

Valor comercial: o cliente vê e aprova as telas **antes** de pagar a construção, e isso reduz retrabalho e conflito de expectativa. É também um produto vendável por si: um "protótipo navegável em X dias".

---

## Parte 2 — Segurança depois do código, inclusive ofensiva

### 2.1 Referências e ferramentas

| Camada | Ferramentas (código aberto, salvo indicação) | Observações |
| :--- | :--- | :--- |
| **Padrões** | **OWASP ASVS 5.0** (maio de 2025), **OWASP Top 10:2025** (entraram "falhas na cadeia de suprimentos" e "tratamento incorreto de condições excepcionais"), WSTG | O ASVS vira a lista de verificação por nível; o Top 10 orienta as prioridades |
| **Análise estática e dependências** | Semgrep/OpenGrep, Gitleaks, OSV-Scanner, Trivy, Syft (SBOM) | Já no `security-engine` do v1 |
| **Pacotes inventados por IA** ("slopsquatting") | Verificação no registro (idade, downloads, mantenedores), OSV, heurística de nomes parecidos | Risco real com agentes: em um estudo, cerca de 20% dos pacotes sugeridos não existiam, e os nomes inventados se repetem, o que permite que atacantes os registrem. **O v1 já tem `scanSlopsquattingNative`** |
| **Varredura dinâmica (DAST)** | **ZAP** (varredura de API a partir do OpenAPI), **Nuclei** (modelos de vulnerabilidades conhecidas, saída SARIF), testssl.sh e checagem de cabeçalhos | Roda contra um **ambiente de teste**, nunca contra produção sem autorização. O v1 já tem varredura passiva e proteção contra alvos internos (`dast-guard.ts`) |
| **Fuzzing de API** | **Schemathesis** (gera ataques a partir do OpenAPI) | Encaixa bem porque o Uzina é "contratos primeiro" (Zod → OpenAPI) |
| **Agentes de pentest com IA** | **Strix** (Apache-2.0; agentes que confirmam cada falha com prova de conceito; roda em Docker e no CI), **Shannon** (AGPL-3.0; caixa-branca, usa o código), **PentAGI** (MIT; multiagente com 20+ ferramentas em sandbox, configuração pesada), **CAI** | Strix e CAI tiveram os melhores resultados em teste prático. **Mas o Strix exige chave de API de modelo** (cobrança por uso), o que contraria o modelo de assinaturas |
| **Produtos com IA** (quando o cliente tiver chatbot ou recursos de LLM) | **promptfoo** (MIT, mais de 50 tipos de ataque: jailbreak, injeção, envenenamento de RAG), **garak** (NVIDIA) | Só para receitas com recursos de IA. O v1 já tem `scanAgenticPromptInjectionNative` |

### 2.2 Proposta: a Torre de Segurança, em camadas

**Camada 1 — Em toda tarefa (Verify Gate, já previsto):** SAST, segredos, dependências vulneráveis, segurança de migrações, mais um **portão de dependências novas**. Todo pacote que o agente acrescenta passa por: existe no registro, idade mínima, volume de downloads, nome parecido com pacote famoso, vulnerabilidades no OSV. Pacote suspeito vira decisão; não entra sozinho.

**Camada 2 — Em toda entrega, contra um ambiente de teste efêmero:** o worker sobe o projeto num container isolado com dados de teste (dois usuários e, se houver, duas organizações) e roda:
* ZAP (API e varredura autenticada) + Nuclei + cabeçalhos e TLS;
* Schemathesis contra o OpenAPI gerado dos contratos;
* **testes de autorização entre usuários** (o usuário A tenta ler ou alterar dados do usuário B: as falhas BOLA/IDOR, as mais comuns e graves em SaaS).

**Camada 3 — Red Team com agente ofensivo (marcos e antes de ir para produção):** um novo papel, `attacker`, rodado por um CLI de assinatura (Claude Code ou Antigravity) dentro de um **container de ataque isolado** com as ferramentas (Nuclei, ZAP, sqlmap, ffuf, httpx). Ele conhece o código (caixa-branca) e ataca o ambiente de teste (caixa-preta), procurando o que scanners não acham: falhas de lógica de negócio, quebra de autenticação, escalada de privilégio, injeções, SSRF e abuso de limites.
* **Toda falha precisa de prova de conceito reproduzível** (script). Sem prova, vira "suspeita", não "falha".
* **Toda falha confirmada vira teste de regressão travado** no projeto, para nunca voltar.
* O Strix pode entrar como motor especializado, **se o dono aceitar pagar API** por projeto (um custo que dá para repassar ao cliente no pacote de segurança).

**Camada 4 — Produtos com IA:** promptfoo contra os recursos de LLM do produto do cliente.

**Camada 5 — Antes de ir para produção:** lista de verificação do **ASVS 5.0** (nível 1 para sites e sistemas simples, nível 2 para SaaS com dados pessoais ou pagamentos) e itens de **LGPD** (mapa de dados pessoais, base legal, consentimento, retenção, canal do titular, plano de incidente). Resultado: um **relatório de segurança da entrega** em linguagem de cliente, publicado na página de status. É diferencial de venda.

**Camada 6 — Depois do go-live (serviço recorrente):** varreduras agendadas (Nuclei/ZAP passivo semanal no site publicado) e alertas de novas vulnerabilidades nas dependências viram tarefas automáticas. Isso sustenta um **plano de manutenção e segurança mensal**, que é receita recorrente para a operação.

**O próprio Uzina também é alvo:** a VPS fica exposta na internet, então a Camada 2 roda contra o painel desde a implantação (S0.5), e o primeiro alvo do Red Team (Camada 3) é o próprio Uzina, antes de qualquer cliente.

### 2.3 Regras para o ofensivo não virar problema
* **Escopo autorizado por projeto:** lista de hosts permitidos (só o ambiente de teste). O container de ataque tem a rede bloqueada para todo o resto, reaproveitando a lógica do `dast-guard.ts` (bloqueia IPs internos e de metadados de nuvem).
* **Produção só com autorização escrita do cliente**, registrada como decisão, com janela de horário e sem ataques destrutivos.
* Achados de segurança são **dados sensíveis**: ficam cifrados, e a página do cliente mostra só o resumo.
* O uso de agentes de IA para teste de segurança **autorizado** é permitido pelas políticas de uso dos fornecedores. Atacar alvo de terceiros sem autorização não é, e a lista de escopo existe para impedir isso.

### 2.4 Dependência que muda a ordem das ondas
As Camadas 2 e 3 precisam de **containers isolados** (ambiente de teste efêmero e container de ataque). Isso exige o sandbox Docker que estava na S6.2. **Proposta: antecipar o sandbox para o começo da Onda 5.** Com isso, o risco que você aceitou até a Onda 6 (código dos agentes sem sandbox) também fecha mais cedo.

---

## Parte 3 — Mudanças propostas no desenho

**Onda 3 (método)** — a receita vira S3.6:
* S3.1 Descoberta e spec OpenSpec (igual).
* **S3.2 Referências visuais e direção:** busca de referências (Mobbin ou Refero, depois de um teste), `DESIGN.md` do projeto, moodboard.
* **S3.3 Protótipo navegável:** fluxos Mermaid, telas HTML na stack da receita, capturas do Playwright, decisão `aprovar_prototipo` (interna até a página de status existir).
* S3.4 Plano em entregas e tarefas, com tela ↔ requisito ↔ tarefa.
* S3.5 Trilha brownfield (igual).
* S3.6 Receita "SaaS web" (igual, agora com os passos de protótipo).

**Onda 4 (visão do dono e do cliente):** a página de status (S4.3) passa a mostrar o protótipo, com comentários e aprovação **por tela**.

**Onda 5 (qualidade e segurança)**, reordenada:
* **S5.1 Sandbox Docker** (antecipado da S6.2): ambiente de teste efêmero por entrega e container de execução isolado.
* **S5.2 AppSec completo no gate** + portão de dependências novas (slopsquatting).
* **S5.3 DAST e fuzzing por entrega:** ZAP, Nuclei, Schemathesis, cabeçalhos/TLS e testes de autorização entre usuários.
* **S5.4 Red Team com agente ofensivo:** papel `attacker`, container de ataque, prova de conceito obrigatória, falha confirmada vira teste de regressão. Primeiro alvo: o próprio Uzina.
* **S5.5 Lista ASVS/LGPD e relatório de segurança para o cliente.**
* **S5.6 QA visual:** Playwright, acessibilidade e **comparação com o protótipo aprovado**.
* S5.7 Mutation testing e PBT seletivos (igual).
* S5.8 Marchas de autonomia (igual).

**Onda 6 (escala e expansão)** ganha:
* **Varredura contínua pós-go-live** (base do plano de manutenção e segurança).
* Red team de recursos de IA com promptfoo, quando houver receita com IA.
* Stitch, Penpot e geração de imagem como ferramentas extras do Estúdio.

**Ondas 0 e 1:** dois itens baratos entram cedo:
* S0.5: ZAP passivo + Nuclei contra o painel do próprio Uzina na VPS.
* S1.4: o portão de dependências novas, que já existe no v1 como `scanSlopsquattingNative`.

---

## Fontes

* Stitch: [stitch-sdk (Google Labs)](https://github.com/google-labs-code/stitch-sdk), [Stitch MCP para agentes](https://www.mindstudio.ai/blog/google-stitch-mcp-coding-agents/)
* Claude Design: [anúncio da Anthropic](https://www.anthropic.com/news/claude-design-anthropic-labs), [TechCrunch](https://techcrunch.com/2026/04/17/anthropic-launches-claude-design-a-new-product-for-creating-quick-visuals/)
* Referências visuais: [Mobbin MCP](https://mobbin.com/mcp), [lançamento do Mobbin MCP](https://www.businesswire.com/news/home/20260511053592/en/Mobbin-Launches-MCP-Server-Giving-AI-Tools-621500-Real-App-Screens-to-Reference), [Refero MCP](https://www.producthunt.com/p/refero/refero-mcp), [Mobbin vs Refero](https://mobbin.com/compare/mobbin-vs-refero)
* Penpot: [Penpot MCP server](https://penpot.app/ai/mcp-server), [Smashing Magazine](https://smashingmagazine.com/2026/01/penpot-experimenting-mcp-servers-ai-powered-design-workflows/)
* Imagens: [Nano Banana Pro no Antigravity](https://antigravity.google/blog/nano-banana-pro)
* Agentes de pentest: [comparação PentAGI, Shannon e Strix](https://www.stingrai.io/blog/open-source-ai-pentest-agents-compared-2026), [9 ferramentas comparadas](https://blog.ostorlab.co/9-open-source-ai-pentest-tools-2026.html), [provedores de LLM do Strix](https://docs.strix.ai/llm-providers/overview)
* DAST: [ZAP guiado por SAST no CI](https://www.zaproxy.org/blog/2026-03-27-guided-zap-scans-faster-cicd-feedback-using-sast/), [DAST no CI/CD](https://escape.tech/blog/implement-dast-in-ci-cd/), [ferramentas de teste de API](https://testomat.io/blog/best-api-security-testing-tools/)
* Slopsquatting: [HackerOne](https://www.hackerone.com/blog/ai-slopsquatting-supply-chain-security), [TechTarget](https://www.techtarget.com/news/Slopsquatting-explained-When-AI-code-turns-malicious)
* Padrões: [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/), [OWASP Top 10:2025](https://owasp.org/Top10/2025/0x00_2025-Introduction/)
* IA em produtos: [promptfoo](https://github.com/promptfoo/promptfoo), [promptfoo vs garak](https://www.promptfoo.dev/blog/promptfoo-vs-garak/)
