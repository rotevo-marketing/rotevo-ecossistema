# Rotevo V5 | 27 páginas de Docs alinhadas ao Notion

**Data:** 29/11/2026  
**Fontes:** [Notion — Docs V5](https://app.notion.com/p/419fdd272e2d81259014da5b73c9b875), estratégia de [Elania Piffer](https://app.notion.com/p/419fdd272e2d811fb90cde5a375aa948).  
**Filtro correto:** `Tipo = Estudo interno`, ordenado por `Ordem`; 28 registros na estratégia, dos quais **1 pertence a Investigar e não entra na apresentação**. O catálogo de páginas da plataforma deve ter **27 Docs**, como solicitado.

## Regra

Os registros rotulados `Página estratégica` (13 resumos) **não** são a fonte deste menu. A solicitação trata dos Docs completos: cada um dos 27 estudos das fases 02 a 05 vira uma página própria, com título e ordem exatos do Notion. Não copiar o conteúdo interno automaticamente nem expor estudos não publicados aos clientes.

## Inventário exato de 27 páginas

| Ordem relativa | Fase | Código interno preservado | Nome no Notion / Rotevo |
|---:|---|---|---|
| 1 | Diagnosticar | 02.01 | Análise da Empresa |
| 2 | Diagnosticar | 02.02 | Modelo de Negócio |
| 3 | Diagnosticar | 02.03 | Análise Operacional |
| 4 | Diagnosticar | 02.04 | Recursos e Capacidade |
| 5 | Diagnosticar | 02.05 | Diagnóstico de Marketing |
| 6 | Diagnosticar | 02.06 | Diagnóstico Comercial |
| 7 | Diagnosticar | 02.07 | Diagnóstico do Portfólio Atual |
| 8 | Diagnosticar | 02.08 | Pesquisa de Mercado e Demanda |
| 9 | Diagnosticar | 02.09 | Concorrência e Benchmarking |
| 10 | Diagnosticar | 02.10 | Análise SWOT e SWOT Cruzada (TOWS) |
| 11 | Definir o Caminho | 03.01 | Objetivos Estratégicos |
| 12 | Definir o Caminho | 03.02 | DNA da Empresa |
| 13 | Definir o Caminho | 03.03 | DNA do Especialista (condicional) |
| 14 | Definir o Caminho | 03.04 | Posicionamento Estratégico |
| 15 | Definir o Caminho | 03.05 | Perfil de Cliente Ideal (ICP) |
| 16 | Definir o Caminho | 03.06 | Produtos, Ofertas, Arquitetura e Precificação |
| 17 | Conectar com o Cliente | 04.01 | Personas |
| 18 | Conectar com o Cliente | 04.02 | Jornada de Compra por Persona |
| 19 | Conectar com o Cliente | 04.03 | DNA do Conteúdo e Tom de Voz |
| 20 | Conectar com o Cliente | 04.04 | Estratégia Individual dos Canais |
| 21 | Conectar com o Cliente | 04.05 | Linhas Editoriais |
| 22 | Conectar com o Cliente | 04.06 | Funil de Conteúdo |
| 23 | Conectar com o Cliente | 04.07 | Campanhas e Captação |
| 24 | Conectar com o Cliente | 04.08 | Funil Comercial e CRM |
| 25 | Conectar com o Cliente | 04.09 | Automações e Relacionamento |
| 26 | Plano de Ação | 05.01 | Linha do Tempo |
| 27 | Plano de Ação | 05.02 | Investimentos, Metas e Indicadores |

## Fronteira da implementação

- Catálogo V5 e navegação de **27 páginas** com ícones Tabler sem numeração visível. Os códigos internos continuam estáveis para evitar deslocamento de conteúdos persistidos.
- A fase **Investigar** não aparece nem em Editar nem em Visualizar. O documento `01.01 Base Consolidada do Diagnóstico Inicial` permanece somente na origem Notion, sem página na apresentação.
- Mantidos os fluxos existentes do editor de `02.01` e da Linha do Tempo `05.01`. Outras páginas permanecem áreas reservadas para preenchimento, pois criar sua interface não equivale a transcrever estudos ou autorizar exposição de conteúdos internos.
- Não alterar conteúdo de clientes, banco, migrations, Secrets, autorização do portal ou estado de publicação. Sem Preview ou Production até uma autorização específica.
- Homologação da navegação, integridade das 27 chaves, nomes, ordem e manutenção dos fluxos atuais em CI isolado; teste visual autenticado ainda não realizado.

## Correção de interpretação

A primeira versão da branch usou incorretamente a classificação `Página estratégica` (13 resumos). Após a correção solicitada, o catálogo e os testes foram substituídos pelo mapeamento **27 Docs de estudos internos**, excluindo apenas a fase Investigar. Este documento substitui o inventário de 13 itens; não houve deployment dessa versão incorreta.
