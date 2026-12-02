# Jornada operacional das responsabilidades do cliente

Base de produção confirmada no domínio oficial. Commit `c78d593df4ea9a7bc509db45bbaf0ac41a703c58` e deployment `dpl_ELfz8Xf3Jm6KSnRWy1W4ASbv4dNM` em READY. Continuidade registrada na [Issue #40](https://github.com/rotevo-marketing/rotevo-ecossistema/issues/40).

## Documento Mestre

As responsabilidades formais continuam em `rotevo_workflow.client_action_assignments`. As linhas sintéticas da Central apenas representam atribuições que a API devolveu para a conta autenticada. O modal usa o UUID persistido para buscar entregas, eventos e mensagens. Títulos e itens de checklist do registro de origem passam pela projeção já autorizada. Para uma tarefa, o tema e o checklist exigem o compartilhamento explícito do registro e, no checklist, de cada etapa.

| Estado persistido | Cliente | Estrategista |
| --- | --- | --- |
| `pending` | Pendente | Pendente |
| `in_progress` | Em andamento | Em andamento |
| `submitted` | Feito | Aguardando validação |
| `in_review` | Feito | Em revisão |
| `correction_requested` | Em andamento com aviso de ajustes | Ajustes solicitados |
| `validated` | Validado | Validado |
| `cancelled` | Fora da lista ativa, conforme o filtro vigente | Cancelado |

O cliente inicia a atividade ou registra a entrega quando puder concluí-la. A equipe autorizada pode iniciar a revisão, solicitar ajustes com justificativa, validar a tentativa vigente e cancelar responsabilidades abertas. Um reenvio grava nova tentativa. A transição de revisão mantém o status editorial da origem. As mutações verificam a sessão, o vínculo do cliente, a origem e versão elegíveis e as permissões da equipe. O banco usa bloqueio por responsabilidade e chaves idempotentes nas entregas e nas mensagens.

Gravação de vídeo exige link do Drive. Envio de material exige HTTPS e aceita links do Drive. Fornecimento de informações exige resposta escrita com link complementar opcional. Revisão usa confirmação, parecer opcional e link complementar. Outra responsabilidade admite confirmação e campos opcionais. Os registros existentes continuam com as entregas e os links anteriores.

A conversa reutiliza o componente, o armazenamento, o limite de mensagens, a identificação visual do autor e a infraestrutura de notificações da plataforma. A chave de escopo distingue conversa da atribuição de conversa da origem. Conversas legadas permanecem nos recursos em que foram gravadas. Entrega e validação preservam a conversa. O cancelamento encerra novos envios na atribuição.

Na aba Atividade, criação, atribuição, entregas e decisões vêm dos registros persistidos existentes. Início da execução, início da revisão e cancelamento são gravados na mesma transação da alteração. Prazos aparecem em histórico quando houver evento formal gravado. A versão atual carece de um fluxo de edição do prazo da atribuição. O painel contabiliza atraso da parte do cliente somente em estados que ainda permitem entrega. Somente Validado incrementa a execução concluída.

## Consolidação da prioridade e da participação

A prioridade própria da atribuição usa Baixa, Normal, Alta ou Urgente. O formulário oferece Normal ao preparar uma responsabilidade nova. A coluna SQL é opcional e preserva a ausência de informação em legados. O rascunho mantém o valor no registro privado do projeto, e a atribuição guarda a prioridade em sua própria linha. A equipe pode editar a prioridade com controle de concorrência. O histórico registra o valor anterior, o novo valor, a autoria e o horário na mesma transação. A projeção do cliente apresenta a prioridade sem controle de edição.

O editor mostra a participação após os dados do conteúdo e reúne o controle de compartilhamento na mesma seção. No conteúdo existente, Salvar rascunho grava apenas a preparação junto à versão persistida. Para conteúdo novo, grava a origem como privada quando os campos obrigatórios estão completos. Antes disso, os campos da responsabilidade permanecem na preparação do formulário. Atribuir usa o conteúdo já confirmado quando está atualizado. Quando a origem precisa de gravação, o editor identifica a etapa de salvamento antes de registrar a atribuição.

Pendente usa vermelho nos dois portais. Em andamento usa azul, Feito e Aguardando validação usam âmbar, Em revisão usa roxo no painel da equipe, Ajustes solicitados usa laranja e Validado usa verde. O alerta de prazo vencido é complementar e considera a etapa de execução do cliente.

As RPCs de criação, consulta, movimentação e conversa reavaliam a origem elegível. Uma alternativa para atribuir sem compartilhar o conteúdo inteiro é separar a concessão da responsabilidade da projeção do calendário. Essa evolução precisaria limitar os dados de origem retornados à conta atribuída e revisar consultas, mensagens, entrega, notificações e revogação. A regra atual de compartilhamento permanece vigente para conteúdo.

A conferência somente leitura de 02/12/2026 confirmou que o esquema hospedado contém as tabelas e assinaturas de base, com RLS ativo, cinco triggers operacionais e registros legados. A prioridade e as RPCs complementares serão aditivas. A assinatura original de criação é preservada para compatibilidade com a Issue #39. A nova chamada delega a autorização e a idempotência de criação à função existente.

## Estado Operacional Atual

O candidato depende da proposta `docs/security/sql/ui3-client-responsibility-journey-PROPOSAL-ONLY.sql`. O laboratório usa Supabase isolado e os portais reais em Chromium. A proposta fica fora de `supabase/migrations` até aprovação específica do banco. As permissões diretas das tabelas privadas e a política de escopo das aprovações editoriais continuam vigentes.

O canal de notificações mantém a lista de destinatários elegíveis da instalação. O cliente recebe os avisos quando a conta está habilitada. A equipe recebe registros para os responsáveis elegíveis. A caixa da equipe continua condicionada à autorização de notificações configurada. O deep link encaminha à responsabilidade formal nos dois portais.

## Aplicação e rollback

1. Conferir o SHA publicado, o deployment de rollback e as definições hospedadas das funções e restrições alteradas. Validar a compatibilidade de nomes e cláusulas com o laboratório. Conferir os dois ambientes antes de aplicar a proposta.
2. Após autorização específica, preservar uma cópia das definições atuais, revisar o diff SQL e aplicar a transação homologada. Verificar privilégios, isolamento e integridade em leitura. Os registros legados ficam intactos.
3. Após autorização de publicação, implantar um único candidato em Production. Se ficar Staged, promover o mesmo build.
4. Para rollback da aplicação, promover o deployment anterior em READY. Conservar as tabelas e funções compatíveis durante a contenção para preservar entregas sem arquivo, histórico e mensagens já escritos.
5. Um rollback de esquema completo exige comparar dados gravados após o corte. Havendo prioridades, movimentações, mensagens ou entregas gravadas com o contrato novo, conservar esses dados e usar correção compatível. A restauração de funções e restrições exportadas no preflight exige revisão e autorização próprias. A reversão da aplicação preserva essas estruturas e os registros escritos.
