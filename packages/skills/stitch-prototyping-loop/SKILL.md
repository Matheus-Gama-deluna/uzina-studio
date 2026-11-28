---
name: stitch-prototyping-loop
description: Use quando precisar traduzir protótipos HTML/PNG aprovados do Google Stitch e o contrato .uzina/DESIGN.md em componentes React + Tailwind v4 de produção no Uzina Studio, preservando tokens W3C DTCG e eliminando AI slop.
applies_to_roles: [visual, builder]
phase: visual
role_category: reference
license: Apache-2.0
version: "2.0.0"
iron_law: Nunca copie scripts ou estilos inline inseguros de protótipos Stitch; traduza sempre para classes Tailwind v4 semânticas, tokens OKLCH de .uzina/DESIGN.md e valide a implementação viva no browser antes de aprovar.
---

# Stitch Prototyping Loop (Uzina Studio)

## Iron Law

> **Nunca copie scripts ou estilos inline inseguros de protótipos Stitch; traduza sempre para classes Tailwind v4 semânticas e tokens OKLCH de `.uzina/DESIGN.md`, validando via `@mastra/agent-browser` antes de aprovar.**

## Entry Gate & Exit Artifact

- **Entry Gate:** `.uzina/DESIGN.md`, `.uzina/prototypes/<id>/tokens.json` e `preview.png` aprovados.
- **Exit Artifact:** Componentes React/Tailwind v4 aderentes aos 5 estados (`loading`, `empty`, `error`, `partial`, `populated`) e evidência visual capturada.

## Protocolo

### Step 0 — Leitura do Contrato & Artefatos Stitch
- Leia `.uzina/DESIGN.md` e `.uzina/prototypes/<id>/tokens.json` antes de gerar código.
- Aplique `tabular-nums` em métricas, contadores, timestamps e valores monetários.
- Valide a implementação viva usando `@mastra/agent-browser` (`1440x900` e `390x844`).

## Red Flags (Anti-Racionalização)
- Copiar `<script>` ou `style="..."` literal do HTML exportado.
- Omitir estados de erro, vazio ou carregamento.

## Ponteiros Progressivos
- Checklist completo de tradução e QA: [references/stitch-handoff-checklist.md](references/stitch-handoff-checklist.md).
