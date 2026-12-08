# Estabilização editorial e desempenho da Rotevo

Candidato independente, baseado no commit publicado `a0d2947a3d3eb19470fab5ad33c7b92dca85a3a3`. O SHA homologado da AJ3 permanece `84698955fecf9611ff1adb5d2ed59837baa838dc`. A suspensão da AJ3 pela R05 continua vigente.

## Causa e evidência de produção

A auditoria de 08/12/2026 encontrou aproximadamente 459–505 novas execuções por segundo do comando de contexto da transação do PostgREST, acompanhado de 460–504 rollbacks/s. Esse comando executa em cada tentativa de transação. Uma amostra de atividade mostrou cinco sessões bloqueadas, com a RPC `rotevo_editorial_workflow_decide` e contenção de linha em `planning_projects`. A consulta de logs agrupou 49.173 rejeições `Content unavailable` e 36.600 `No pending idea approval request`, geradas pela aplicação sob o SQLSTATE `40001`.

A reprodução com PostgREST 14.18 confirmou que o próprio servidor repete a transação quando a RPC usa `40001` para uma rejeição determinística. Uma requisição HTTP isolada gerou 2.596 rollbacks na janela amostrada. A tentativa do cliente encerrou por timeout. O diagnóstico oficial descreve o mesmo mecanismo. [Supabase](https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b)

A origem HTTP inicial em produção permanece sem atribuição. O recorte acessível da borda não retornou chamadas da RPC alvo e o agrupamento da Vercel não permitiu correlacioná-las. A rota Next.js passa a marcar seus encaminhamentos com `X-Client-Info`, sem registrar tokens ou parâmetros. Esse valor é telemetria e requer correlação. O histórico não permite quantificar quanto da CPU ou da ingestão de logs será reduzido em produção.

## Alterações

- A RPC devolve conflito de negócio com HTTP 409 e sem exception para decisões rejeitadas. Valida o conteúdo antes de disputar o lock de linha, impede tentativas paralelas para o mesmo projeto, conteúdo, versão e fase com lock consultivo transacional e repete as validações necessárias após bloquear a linha. A transação preserva a gravação conjunta da decisão, ajustes, histórico e notificações. O cliente atualiza a visualização após conflito.
- O portal agrupa GETs simultâneos equivalentes no mesmo contexto de autenticação, aumenta o intervalo de duas leituras recorrentes para 60 segundos e usa espera progressiva na confirmação de leitura após falhas transitórias. Os gatilhos de foco e mudança operacional continuam ativos. A paginação de notificações não repete a consulta de contagem.
- A listagem administrativa usa metadados e a capa quando a entrada é pelas áreas de listagem. Os módulos que editam projetos continuam carregando o documento antes de renderizar. O portal recebe apenas os campos operacionais exigidos pela projeção existente. A nova RPC de leitura é exclusiva de `service_role` e a rota deriva o cliente do perfil autenticado. A consulta anterior, com o mesmo filtro de cliente, é usada durante a implantação apenas se a API informar que a função ainda não está disponível.

## Homologação isolada

PostgreSQL 17.12 e PostgREST 14.18 locais, dados sintéticos, mesma fixture antes e depois. O script `scripts/security/editorial-performance-lab.mjs` exige habilitação explícita do laboratório, conexões loopback e uma instância descartável PostgreSQL. Recebe a pasta de dependências de laboratório com o pacote `pg` e o binário local de PostgREST por `ROTEVO_PERF_NODE_MODULES` e `ROTEVO_PERF_POSTGREST`. As portas locais padrão são 55321 e 55322, com a segunda instância HTTP em 55323. O laboratório usa os testes SQL editoriais existentes como fixture e substitui a RPC pela versão publicada ou pela migração exata do candidato.

| Medida | Base publicada | Candidato |
| --- | ---: | ---: |
| Lote SQL com 96 chamadas, oito conexões e lock externo de 500 ms | 556 ms | 20 ms |
| Latência p95 do mesmo lote | 508 ms | 5 ms |
| Rejeições com exception `40001` no lote | 96 | 0 |
| Rollbacks observados após uma chamada HTTP em 1,2 s | 2.596 | 0 |
| Resposta à chamada HTTP | Timeout do cliente | 409 com conflito de negócio |
| JSON de origem retornado na fixture do portal | 100.081 bytes | 504 bytes |

Em 24 requisições concorrentes válidas da mesma operação, uma foi gravada, 23 receberam 409 e foi persistido um evento. A negação entre clientes, o bloqueio por redefinição de senha, a projeção exclusiva do serviço e a aprovação separada de outra fase foram verificados. As medidas representam o laboratório. A proporção do JSON depende do conteúdo de cada projeto.

A comparação de regressão dos contratos selecionados detectou cinco falhas idênticas no commit publicado e no candidato. A base passou 90 de 95 casos e o candidato passou 91 de 96. O teste adicional cobre o fallback limitado à função ausente com preservação do cliente autenticado. As cinco falhas preexistentes são duas asserções de interface sobre compartilhamento e editores operacionais e três asserções históricas de cadastro de acesso. TypeScript e build local com configuração sintética passaram.

## Cota e decisão de publicação

O log do período não identifica a categoria que disparou o aviso referente ao ciclo anterior. A evidência do painel mostrava, no ciclo corrente, 2,59 GB de ingestão de logs para 1 GB e egress de 4,04 GB para 5 GB. A documentação registra prazos e condições diferentes para ingestão de logs e egress. A data de 16/12/2026 deve ser confirmada com o detalhamento do ciclo e o aviso de faturamento. A correção reduz novas rejeições registradas como erros e não subtrai o volume já acumulado. Priorizar a intervenção aprovada neste fluxo, acompanhar o consumo por projeto e serviço e abrir uma consulta sem custo ao suporte se o aviso continuar sem indicar a cota responsável. Não desativar logs de segurança. [Logs Ingest](https://supabase.com/docs/guides/platform/manage-your-usage/logs-ingest) · [Egress](https://supabase.com/kb/faqs/platform/exceed-egress-quota)

Recomenda-se publicar a estabilização independentemente da AJ3, após autorização, backup válido e preflight específico. O aplicativo pode preceder a migração graças à compatibilidade explícita. Conferir a aplicação da migração e a atualização do cache de esquema e então medir, em janelas iguais, rollbacks/s, chamadas da RPC e seu emissor, CPU, sessões em espera, logs e egress. A versão publicada anteriormente pode ser retomada com a migração ainda instalada, mas sua rota traduz o novo código de conflito como erro genérico. Preservar a correção SQL para evitar reintroduzir o loop e verificar a resposta editorial nesse cenário. A integração posterior com a AJ3 deve preservar seus filtros de ciclo de vida na projeção do portal e ser homologada separadamente.

Esta operação não aplicou SQL em produção, alterou dados reais ou avançou a main. Nenhum deployment foi criado.
