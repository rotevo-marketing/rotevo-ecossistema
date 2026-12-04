# Rotevo | Pacote 02 de evolução operacional

## Base e persistência

Branch criada sobre o candidato homologado `ae784cc55d09df90c6a486265b197d6ad05900c3`. O desenho mantém a Central de Tarefas, o calendário editorial, a Visão Geral, os módulos e os contratos já homologados.

- Uma nova atividade interna é um registro de `executionTimeline`, com identidade, responsável autorizado, prazo, prioridade, instruções e referência. O campo interno `operationalParent` identifica a tarefa ou o conteúdo de origem. Criar a atividade não cria dependência nem altera o status do pai.
- O PATCH existente valida autorização, versão esperada, responsáveis, dependências e a nova relação no mesmo projeto. A atividade nasce confidencial. O vínculo exige pai preexistente e ativo e permanece imutável nas gravações posteriores. O arquivamento do pai não reescreve filhos ou histórico. A projeção pública por cliente não serializa o vínculo.
- Responsabilidades do cliente mantêm a persistência, autorização, entrega e validação existentes. As seções de participação reorganizam a interação sem reclassificar registros legados.
- Canal, formato, versão, datas, referências e aprovações editoriais mantêm seus contratos. Conversa mantém as rotas e estados existentes e ganha separadores por dia de São Paulo.

## Ausência de migração

A implementação usa o JSONB validado do projeto e os mecanismos existentes de colaboração. Nenhuma migração é necessária para este recorte. Para respostas encadeadas, comentários atribuídos e criação de tarefas a partir de mensagens, ainda é necessário um contrato de origem persistente e autorização por recurso. A futura proposta deve verificar autorização de leitura do recurso e da mensagem, impedir referências entre projetos, usar chave idempotente e prever rollback antes de disponibilizar ações. Nenhuma dessas ações foi exposta na interface.

## Homologação

O workflow da branch utiliza Linux, Chromium, Supabase local desvinculado e perfis sintéticos. As capturas de página inteira e os comparativos usam a mesma massa de teste para a base e o candidato, com 1.440, 768 e 390 px. O workflow confere a ancestralidade e o guard `git.deploymentEnabled=false`. A produção permanece separada do fluxo de desenvolvimento.

## Incremento 08 — integração de registros relacionados
As atividades internas vinculadas apresentam prioridade persistida, progresso real do checklist e acesso à referência HTTPS já cadastrada. A seção de origem permanece inicialmente aberta quando há vínculo com o registro pai, inclusive sem filhos. Histórico de tarefas passa a formatar horários em America/Sao_Paulo, alinhado à jornada de responsabilidades. Nenhum novo registro, contrato, permissão ou migração. Recursos avançados de colaboração seguem pendentes; validação integrada do incremento pendente.
