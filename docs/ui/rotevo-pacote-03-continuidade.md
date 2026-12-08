# Rotevo UI 3.0 | Pacote 03 — refinamento da experiência operacional

## Estado operacional confirmado — 04/12/2026
Produção READY: 087462e8f2a878e823a5e2eceee965c28de840de; deployment dpl_7DMrEG3ZAbJKccJTetaw24jnwzr4; rollback dpl_C1FYtmJwxWxg7uMsVPjxkyF5ib9V. Domínios confirmados na publicação: app.rotevo.com.br, app.metodoepc.com.br, metodo-epc.vercel.app. CI 47415606097 SUCCESS; artefato 15885421440; aceite visual anterior com ressalvas de densidade, títulos editoriais mobile e espaço de colaboração. Um único deployment de Production no pacote 02, nenhuma migração. main não alterada na publicação. Base exata do pacote 03: SHA publicado. git.deploymentEnabled=false.

## Backlog proposto, ordenado por impacto operacional
| ID | Prioridade | Módulo | Escopo / aceite |
|---|---|---|---|
| P03-01 | P0 | Central de tarefas e conteúdo, ambos os portais | Corrigir densidade excessiva, truncamento com acesso ao título integral, alinhamento e rolagem interna; preservar filtros, edição inline e estados. 36 px é referência para linhas simples, não obrigação para conteúdo multilinha. |
| P03-02 | P0 | Detalhes de tarefa, conteúdo e responsabilidade | Melhorar espaço de trabalho e colaboração, navegação entre registros e ações de entrega/revisão; preservar rascunhos e projeções. |
| P03-03 | P1 | Visões gerais | Hierarquia e consistência dos indicadores e listas, sem mudar critérios de contagem. |
| P03-04 | P1 | Calendários, campanhas e reuniões | Densidade, filtros, navegação e links existentes; preservar identidade editorial e datas. |
| P03-05 | P1 | Projetos, planejamento, materiais, contratos, financeiro, clientes, equipe e onboarding | Uniformizar controles e estados de carregamento/vazio/erro; preservar documentos V5 e regras específicas. |
| P03-06 | P1 transversal | Desempenho | Investigar cota excedida e CPU por evidências de uso; medir após publicação, sem teste de carga em produção. Otimizações adicionais somente com dados. |
| P03-07 | P2 separado | Colaboração avançada | Threads, comentários atribuídos, anexos privados, tarefa a partir de mensagem e histórico editorial por versão. Especificar autorização, idempotência, persistência e rollback antes de implementar; não bloqueia pacote 03. |

## Regras de execução
Preservar navegação Rotevo, Tabler, Poppins/Figtree, tokens aprovados, contratos de responsabilidade e aprovação editorial, isolamento e RLS. Referências: Monday 08/11/12 e ClickUp 07/08 conforme docs/ui/rotevo-pacote-02-realinhamento.md. Sem repetir benchmarking. Sem alteração de main, produção, secrets, RLS, migrações ou recursos pagos. Acumular commits; zero deployments durante desenvolvimento; validar somente contratos afetados, TypeScript/build integrado e fluxos essenciais com dados sintéticos. Capturas são evidência técnica; preferir avaliação interativa se necessária, apenas com autorização de Preview. Um deployment de Production por pacote autorizado; rollback reutiliza versão existente. Registrar resultados e ressalvas; não declarar aceites sem evidência. Prioridades são proposta de execução, não funcionalidades já implementadas. Documento Mestre e Estado Operacional canônicos não localizados nesta rodada; este registro versionado não os substitui.

## P03-01A — subtarefas
Organização visual das atividades internas e atribuições formais do cliente em uma sanfona Subtarefas nos detalhes administrativos de tarefa e conteúdo. Criação de tarefa usa a mesma nomenclatura. Compartilhamento editorial permanece em seção independente. Componentes e contratos de persistência, elegibilidade, aprovação e entrega preservados; sem novas tabelas, migrações ou deployments. Validação integrada pendente.

## P03-01A.2 — primeira implementação funcional
Comando único Adicionar subtarefa em detalhes administrativos de tarefas e conteúdos, seleção da categoria do responsável e abertura controlada do formulário correspondente; componentes permanecem montados durante a alternância, mantendo seus próprios rascunhos. Nenhuma alteração dos endpoints ou contratos de autorização. Ainda não é um formulário com campos comuns compartilhados nem lista unificada de registros legados. Título personalizado, início e checklist de cliente exigem evolução de persistência; ambiente individual e projeção no portal ainda pendentes. Validação integrada pendente. Sem deployments.

## P03-01A.2 — projeção consolidada
Lista administrativa única de subtarefas internas e atribuições autorizadas, filtrada por projeto, origem e versão editorial. Progresso conta conclusão interna e validação do cliente; canceladas excluídas; leitura incompleta explicitada. Não altera persistência. Títulos personalizados, início, checklist do cliente e abertura individual das atribuições ainda pendentes. Validação integrada pendente.

## P03-01A.2 — contrato de metadados de subtarefa (candidato)
Título, início e checklist inicial estruturados e opcionais no contrato legado, com validação de limites e datas. RPCs propostas preservam a criação e as consultas autorizadas antigas; migração não executada. Novo código depende da instalação das RPCs propostas antes da publicação. Checklist ainda não editável pelo cliente após criação; aceite SQL e integrado pendentes. Nenhum deployment.

## P03-01A.2 — ambiente individual e checklist
Detalhes de atribuições acessíveis pela lista administrativa unificada; campos de início e checklist compartilhados nos diálogos de ambos os portais. Cliente titular pode alternar etapa existente apenas em estados de execução; RPC proposta usa autorização existente, bloqueio de linha e comparação do estado esperado. Checklist não conclui entrega nem altera validação. Histórico e conversas existentes preservados; eventos específicos de checklist e formulário integralmente comum ainda pendentes. SQL não executado; homologação integrada obrigatória antes de publicar.

## P03-01A.2 — histórico de checklist
Auditoria privada proposta por etapa, autor, instante e transição anterior/nova; gravação atômica com atualização da etapa, sem eventos duplicados em replay. Projeção no histórico após a autorização original de detalhes; ambos os portais reutilizam o componente de histórico. SQL não executado. Formulário integralmente unificado e homologação isolada continuam pendentes.

