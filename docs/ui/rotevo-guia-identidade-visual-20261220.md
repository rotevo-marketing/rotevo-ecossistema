# Guia de Identidade Visual Rotevo — decisões aprovadas em 20/12/2026

- **Tipografia:** Poppins é a família única da interface operacional (autenticação, painel e Portal). Variáveis `--font-body`, `--font-heading`, `--font-operational-*` apontam para `--font-poppins` (src/app/globals.css, layout.tsx). Inter, Figtree e Lora foram removidas do layout.
- **Logomarca:** oficial, preservada. **Azul institucional:** #0060B9 (ações primárias), #0073EA (destaques existentes).
- **Iconografia:** Tabler Icons (via RotevoTablerIcon).
- **Chips de situação:** fundo suave (16% da cor da situação sobre branco), texto em tom escuro da mesma cor, borda sutil; sem célula sólida (TaskCenterCells.module.css, rotevo-refinement.css).
- **Responsáveis:** avatar + nome. **Estados vazios:** discretos, com ação ou orientação (Portal: Contrato e Financeiro).
- **Terminologia:** Cliente é a entidade principal nos rótulos operacionais; Projeto permanece como entidade técnica interna.
- **Foco e acessibilidade:** contorno azul de 2 px em :focus-visible; tabelas rolam horizontalmente em telas estreitas.
