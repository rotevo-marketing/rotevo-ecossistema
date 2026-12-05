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

## Homologação visual integrada P03/P04
Workflow 47461578406: ambos jobs SUCCESS, build anterior preservado e SQL aprovado. Novo workflow visual isolado baseado na Issue #41, com capturas em seis larguras e contas sintéticas, sem execução dos testes anteriores. Build local necessário para servir Chromium com flags e endereço loopback. Candidato funcional imutável d31a1b0; somente infraestrutura de evidência adicionada. Aprovação visual depende de inspeção das capturas reais. Sem deployment ou aplicação remota.

## P03/P04 — correção visual focal
Artefato 15907187672 (90 arquivos) preservado. Workflow 47462986311 falhou na localização do conteúdo legado no cliente. Nova execução focal: estrategista sintético provisionado antes do build e habilitado somente no banco descartável e allowlist local; captura editorial seleciona explicitamente Lista, sem depender do texto do calendário mensal; tabela editorial mobile mantém largura mínima e rolagem interna. Candidato original d31a1b0 preservado; único delta funcional CSS, ainda não homologado. Nenhuma alteração SQL de produção, deploy ou repetição dos testes P04.