## P03-01A.2 — campos comuns de criação
Componente SubtaskCommonFields com estado compartilhado via provider para criação em detalhes de tarefa e conteúdo; título, início, prazo, prioridade, instruções, referência e checklist permanecem durante alternância do tipo de responsável. Persistência interna inclui início e checklist; adaptadores antigos de gravação mantidos. Comparação de rascunhos editoriais estruturados corrigida. Criação de tarefa ainda guarda rascunho do cliente pelo contrato legado; ausência de migração executada. Homologação pendente.

## P03-01A.2 — homologação isolada
Workflow exclusivo da branch do Pacote 03 com testes direcionados e TypeScript, banco local descartável sem credenciais hospedadas e teste de persistência por RPC para origens tarefa/conteúdo, legado, isolamento, checklist, auditoria e replay. Corrigida comparação de replay da criação para ignorar progresso posterior do checklist. Resultados pendentes de execução; sem deployments ou SQL em produção.

## Homologação — correção do teste de contrato
Workflow 47426439092: guard e dependências aprovados; teste estático esperava o nome da RPC legada de listagem, substituída pelo wrapper autorizado de subtarefas. Atualizada a asserção para exigir os novos endpoints e a delegação de autorização SQL. TypeScript ainda não executado nessa rodada por interrupção no teste anterior. Ajustados rótulos legados do formulário de criação; controles de rascunho preservados para compatibilidade. Persistência do primeiro workflow ainda em execução na consulta. Sem publicação.

## Aceite P03-01A.2 e P03-01B
Workflow 47426751990, SHA 101849835dd3567cdea98152db15a5ba69eecdf4: SUCCESS, 24/24 testes, TypeScript e persistência isolada aprovados (legado, tarefa/conteúdo, isolamento, auditoria e replay). Interface, rascunhos e controles legados ainda requerem conferência integrada; SQL não aplicado em produção.
P03-01B: seletores visuais no editor editorial e prioridade no formulário compartilhado de subtarefas; reaproveitamento do menu operacional, identidade de canais e bandeiras Tabler existentes. Formatos sugeridos e valores legados preservados; cores novas de funil propostas para as cinco etapas existentes. Validação do novo incremento pendente. Sem deployment ou alteração de banco.

## P03-01C — materiais e referências
Padronizados links de materiais editoriais, tarefas e subtarefas em azul operacional #0060B9, com sublinhado e foco visível. Componente de materiais editoriais reutilizado no editor administrativo para links já salvos, mantendo validação existente. Nenhuma alteração nas regras de compartilhamento, destinos, API ou banco. Workflow 47427826200: contratos e TypeScript aprovados; persistência ainda em execução na consulta. Conferência visual integrada pendente.

## P03-01D — avatares e tabelas
Central de tarefas administrativa: coluna Projeto somente avatar do cliente, foto autorizada existente, fallback por iniciais, identificação por título/aria-label e link de origem preservado. Lista editorial usa mesma identidade de cliente. Células editoriais de situação e prioridade passam a compartilhar controles das tarefas, mantendo condições de edição e estados de decisão. Densidade 36px mínima no desktop e 38px no mobile para células operacionais; textos podem quebrar sem truncamento obrigatório. Sanfonas e contratos preservados; conferência visual e validação integradas pendentes. Workflow 47427826200 SUCCESS. Sem deployment ou banco.

## P03-01E — formato no calendário editorial
Calendário mensal compartilhado e calendário resumido do cliente exibem formato existente em segunda linha, preservando título, ícone e tom de canal. Tooltip e nome acessível incluem o formato integral; ausência de valor identificada sem alterar dados. Popover diário já exibe formato e foi preservado. Workflow 47428909596: contratos sem falhas; TypeScript TS1005 por três fechamentos de expressões JSX ausentes na lista editorial do bloco D, corrigidos neste incremento. Persistência em execução na consulta; novo candidato requer confirmação do TypeScript e conferência visual. Sem deployment ou alteração de banco.

## Consolidação Pacote 03 — 04/12/2026
Workflow 47429195480, SHA babba4cd6e96fd13d8ecb2e5c094f9cb063a9f5a: completed / success, confirmado diretamente no GitHub. Cinco blocos implementados; aceite automatizado não equivale a aceite visual. Novo laranja aprovado #FDAB3D, preservando associações existentes; contraste escuro em superfícies, contorno escuro em bandeiras. Validação do incremento cromático e conferência visual integrada, rascunhos e controles legados ainda pendentes; SQL de subtarefas não aplicado em produção.

## Pacote 04 — Comunicação Operacional e Experiência Global (planejado, não implementado)
- P04-01: cabeçalho com avatar circular, nome e menu compacto por perfil/permissões nos dois portais.
- P04-02 / MEL-19: indicador de comentários não lidos por usuário nas tarefas, subtarefas e conteúdos, contador e abertura direta da conversa; atualizar após leitura.
- P04-03: central de notificações sobreposta ao contexto atual, abas Todas, Com menção, Atribuídas a mim, pesquisa, filtro de não lidas e marcação de leitura.
- P04-04: menções e navegação ao registro de origem, reaproveitando notificações e conversas existentes, respeitando isolamento e permissões. Sem implementação antecipada, sem deployment ou alterações em produção.

## Aceite automatizado definitivo — Pacote 03
Workflow 47431118513, SHA 02f4f3a272102cdbb9a4fb789a3511ec2b8576b6: completed / success, jobs contracts e persistence aprovados. Nenhum artefato visual disponível nesse workflow. Aceite visual, conferência dos rascunhos e controles legados permanecem pendentes. Não confundir aceite automatizado com autorização de publicação.
SQL homologado preservado byte a byte em `docs/operations/migrations/p03-01a2-v1-client-subtask-metadata.sql` como candidato de migração manual versionado, fora da pasta automática; nenhuma execução realizada. O CLI não está disponível nesta sessão; a geração da migration oficial e reconciliação do histórico real devem ocorrer em ambiente autorizado antes da execução. Runbook: `docs/operations/rotevo-pacote-03-publicacao-rollback.md`. Pacote 04 não iniciado.

