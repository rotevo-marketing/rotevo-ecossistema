# Rotevo V5 | Apresentação estratégica alinhada aos Docs do Notion

**Data:** 29/11/2026  
**Origem:** [Notion — Docs V5](https://app.notion.com/p/419fdd272e2d81259014da5b73c9b875) — base Estratégias.  
**Amostra confirmatória:** [Elania Piffer](https://app.notion.com/p/419fdd272e2d811fb90cde5a375aa948) e [Rosane Rubim](https://app.notion.com/p/419fdd272e2d818ba095c8e0c2939f87).  
**Filtro de origem:** campo `Tipo = Página estratégica`, ordenado por `Ordem` 27 a 39.  
**Status:** implementação em branch isolada, sem publicação.

## Escopo aprovado para o menu da apresentação

| Ordem no Notion | Fase | Título na apresentação | Chave interna preservada | Ícone Tabler |
|---|---|---|---|---|
| 27 | Diagnosticar | Análise da Empresa | 02.01 | report |
| 28 | Diagnosticar | Mercado e Concorrência | 02.05 | search |
| 29 | Diagnosticar | Diagnóstico Estratégico | 02.06 | chart-dots-3 |
| 30 | Definir o Caminho | Objetivos Estratégicos | 03.01 | target-arrow |
| 31 | Definir o Caminho | DNA e Posicionamento | 03.02 | shape |
| 32 | Definir o Caminho | Perfil de Cliente Ideal (ICP) | 03.03 | user-check |
| 33 | Definir o Caminho | Produtos e Ofertas | 03.04 | shopping-bag |
| 34 | Conectar com o Cliente | Personas e Jornadas de Compra | 04.01 | users-group |
| 35 | Conectar com o Cliente | DNA do Conteúdo | 04.02 | align-left |
| 36 | Conectar com o Cliente | Canais e Conteúdo | 04.03 | device-analytics |
| 37 | Conectar com o Cliente | Aquisição, Conversão e Relacionamento | 04.04 | chart-funnel |
| 38 | Plano de Ação | Linha do Tempo | 05.01 | timeline-event-text |
| 39 | Plano de Ação | Investimentos e Resultados | 05.02 | chart-bar |

**Fases e ícones:** Diagnosticar (report), Definir o Caminho (target-arrow), Conectar com o Cliente (users), Plano de Ação (calendar-week).

## Reconciliação com a versão anterior

- A navegação existente continha 16 páginas públicas distribuídas em 4 fases, além de 3 páginas `Investigar` apresentadas em modo de edição. O Notion vigente define **13 páginas estratégicas** nas 4 fases, excluindo a fase interna `Investigar`.
- Os antigos itens `02.02 Modelo de Negócio`, `02.03 Análise Operacional` e `02.04 Recursos e Capacidade` são **estudos internos**, que deixam de ser páginas da apresentação. Essa alteração não elimina estudos ou dados do Notion.
- Não foi necessário inventar uma 14ª página ou duplicar páginas; todas as 13 páginas estratégicas já tinham títulos correspondentes no catálogo, mas três estavam misturadas com estudos internos. A ordem e o filtro foram ajustados.
- Os códigos de armazenamento existentes **não foram renumerados**. Por exemplo, o segundo item visual é `Mercado e Concorrência`, que conserva sua chave histórica `02.05`. A numeração deixou de aparecer visualmente, sendo substituída por ícones oficiais Tabler. Essa decisão impede vincular por acidente conteúdo de um estudo interno a outra página.
- A área `01 Investigar`, `Diagnóstico Inicial` e `Base Consolidada` não aparece na navegação, inclusive no modo Editar. A fonte interna de investigação permanece intocada no Notion.
- Permanecem o editor estruturado existente de `Análise da Empresa`, o vínculo `05.01` à Linha do Tempo e a distinção entre edição e publicação. As páginas sem conteúdo autorizado permanecem como áreas de preenchimento ou indisponíveis ao cliente, sem inventar documentos nem publicar estudos internos.

## Preservação e segurança

- **Sem migração de banco, SQL ou alterações em dados reais.** Mudança restrita ao catálogo/navegação e respectivos testes e estilos.
- **Sem alteração de URL, fluxos de autorização ou publicação**, tokens, Secrets ou variáveis de ambiente.
- `git.deploymentEnabled=false` preservado; não criar Preview ou Production.
- Testes: sequência exata das 13 páginas, ausência de Investigar e Base Consolidada, chaves estáveis, ícones do conjunto Tabler já aprovado e manutenção do editor 02.01 / Linha do Tempo 05.01.
- **Pendente:** homologação visual real com cliente e estrategista, somente após publicação autorizada, sobretudo para documentos históricos que possam ter chaves legadas.

## Fora do escopo

Transcrição de conteúdos de estudos do Notion, migração de dados entre projetos, preenchimento automático de páginas e exposição de documentos internos no portal do cliente. Mudanças de conteúdo serão tratadas em etapa separada após avaliação do usuário.
