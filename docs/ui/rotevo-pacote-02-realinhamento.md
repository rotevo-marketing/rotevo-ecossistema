# Rotevo | Realinhamento do Pacote 02

Base `e0e94c70554a0c2c2cbf9b9932e06aaf06c20d65`, branch `feat/rotevo-integrated-operational-workspace`. Os seis documentos v1.0 foram recuperados e lidos. A implementação usa as evidências já catalogadas nos cadernos Monday 11 e ClickUp 07 e os inventários Monday 08, Monday 12 e ClickUp 08.

| Interface | Referência e requisito | Divergência no candidato anterior | Alteração |
| --- | --- | --- | --- |
| Tarefas  e Conteúdo, nos dois portais | Monday A06 e B02, Docs 03 e 05. Vistas em faixa própria, comandos de operação abaixo e tabelas com divisores visíveis. | Vistas agrupadas no fim da barra de ferramentas. Vários cartões com bordas pesadas enquadravam a grade. | Vistas Lista, Kanban e Mês acima da barra de comandos. Área de trabalho em superfície contínua. Grupos e foco de linha realçados. Pesquisa, filtros, ordenação e seleção reaproveitados. |
| Lista de tarefas | Monday B02, C02 e C05. Preservar #41 e a projeção específica de cada portal. | Trabalho diário, agenda, entregas e lista competiam visualmente. | Faixas diárias compactadas. Grade, situações persistidas, prioridades e responsáveis mantidos. |
| Kanban | Monday E01, Doc 05 UI-06. Cabeçalhos semânticos, cartões e deslocamento horizontal interno. | Tom semântico restrito a um friso superior, colunas com pouco espaço quando vazias. | Faixa de cabeçalho tingida pela situação, contagem existente, superfície contínua de coluna e cartões compactos. |
| Calendário editorial | Monday E02, Docs 01, 03 e 05. Mês e painel de eventos reconhecíveis, identidade de canal preservada. | Dias desenhados como cartões individuais com lacunas, navegação dispersa e pouca largura útil no celular. | Grade mensal contínua, destaque de hoje, setas agrupadas e rolagem interna de calendário em telas estreitas. Canais, tipos, datas de publicação e prazo mantêm seus contratos. |
| Tarefa interna e conteúdo | ClickUp E08, E09, E13, E14 e E15. Área de trabalho e colaboração distintas, troca explícita de contexto em largura reduzida. | Conversa e histórico coexistiam em uma coluna longa. No cliente editorial, a decisão e as revisões estavam junto da conversa. | Composição compartilhada de detalhe e colaboração, seções separadas de conversa, atividade ou decisões conforme a origem existente, navegação em telas estreitas e compositor no painel. O formulário permanece montado nas trocas de vista. |
| Responsabilidade do cliente | ClickUp E08/E13 e Rotevo #40/41. Detalhes, conversa, atividade, entrega e ajuste por domínio. | O cliente já tinha três seções, porém com composição diferente das demais telas. | Jornada real do cliente alinhada ao painel interno. Projeção, entrega, histórico, status e foco após ação preservados. |

## Persistência e permissões

O realinhamento usa os contratos atuais de tarefas, editoriais, compartilhamento, entregas e conversa. Nenhum schema, política de RLS, variável de ambiente ou integração de produção foi alterado. A fase de aprovação editorial continua distinta da situação.

Respostas encadeadas, comentários atribuídos, anexos de mensagens e criação de tarefa a partir de conversa seguem como propostas. Antes da implementação, especificar contexto e audiência no servidor, vínculo ao registro pai, anexos privados com acesso revalidado, idempotência, eventos de autoria e rollback. Histórico editorial unificado depende de contratos de eventos por versão e perfil. Nenhuma migração faz parte deste realinhamento.

## Evidência e aceite

O fluxo existente no GitHub Actions compara o candidato novo com a base exata deste realinhamento em Supabase descartável. As capturas previstas incluem lista, Kanban, calendário e detalhes internos de ambos os portais em 1440, 768 e 390 px. Os JPEGs originais do laboratório sustentam a comparação visual. O artefato anterior de 45 capturas é `15854680972`; oito imagens já recuperadas puderam ser examinadas localmente. O caderno `ROTEVO_Pacote_02_Capturas_Producao(1).pdf` foi localizado com 31 páginas, mas a recuperação retornou referências a imagens sem os pixels no ambiente local.