## Preflight de catálogo — 04/12/2026
Candidato ca6316d0494d7312d52543137869fafb4762105c. Duas consultas SELECT ao catálogo de produção (pg_proc/pg_namespace e information_schema.columns), sem leitura de registros de negócio. Confirmadas assinaturas e retornos de rotevo_client_action_create_with_priority (10 argumentos, jsonb), rotevo_client_action_details (uuid,uuid -> jsonb), rotevo_client_action_list e rotevo_project_client_assignments (uuid -> jsonb), e rotevo_workflow.client_action_journey_access (uuid,text,boolean -> client_action_assignments). Tabela de atribuições contém id/project_id/client_user_id uuid, status text, updated_at timestamptz; profiles.id uuid e full_name text confirmados. Coluna subtask_metadata, tabela de eventos e cinco RPCs novas ausentes. Compatibilidade estrutural confirmada, não equivale a validação comportamental das definições em produção. Backup: conector não disponibiliza listagem dos backups do banco; último ponto recuperável e restauração não comprovados. Conferir Dashboard Database > Backups ou exportação segura verificável; sem compra de recursos. Pendências: backup/recuperação, reconciliação e geração oficial da migration, conferência visual/rascunhos, autorização específica de publicação. Nenhum DDL, alteração de dados ou deployment. Pacote 04 não iniciado.

## Formalização da migration e recuperação local — 04/12/2026 (Brasília)
Evidência histórica: transcrição da conversa de continuidade fornecida pelo responsável. Backup lógico do banco e histórico de migrations, cinco arquivos SQL com integridade SHA-256 conferida e restauração no laboratório local não vinculado, conforme confirmação registrada na sessão anterior. Consulta agregada restaurada: 5 clientes, 5 projetos, 18 usuários, 22 atribuições e 22 migrations. Supabase CLI 3.5.0 gerou supabase/migrations/20261205003300_p03_client_subtask_metadata.sql; container local encerrado. Os arquivos de backup e hashes individuais não foram reabertos nesta sessão; preservar localmente, sem versionar dados privados. Storage físico permanece pendente de proteção separada.
Migration oficial versionada com blob Git homologado 37b10071f236a41af8ac524b183349eca50892bf, sem alterar SQL. Guard do workflow 441403575 mantém baseline e permite exclusivamente esse caminho, modo regular e conteúdo fixado, com comparação das duas cópias homologadas. Banco descartável utiliza a migration oficial uma única vez, após aprovação dos contratos. Nenhuma execução remota autorizada. A homologação anterior permanece válida para seu SHA; validação do novo guard e caminho oficial depende do CI deste commit. Histórico de produção (22 registros) deve ser reconciliado por versões, não apenas contagem, antes de qualquer aplicação; o diretório Git contém 17 arquivos anteriores. Aceite visual, rascunhos e autorização específica continuam pendentes. Pacote 04 não iniciado.

## Aplicação autorizada em produção — 04/12/2026 (Brasília)
Autorização expressa do responsável para aplicação exclusiva pelo conector Supabase, aceitando o timestamp gerado. Workflow 47456562414 SUCCESS (contracts e persistence) no SHA 87a6b570c6472b627ea6c99751a55c7c67bf6ae0. Aplicação única do SQL homologado (blob 37b10071f236a41af8ac524b183349eca50892bf) retornou sucesso. Histórico passou de 22 para 23 migrations; registro remoto 20261205005702_p03_client_subtask_metadata (MD5 0f159a9b7fce972f4620e0629dcdc3b8). Coluna jsonb, tabela de eventos com RLS ativa, índice e cinco RPCs confirmados; anon sem EXECUTE e authenticated com EXECUTE nas cinco. A versão 20261205003300 nunca foi aplicada: substituída no diretório oficial e no guard pela versão remota 20261205005702, sem alteração do SQL. Commit homologado original preservado como ancestral. Não repetir a migration nem usar db push global. Sem deployment, sem alteração de main, sem novos backups. Aceite visual e autorização específica de publicação ainda pendentes.

## Pacote 04 — P04-01 (candidato em desenvolvimento)
Branch feat/rotevo-pacote-04-comunicacao-operacional, base e5966b902197fe0271b7083908c4d327598e3886. Componente AccountMenuFrame compartilhado pelo estrategista (incluindo PlanningAdminShell via AdminUserMenu) e cliente. Avatar circular, fallback por iniciais, nome no cabeçalho em telas largas, identidade no painel, fechamento externo/Escape e foco de retorno. Preservados perfil, senha por portal, aparência condicionada à flag, logout e navegação/notificações existentes. Sem mudanças de API, permissões, dependências, migration ou Vercel. Homologação integrada pendente; P04-02 a P04-04 não implementados neste commit.

## P04-01 — correção visual solicitada
Gatilho fechado somente avatar circular (iniciais de fallback) e seta, sem nome visível ou contorno externo. Nome/e-mail apenas no painel expandido; rótulo acessível e foco preservados. Componente comum aos dois portais e planejamento. Sem alterações de API, banco, dependências ou deployment. Homologação integrada pendente.

## P04-02 — candidato inicial
Proposta SQL não aplicada: contagem integral por destinatário e registro, marcação apenas por IDs de mensagens visíveis. Provider compartilhado, badges nas centrais, calendário e subtarefas; leitura via IntersectionObserver. Preservadas flags e can_view_event_v2. Abertura usa detalhes existentes; foco direto da aba de conversa mobile e cobertura de agrupamentos múltiplos ainda pendentes. Compilação e homologação pendentes. Sem deployment ou SQL remoto.

## P04-03 — candidato inicial
Central compartilhada em dialog lateral com pesquisa, filtros locais nas 50 notificações recentes, contador global existente e leitura individual. Abas Todas, Com menção (depende dos eventos P04-04), Atribuídas a mim (eventos assignment_changed; classificação definitiva pendente). Indicadores por atribuição nas linhas e Kanban, seleção individual. Foco direto da conversa ainda pendente. Sem SQL remoto, deployment ou homologação. 

