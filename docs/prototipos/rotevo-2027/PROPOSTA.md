# Rotevo 2027 — proposta visual e operacional (protótipo)

Protótipo navegável: `docs/prototipos/rotevo-2027/index.html` (abrir no navegador; dados fictícios; sem banco, produção ou R2). Telas: Central de Tarefas (lista + gaveta de detalhe + nova tarefa simplificada), Produção de conteúdo (quadro + criação enxuta), Planejamento por URL, Portal do Cliente ("O que precisa de você"), Sistema visual.

## Melhorias principais
- Identidade própria: tinta #17142B + violeta Rotevo #6251CA; substitui o azul #0073EA herdado de referência externa. Cantos 10 px, uma elevação, Tabler Icons.
- Padrões únicos: tabela (cabeçalho fixo, linha 44 px), gaveta lateral de detalhe no lugar de modais, estados (cores semânticas), feedback por toast, "Mais opções" recolhido.
- Portal: caixa "O que precisa de você" com ação em um clique (aprovar, pedir ajuste, enviar arquivo), progresso do projeto, conversa e arquivos no mesmo lugar.

## Fluxos simplificados
- Tarefa: 3 campos (o quê, para quem, prazo); checklist, prioridade e recorrência em "Mais opções". Solicitação do cliente cai na mesma lista, marcada.
- Conteúdo: título, formato, data, responsável, briefing; canais/campanha em "avançadas"; "enviar para aprovação" é uma caixa, não outra tela.
- Aprovação: Aprovar / Pedir ajuste (texto + anexo) com registro único e notificação automática.
- Anexos: arrastar e soltar → Cloudflare R2 por URL assinada de curta duração, bucket privado, caminho por cliente; autorização no servidor (Supabase) a cada URL.
- Planejamento por URL: token revogável por planejamento; padrão = login do cliente; link público só por escolha, com expiração e registro de acesso.

## Ordem recomendada
1. Fundação visual (tokens, shell, tabela, gaveta, estados, ícones) — sem mudar dados.
2. Central de Tarefas (lista, gaveta, nova tarefa enxuta).
3. Portal do Cliente (caixa de pendências, aprovações).
4. Produção de conteúdo (quadro, criação enxuta).
5. Anexos/entregas no R2.
6. Planejamento por URL.

## Dependências e impactos
- 1–4: front-end, reaproveita APIs/RPCs homologadas; testes de contrato estáticos que verificam classes/regex precisam ser atualizados (26 já desatualizados).
- 5: bucket R2 privado + endpoint de URL assinada + tabela de metadados com RLS por cliente (migration nova, homologar em laboratório); sem dados reais ao R2 antes de autorização; custos dentro da franquia.
- 6: tabela de tokens (hash, escopo, expiração, revogação) + rota pública com limitação de taxa; revisão LGPD do link público.
- Cada etapa: branch própria, homologação em laboratório, sem deployment sem autorização expressa.
