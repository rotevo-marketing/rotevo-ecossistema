# Issue 41 · Central de Tarefas e Visão Geral

A base publicada é `63d6aa237b3e2033f38f99046c61860b777517a0`, deployment `dpl_BQYrsWeiubJUiur81WWPdUdgewmJ` READY no domínio oficial. A migração da Issue #40, `20261202220732_ui3_client_responsibility_journey_issue_40`, consta no histórico hospedado. O candidato é desenvolvido na branch `feat/ui3-task-center-visual-refinement`.

## Atualização proposta para o Documento Mestre

As duas tabelas compartilham as células de situação e prioridade. Os menus usam a camada superior do navegador e mantêm navegação por teclado e foco no acionador. Situações operacionais, entregas e prioridades continuam registradas pelas APIs existentes. As transições que precisam de revisão ou confirmação usam o modal de atribuição. Tarefas internas conservam seu contrato de execução. Aprovações editoriais mantêm seu próprio fluxo. No modo de aprovador designado, o banco confirma a elegibilidade apenas no momento da decisão e a aplicação não dispõe de consulta autorizada para listar as pendências do destinatário atual. A Visão Geral exibe total indisponível nessa condição e encaminha para Conteúdo. Para liberar a contagem nesse modo, é necessária uma leitura server-side que aplique os mesmos predicados de vínculo, escopo por fase, versão e designação da RPC de decisão. Nenhuma mudança de esquema ou privilégio integra este candidato.

Hoje e atraso no Portal do Cliente contam atribuições em estados que permitem execução ou entrega, com prazo no fuso America/Sao_Paulo. A mesma condição alimenta a lista e o indicador. Feitas aguardam a equipe, e Validadas compõem a execução confirmada. No Estrategista, hoje e atraso usam as tarefas internas atribuídas à sessão. Aprovações da equipe abrem a fila existente de revisão de entregas.

A grade do cliente tem tarefa, responsável, situação, prioridade e prazo. A identificação de projetos permanece no agrupamento, filtro e detalhes. As tabelas se reorganizam em linhas empilhadas no celular. A seção de agenda saiu apenas da Visão Geral do cliente. O módulo Reuniões continua disponível pela navegação.

## Atualização proposta para o Estado Operacional Atual

Uma consulta hospedada somente leitura identificou 22 atribuições sem prioridade. Todas foram criadas antes da migração da Issue #40. O Portal do Cliente apresenta a ausência de prioridade em texto neutro. A equipe pode definir o valor individualmente pelo menu. O valor é armazenado pela mesma API da Issue #40, com condição de concorrência e evento operacional.

A entrega mantém os dados e o contrato da Issue #40, com homologação em GitHub Actions, Chromium e Supabase descartável. O guard de publicação, lockfile e diretório de migrações são verificados contra a base publicada. A Issue #41 concentra os registros de homologação e aprovação.