## P04-04 — candidato inicial e consolidação
Menções sobre notificações existentes, sem ampliação de audiência: seleção de destinatários históricos elegíveis, validação server-side por identidade e can_view_event_v2, classificação individual da notificação existente por marcador UUID, sem evento duplicado. RPC de listagem P04 separada preserva contrato V2; aba atribuídas classifica titular cliente ou responsável interno atual. Navegação usa a conversa original. Limitações: seleção depende de histórico com destinatário elegível, marcador técnico ainda visível no editor, filtros limitados às 50 recentes, SQL P04-02/P04-04 apenas propostas, não executadas. Quatro blocos com código versionado; compilação, revisão de segurança e homologação integrada pendentes. Não publicar antes de validar e autorizar SQL. Nenhuma alteração de produção ou deployment.

## P04 — consolidação incremental
Editor mantém menções em chips, serializando marcadores somente no envio. Pesquisa e filtros SQL sobre histórico autorizado com cursor temporal + UUID, páginas de 30. Proposta integrada única substitui os dois SQLs anteriores (preservados no histórico Git). Mantida seleção conservadora de destinatários históricos até validar autorização de conversas inéditas; compilação e execução SQL isolada pendentes. Nenhuma aplicação remota ou deployment.

## P04 — fechamento técnico
Seleção de menções sem histórico derivada da autorização atual: responsabilidade formal com client_action_journey_access, destinatários restritos ao público efetivo de notificações; tarefa/conteúdo compartilhados com escopo de projeto, módulos e vínculos. Correção da validação de IDs legados e limiar de leitura efetiva. Workflow P04 exclusivo de compilação TypeScript e build sem deploy, com guard de dependências e supabase em relação à base P03. SQL integrado permanece proposta; execução isolada e homologação visual pendentes. Nenhuma alteração em produção.

## P04 — homologação incremental
Workflow 47460777567: guard, npm ci e TypeScript aprovados; build falhou em seletor exclusivamente global de TaskCenterCells.module.css linha 78. Regra transferida para CSS global com mesmo escopo. Novo job descartável P04 prepara dependências P03 sem repetir seus testes, instala proposta integrada e valida candidatos sem histórico, classificação, contagem, leitura e isolamento com contas sintéticas. Resultados pendentes. Sem SQL remoto ou deployment.

## P04 — correção do cenário de homologação
Workflow 47460986465: guard, TypeScript e build SUCCESS; SQL integrado instalado integralmente no laboratório, candidatos inéditos e isolamento inicial passaram. Falha na contagem (NaN em vez de 1): fixture provisionava clientes com p_enroll_notifications:false, incompatível com requisito de notification_pilot_users.enabled de can_view_event_v2. Corrigido somente o cenário sintético para habilitar notificações; nenhuma flexibilização de autorização ou alteração do SQL de negócio. Build aprovado preservado: job compilation não repete build para este commit exclusivamente de fixture/documentação (verificação do diff contra SHA aprovado). Novo resultado SQL pendente.

## P03/P04 — aceite visual focal
Workflow 47463692591 SUCCESS, candidato visual 05ba0ca60e67ae680656ab75965fb90cd128e53f; artefato 15908771674, 46 PNGs, SHA256 8e27ef5e146159dcc7ec1f0f3e6f6cbcda488ff7194ccfd02a66f9c58a366d10 conferido no ZIP. Inspeção focal: menção do estrategista visível em desktop/mobile, lista e detalhe editorial cliente visíveis, títulos e colunas acessíveis via rolagem horizontal interna em ambos portais a 390px. Ajuste CSS idêntico ao validado incorporado ao candidato funcional d31a1b0ac5beb76faaa5e9b130ec62e199378bf3; SQL e demais fontes preservados. Build com flags locais e SQL isolado aprovados, sem nova execução solicitada. Artefato anterior 15907187672 preservado. Publicação e SQL P04 aguardam autorização expressa. Sem alterações em produção.

## Aplicação autorizada P04 — 04/12/2026 (Brasília)
SQL homologado blob ce7f83d9e5cc20b4e29505a8e0496225a2d3d66e aplicado exclusivamente pelo conector Supabase de produção. Histórico 24 migrations, versão 20261205015504_p04_integrated_communication, identidade integral do SQL confirmada, quatro RPCs instaladas, anon sem EXECUTE e authenticated com EXECUTE. P03 20261205005702 preservada. Arquivo oficial registrado com o blob original; proposta substituída por referência. Guard admite exclusivamente essa migration e verifica seu blob. Branch de release separada release/rotevo-p03-p04 preserva candidato aprovado e evita repetir CI anterior. Rollback Vercel dpl_7DMrEG3ZAbJKccJTetaw24jnwzr4. Publicação única autorizada, ainda não registrada neste commit.

## Publicação efetiva integrada P03/P04
Deployment dpl_9Vh3gCHA9TCWPSGgRpfZcBMtL3zG READY, target production, SHA publicado 5aab31383bba0461cadea675cfbefb122d9a9bb9. Promoção do mesmo deployment sem rebuild; três aliases app.rotevo.com.br, app.metodoepc.com.br e metodo-epc.vercel.app conferidos diretamente e apontando ao deployment autorizado. Rollback anterior preservado dpl_7DMrEG3ZAbJKccJTetaw24jnwzr4. Consulta de leitura Supabase: 24 migrations, P03 20261205005702 e P04 20261205015504 exatamente uma ocorrência cada. Logs error/fatal sem registros na janela 2026-12-05T01:44:50Z–01:59:50Z; ausência de logs não substitui aceite de uso real. git.deploymentEnabled=false preservado, main não alterada. Um único deployment total desta entrega, nenhum Preview ou novo SQL nesta confirmação. Pacote 05 não iniciado. Este registro posterior é documental, não altera o SHA publicado. Próxima etapa: utilização real e aceite operacional pelo responsável.

## Refinamentos de operação assistida AJ-01 a AJ-10 (11 itens)
Escopo aprovado na conversa: notificações 600px, contador vermelho, avatares autorizados, cabeçalho e modal, indicadores monocromáticos, tarjas por área e comentários, remoção quadro redundante somente após verificar ações, agenda semanal, agenda financeira, alinhamento das tabelas, laranjas suaves, edição lançamento. Primeira implementação parcial: cabeçalho, aparência básica notificações, métricas estrategista, coluna comentários estrategista, edição lançamento via persistência existente, remoção de projetos que exigem atenção. Pendências: avatares, modal, cliente, tarjas, revisão, agendas, tokens e homologação. Não publicar candidato parcial. Sem SQL/deployment.

