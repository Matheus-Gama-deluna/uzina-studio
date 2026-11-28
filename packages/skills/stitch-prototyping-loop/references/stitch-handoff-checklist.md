# Checklist de Handoff Google Stitch -> Tailwind v4

1. Verificar presença de `.uzina/DESIGN.md` e `.uzina/prototypes/<id>/tokens.json`.
2. Confirmar que `index.html` passou por `sanitizePrototypeHtml` sem `<script>` ou atributos `on*`.
3. Comparar a implementação viva com `preview.png` via `@mastra/agent-browser` em `1440x900` e `390x844`.