## AJ — segundo incremento
Indicadores cliente, coluna de comentários cliente, balão compartilhado inclusive sem não lidas, tarjas por área, alinhamento adicional, modal planejamento e agenda financeira com dados autorizados de invoices in/out. Ainda pendentes: agenda semanal, avatar autorizado, remoção redundância com acesso comprovado, revisão completa de tokens e homologação. Não publicar parcial.

## AJ — terceiro incremento
Agenda semanal do Estrategista com fonte já autorizada, horário de São Paulo, duração real e painel diário; workflow exclusivo de compilação com guard de migrations e configuração de deployment. Restam avatar autorizado, consolidação segura de aprovações, revisão visual e correções de compilação. Não publicar parcial.

## AJ — correção da primeira compilação
Workflow 47471610952: guard e npm ci aprovados; TypeScript falhou exclusivamente por inferência de flatMap em WeeklyAgenda (segmentos com horário numérico ou nulo), build não iniciado. Corrigida tipagem explícita sem any. Ajustado token laranja e preservação da grade de tabelas em mobile. Nova compilação requerida. Avatares e consolidação da fila de aprovações ainda pendentes; não publicar parcial.

## AJ — quinto incremento
Workflow 47471817114 aprovado integralmente (guard, TypeScript, build). Consolidação visual das aprovações: fila de revisão acessível por botão expansível dentro da área, preservando RPC e contagem autorizada; contador agrega aprovações editoriais/documentais e entregas somente quando ambas fontes confirmadas. Token correction_requested alterado para âmbar suave #FFD58A. Notificações com ícones contextuais; identificação de autor e fotografia continuam pendentes porque RPC atual não fornece ator autorizado. Não foi ampliado acesso a perfis. Necessária validação do novo código e inspeção visual; não publicar parcial.

## AJ — primeira homologação visual e correção responsiva
Workflow 47472608308 falhou em admin-aj-overview 390 (document.scrollWidth > innerWidth). Guard, banco descartável, build e Chromium aprovados. Artefato 15912511986, SHA256 88a1cf9a6dc8ce90d2d099ccd49681042674391e822862e3d1e454d9c80d8d5e, cinco capturas desktop/tablet recuperadas; 1440 e 768 inspecionadas, títulos de área sem cor. Correção proposta: limitar largura dos containers, rolagem interna, botão novo planejamento compacto acessível em mobile, títulos por área. Fotografias adiadas por autorização expressa. Nenhum deployment/migration remota. Necessário revalidar candidato corrigido e recuperar capturas cliente ainda não alcançadas.

## AJ — fechamento direcionado
Workflows 47473168875 (build) e 47473267826 (visual) aprovados; artefato 15912647822 preservado. Inspeção identificou títulos ainda escuros e ausência de dados de agenda/financeiro. Correção CSS restrita aos títulos operacionais. Validação complementar somente dos três pontos, com dados sintéticos locais. Fotografias adiadas conforme autorização. Sem publicação ou alteração de banco remoto.

## AJ-04.1 / AJ-09 — paleta operacional definitiva
Aprovação expressa: tarjas azul #0073EA, laranja #FDAB3D, amarelo #FFCB00; textos escuros #323338 para contraste em laranja/amarelo; eliminação do mostarda e laranjas escuros dos agrupamentos. Tokens CSS centralizados, ajustes na Central de Tarefas. Workflow 47474010859 terminou com falha; homologações anteriores preservadas. Nova validação cromática e resolução da falha complementar necessárias antes do único deployment autorizado. Sem SQL remoto ou deployment.

## AJ — publicação efetiva 2026-12-05
Workflow 47474593672 aprovado; artefato 15913795314, SHA256 43a7a8ee4a59c92b8146823e75dd78de1d1de2438b30697e7e4e0a4481490f96. Candidato 536f7a3f5a2c8d0175c24aba6c195e4f5d91be11 publicado em Production no deployment dpl_M1oCREnr2sNrCGzgNVihL6fGtGMp READY, promovido sem rebuild. Aliases app.rotevo.com.br, app.metodoepc.com.br e metodo-epc.vercel.app confirmados individualmente. Consulta de logs error/fatal 15 min sem ocorrências. Rollback dpl_9Vh3gCHA9TCWPSGgRpfZcBMtL3zG. Um deployment autorizado, zero intermediários, zero migrations. Fotografias dos autores adiadas por autorização; agenda semanal cliente não confirmada visualmente e disponibilidade financeira produtiva depende da configuração existente. Não confundir este registro documental com SHA publicado.

## Segunda rodada AJ-01 a AJ-03 — implementação parcial
Base documental 1ed54956; produção 536f7a3f. Cartões de notificação clicáveis, ação de leitura separada sem links textuais; identidade do autor ainda indisponível no RPC privado, sem inferência nem alteração de permissões. Títulos e indicadores com tokens aprovados; tarja aplicada à célula de agrupamento; cabeçalhos de comentários e aprovações editoriais incluídos. Documentos estratégicos não possuem conversa de conteúdo comprovada; não simular acesso. Validação pendente, contraste laranja/amarelo sobre branco abaixo de AA. Não publicar parcial nem executar SQL remoto.

## Segunda rodada — proposta de identificação de autores
RPC aditiva por IDs de notificações do destinatário autenticado, com can_view_event_v2, sem acesso geral ao esquema privado; API assina exclusivamente os assets de avatar retornados pela RPC. Interface usa nome e iniciais como fallback. Proposta SQL em docs/security/sql/aj2-notification-authors-PROPOSAL-ONLY.sql; não aplicada. Necessária validação isolada de tipos, grants, acesso cruzado, avatar e UX; aprovação específica antes da aplicação remota. Aprovações documentais continuam pendentes de infraestrutura de conversa comprovada.

## AJ2 — correção direcionada de navegação editorial
Workflow 47560983603: avatar cadastrado no Estrategista aprovado; abertura direta da aprovação falhou (artefato 15950068177). Calendário descartava seleção ao receber foco. Correção compartilhada: consulta não consumidora do foco de conversa e seleção do registro correspondente; consumo permanece em ProjectConversation. Janela de navegação 15 segundos. Preserva foco convencional, SQL e permissões. Revalidar exclusivamente abertura nos dois portais e avatar cliente. Documentos estratégicos continuam sem cobertura comprovada. Não publicar antes da homologação e autorização SQL.

## AJ2 — homologação, autorização e publicação efetiva — 2026-12-05
Candidato funcional a0d2947a3d3eb19470fab5ad33c7b92dca85a3a3. Homologação principal 47558940275 SUCCESS, artefato 15948827241 (19 capturas); complementar 47561714122 SUCCESS, artefato 15950860022 (3 capturas), confirmação de avatar cadastrado no cliente e abertura direta de conversas nas aprovações editoriais em ambos os portais. Responsável confirmou AJ-03 compacto e aprovou ressalvas: conversas documentais adiadas; contraste laranja/amarelo preservado conforme paleta aprovada; avatar sintético de 1 px comprova carregamento funcional, não avaliação estética de foto real. Preflight reconciliou 107 commits já publicados e 4 posteriores, sem divergência ancestral; dez colunas e can_view_event_v2(uuid,uuid) confirmadas pelo catálogo, sem consultar dados de negócio. SQL exclusivo autorizado docs/security/sql/aj2-notification-authors-PROPOSAL-ONLY.sql blob 88612f6ee042d6db35d4f5731265117931fb59e3 aplicado com sucesso pelo conector sob nome aj2_notification_authors; assinatura, definição, search_path vazio, anon sem EXECUTE e authenticated com EXECUTE verificados. Main avançada por fast-forward de 181dc4af379858ec9d6075c76c35f337c4190d9f ao candidato, sem force. Deployment único Production dpl_2P7NgwDsNrXrcGcaCCwyLoB2cYcE READY, SHA exato confirmado e promovido sem rebuild. Três domínios app.rotevo.com.br, app.metodoepc.com.br e metodo-epc.vercel.app conferidos individualmente após promoção. Rollback anterior dpl_M1oCREnr2sNrCGzgNVihL6fGtGMp READY, SHA 536f7a3f5a2c8d0175c24aba6c195e4f5d91be11. Logs error/fatal do novo deployment sem registros na janela 2026-12-05T19:59:37.611Z–20:14:37.611Z; não equivale a aceite operacional autenticado em produção. Um deployment nesta rodada, zero intermediários, uma aplicação SQL autorizada, nenhuma reexecução. git.deploymentEnabled=false preservado. Este registro posterior é exclusivamente documental, não altera o SHA publicado. Próxima etapa: revisão operacional pelo responsável, um ajuste por vez, sem ampliar escopo ou publicar sem autorização.

## Terceira rodada • Clientes e Projetos • 05/12/2026

Base reconciliada em 17199a0e3027a11bc544455ee5cf1b52f54be18f, um registro documental sobre a0d2947a3d3eb19470fab5ad33c7b92dca85a3a3. Produção conferida no deployment dpl_2P7NgwDsNrXrcGcaCCwyLoB2cYcE, READY. O deployment dpl_M1oCREnr2sNrCGzgNVihL6fGtGMp permanece disponível como versão histórica. O estado operacional abaixo se refere à branch feat/rotevo-clientes-projetos-aj3.

| Ajuste | Implementação |
| --- | --- |
| AJ-01 | Tabela de clientes com indicadores clicáveis, avatares, e-mail, contagem de projetos, pesquisa, filtros, ordenação e menu à esquerda. |
| AJ-02 | Pausa e reativação, arquivo reversível, lixeira de 30 dias, recuperação, purga controlada e auditoria. Tela de Arquivados e Lixeira no menu do perfil. Cliente e planejamento seguem ciclos independentes. |
| AJ-03 | Cadastro compacto, foto ou logomarca, cabeçalho e contatos com ícones, projetos vinculados e abas Serviços, Contratos, Drive e Acesso com visual padronizado. |
| AJ-04 | Tabela de projetos com título que abre o planejamento específico, foto do cliente, indicadores clicáveis, cores aprovadas, atualização real, pesquisa, filtros, ordenação e menu contextual. |
| AJ-05 | Criação direta de rascunho V5 com cliente existente ou nova empresa, mantendo capa e descrição. O endereço antigo da segunda etapa redireciona para o formulário único. |
| AJ-06 | Cabeçalho compacto, menu de documentos recolhível, seleção com fundo azul-claro e tarja azul, abas Editar e Visualizar e controles de formatação Tabler. Catálogo V5, editor e transições editoriais existentes preservados. |
| AJ-07 | Modo Apresentar amplia o conteúdo atual e inicia com menu de documentos recolhido. A abertura e o fechamento não disparam publicação ou salvamento, e a seleção e o rascunho permanecem na sessão. |
| AJ-08 | Painel lateral e menus contextualizados, campos compactos e mensagem de acesso em fundo claro. Fluxo manual Supabase e associação pelo client_id preservados. |

Fontes recuperadas: versão anterior deste registro, decisões textuais da conversa “Terceira rodada de refinamentos”, guia de identidade, Monday 11/12 e ClickUp 07/08. Os arquivos interativos dos protótipos e os documentos canônicos de estado da plataforma não estavam disponíveis nas fontes recuperadas. A conferência visual usou as especificações aprovadas e o design existente.

A migration 20261205213000_directory_lifecycle.sql foi testada em PGlite 0.6.1. Blob Git 7007b49d226c9a3e3c666778a97a6f4a1c9e1bba. O laboratório verificou as 18 FKs diretas conhecidas e consultou recursivamente as dependências indiretas. Validou recuperação, retenção, exclusão controlada, conflito de versão, autenticação administrativa, auditoria, RLS, dependências e criação V5 atômica. Os arquivos de teste estão em scripts/security/aj3-directory-lifecycle-isolated.mjs, scripts/security/aj3-directory-api.test.mjs e scripts/security/aj3-directory-browser.mjs.

A publicação depende de nova autorização, reconciliação do catálogo real e conferência do backup. Não houve SQL remoto, implantação, Preview, edição de dados reais, variáveis, secrets ou main nesta rodada. Consulte docs/operations/rotevo-aj3-publicacao-rollback.md.

Pacotes internos concluídos na branch de avaliação:

- P01 • Controles compartilhados das tabelas, indicadores, avatares e menus.
- P02 • Clientes, ficha do cliente, Projetos e criação direta de planejamento.
- P03 • Editor, Apresentar e painel de acesso.
- P04 • Ciclo de vida administrativo, migração, proteções e auditoria.
- P05 • Build, TypeScript, contratos de API, regressão, testes de persistência SQL e Chromium.

Validação automatizada: build Next.js com TypeScript aprovado, quatro testes específicos da API aprovados, regressão selecionada com 107 aprovações em 113 testes e as mesmas seis falhas reproduzidas no commit-base. Lint dos novos controles e rotas selecionadas aprovado. O Chromium executou o aplicativo compilado com respostas isoladas da infraestrutura, em 1440, 768 e 390 px, e gerou 16 capturas. Os testes SQL executaram separadamente em PostgreSQL descartável. Não houve simulação de aceite em produção nem teste ponta a ponta com Auth e Storage reais do Supabase.

## Homologação complementar AJ3 • 05/12/2026

Base direta de desenvolvimento: ecad52b6beb3fb9b919d3e4b7d60ff498e3705c2. Mantidas as entregas anteriores. Implementado o refinamento dirigido das tabelas, da ficha e do painel de acesso. O editor e o modo Apresentar foram mantidos. A avaliação visual toma as 16 capturas anteriores e as especificações escritas como referências disponíveis. Os protótipos interativos originais não foram recuperados.

### Disponibilidade e retenção

| Situação | Estrategista | Portal e recursos |
| --- | --- | --- |
| Cliente ativo ou pausado | Cadastro e projetos ativos continuam disponíveis. | A pausa é operacional. O vínculo de acesso e a política de compartilhamento permanecem. |
| Cliente arquivado ou na lixeira | Gestão do cadastro pelo ciclo de vida. Os projetos são independentes. | As rotas do portal e de recursos vinculados verificam a disponibilidade. Auth e vínculos permanecem gravados. |
| Projeto arquivado ou na lixeira | Sai da lista operacional, do editor e dos acessos diretos protegidos. Recuperação pelo ciclo de vida. | Sai da lista e da apresentação. As verificações de arquivos, colaboração, responsabilidades e notificações consultam a origem. |
| Lixeira antes de 30 dias | Recuperação ou pedido de exclusão definitiva com a confirmação EXCLUIR. | A purga permanece restrita a registros sem dependências ou conteúdo protegido. |
| Lixeira com 30 dias completos | Recuperação bloqueada. A exclusão continua explícita e usa as mesmas proteções. | Nenhum descarte automático. Uma exclusão confirmada não apaga vínculos, histórico ou objetos associados. |

As URLs assinadas emitidas antes de uma transição conservam a validade original, conforme o modelo vigente do Storage. A transição impede nova emissão quando a origem fica indisponível. A arquitetura de autenticação Supabase e o vínculo de acesso manual foram mantidos.

### Regressões preexistentes

Os seis resultados já reproduzidos na base ficam registrados, conforme solicitado. Asserções históricas acessadas pela execução anterior em Node:

1. Execution editor never shares unmarked tasks with the client.
2. Admin onboarding and meetings tabs use real project-bound editors.
3. Client access: created users always have client role.
4. Client access: missing Auth UID requires explicit reconciliation and prevents profile write.
5. Client access: successful response appears only after profile upsert handling.
6. V5 registry has 3 internal items and 16 unique presentation pages.

Não foi aberta correção para essas seis asserções. A homologação complementar usa uma execução direcionada. Consulte o workflow AJ3 complementar isolado e o procedimento de publicação e rollback para o status e limites da validação.

### Resultado final da homologação complementar

Candidato funcional homologado: 84698955fecf9611ff1adb5d2ed59837baa838dc. GitHub Actions 47575896487, job 145849011158, concluído com sucesso. Artefato 15956481882, com 26 PNGs e o manifesto resultado.json. SHA-256 do ZIP 92e2d1680cf392ae33b95eda84fba0fe2f59c39fe118a8054ca81a2b567f9f33.

- Supabase Auth, PostgREST, PostgreSQL e Storage reais executados em instância descartável sem vínculo com produção, com dados sintéticos. A instância foi descartada ao final.
- A comparação visual em Chromium incluiu estados carregados do Portal ativo, pausado, com projeto arquivado, e com cadastro arquivado ou na lixeira. Conferidos também os controles das tabelas em largura de 390 px, as quatro abas da ficha e o procedimento manual.
- A purga antecipada exigiu confirmação. O caso com idade sintética superior a 30 dias rejeitou a restauração e aceitou a purga confirmada do rascunho vazio. A purga do cliente com recursos vinculados foi recusada.
- TypeScript, lint focado, 27 testes direcionados e laboratório PostgreSQL adicional aprovados. As seis falhas históricas permanecem documentadas acima e ficaram fora da correção.
- Procedimento de contingência exercitado em loopback com resposta 503 e sem encaminhamento ao build anterior. A configuração da borda nos domínios reais é parte do preflight autorizado.
- O candidato fica elegível para avaliação de publicação controlada. A aplicação do SQL definitivo, a conferência de catálogo e backup de produção e a operação de publicação permanecem etapas de autorização separada.


## AJ3 • preflight de publicação interrompido pela R05 • 05/12/2026

- GitHub: main em 17199a0e3027a11bc544455ee5cf1b52f54be18f, ancestral direto na comparação do candidato 84698955fecf9611ff1adb5d2ed59837baa838dc. Candidato quatro commits à frente e zero atrás. git.deploymentEnabled=false. Workflow homologado 47575896487 consultado, SUCCESS, sem repetição dos testes.
- Vercel: produção a0d2947a3d3eb19470fab5ad33c7b92dca85a3a3, deployment dpl_2P7NgwDsNrXrcGcaCCwyLoB2cYcE READY. Os três aliases oficiais app.rotevo.com.br, app.metodoepc.com.br e metodo-epc.vercel.app foram conferidos individualmente e apontam para esse deployment.
- SQL: blob Git confirmado em 9a7a3d0b3bd8e52f77f5800e790a04e809b62941. Histórico remoto sem directory_lifecycle. Consulta somente de catálogo em transação read-only encontrou as cinco rotinas de base, RLS nas tabelas consultadas e 18 FKs diretas, sendo 12 RESTRICT, cinco CASCADE e uma NO ACTION. Objetos novos da AJ3 ausentes. Storage rotevo-private com acesso público desabilitado.
- Backup e R05: a evidência histórica de novembro não comprova um ponto atual recuperável nem a proteção dos objetos privados. O painel do Supabase solicitou autenticação para listar os pontos. A API da Vercel negou acesso à configuração ativa do firewall (404) e o painel solicitou autenticação. Sem evidência operacional de isolamento integral dos domínios oficiais e das URLs alternativas da origem, a R05 fica pendente.
- Decisão: preflight reprovado pelos dois requisitos operacionais ainda sem comprovação. Nenhuma migração aplicada, nenhum avanço de main, nenhuma alteração de borda, nenhum deployment ou promoção. O único registro gravado é documental na branch AJ3. Para retomar, comprovar backup recuperável anterior à mudança, proteção dos arquivos privados e contingência efetiva de borda, então repetir apenas as verificações de drift sujeitas a mudança.

## AJ3 • retomada do preflight • 08/12/2026

- GitHub confirmou main em 17199a0e3027a11bc544455ee5cf1b52f54be18f e fast-forward viável para o SHA homologado 84698955fecf9611ff1adb5d2ed59837baa838dc, quatro commits à frente e zero atrás. O candidato mantém git.deploymentEnabled=false e o SQL aprovado tem blob 9a7a3d0b3bd8e52f77f5800e790a04e809b62941.
- Os três domínios oficiais continuam no deployment dpl_2P7NgwDsNrXrcGcaCCwyLoB2cYcE, READY, SHA a0d2947a3d3eb19470fab5ad33c7b92dca85a3a3. A Vercel retornou 89 aliases do projeto e SSO no escopo all_except_custom_domains. O acesso à configuração do firewall continuou negado pela API. A cobertura dos domínios oficiais e das URLs alternativas por uma contingência com 503, no-store e sem encaminhamento ao build anterior segue sem comprovação.
- Consulta de catálogo em transação somente leitura confirmou 18 FKs diretas (12 RESTRICT, 5 CASCADE, 1 NO ACTION), RLS ativa nas duas tabelas raiz, 8 políticas em storage.objects e bucket rotevo-private privado. As colunas, as funções e a tabela de auditoria da AJ3 seguem ausentes. O histórico remoto segue sem a migration homologada.
- Os painéis pediram autenticação. Até a verificação atual, não foi comprovado um backup recuperável recente do banco nem a recuperação independente dos objetos privados do Storage. Nenhum teste da homologação anterior foi repetido.
- Status da retomada: R05 pendente. Nenhuma migração aplicada, nenhum avanço da main, nenhuma mudança de borda e nenhum deployment. O registro foi atualizado apenas na branch AJ3. O próximo passo é verificar os pontos recuperáveis e a proteção dos arquivos no Supabase e a capacidade de contingência de borda na Vercel, sem ativá-la no tráfego de produção.

### Evidência recuperada de 04/12 e diagnóstico complementar

- Foi recuperado o registro de 04/12/2026 da exportação manual do banco de produção. Os cinco arquivos SQL passaram na conferência de SHA-256 e o conjunto foi restaurado e consultado em laboratório local. A validação incluiu 22 registros do histórico de migrações. Isso comprova a recuperabilidade daquele ponto. A cópia era anterior às migrações registradas em produção em 05/12. Um ponto que cubra o estado de produção anterior à AJ3 continua sem comprovação.
- Produção tem oito objetos registrados em `rotevo-private`, com acesso público desativado. A homologação tem zero naquele bucket. A cópia independente, íntegra e recuperável dos arquivos privados da produção continua sem evidência. A privacidade do bucket e a recuperação do banco não comprovam a recuperação dos arquivos.
- O histórico recuperado aponta alerta de cota da organização em período de tolerância, com possível restrição em 16/12/2026, e alerta de CPU em produção. Uma leitura posterior de 04/12 apontou CPU em 0% naquele instante. A categoria de cota, o pico, a duração e a causa da CPU permanecem sem comprovação.
- As APIs retornam produção e homologação como ACTIVE_HEALTHY. O retrato PostgreSQL de produção mostrou 16 conexões de cliente para max_connections de 60 e 4 sessões aguardando locks em leitura pontual, sem prova de saturação de CPU. Na homologação foram 5 conexões e 0 esperas por locks. Os logs consultados não indicaram exaustão de conexões, disco cheio ou menção a cota nas fontes consultadas. Logs e estado do projeto não medem o consumo da organização nem a CPU histórica.
- Depois do login informado pelo operador, o navegador operacional ainda exibiu login nos dois painéis após recarga. A API Vercel manteve a negativa ao firewall. A contingência integral na borda continua sem comprovação. Nenhum backup de dados reais foi transferido, nenhuma alteração operacional foi feita e a publicação permanece suspensa pela R05.

### Capturas autenticadas dos painéis em 08/12

- O painel lateral do usuário está autenticado nos dois provedores. Essas abas não foram disponibilizadas ao ambiente operacional do agente.
- Supabase, organização Rotevo Marketing no plano Free, ciclo corrente: Log Ingestion 2,59 GB de 1 GB, egress 4,04 GB de 5 GB, banco 34 MB de 500 MB e arquivos 0,03 GB de 1 GB. O banner refere-se ao ciclo anterior e informa restrição a partir de 16/12/2026 se a organização continuar acima da cota. A captura confirma o excesso de ingestão de logs no ciclo atual. A métrica exata que disparou o aviso do ciclo anterior ainda depende do detalhamento do período.
- O aviso de CPU alta aparece no cartão Rotevo de produção. A visão geral não informa pico, duração ou causa. A Vercel mostra, nos últimos 30 dias, Deployments 3,16 GB de 10 GB, Functions Storage 2,77 GB de 10 GB e Fluid Active CPU 57 min 27 s de 4 h. Esse indicador da Vercel é independente da CPU do Supabase.
- As capturas gerais não comprovam um ponto atualizado de recuperação do banco, a recuperação independente dos objetos privados nem a cobertura da contingência na borda. R05 continua pendente. Nenhuma mudança de produção realizada.
