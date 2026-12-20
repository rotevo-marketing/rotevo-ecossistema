# Lista de execução vinculada aos PDFs 01–03 e à autorização de 20/12/2026

Legenda: IMPLEMENTADO (código + verificação local) · PARCIAL · PENDENTE. Branch `candidato/evolucao-integrada-20261220`. Nada publicado.

| # | Item | Fonte | Estado |
|---|------|-------|--------|
| 1 | Poppins única; chips leves; foco visível | Aut. §2 | IMPLEMENTADO (verificado no lab) |
| 2 | Cliente como entidade principal nos rótulos | Aut. §4, Doc 03 P1 | PARCIAL (rótulos de Tarefas, Campanhas, Conteúdo, Operação; formulários internos pendentes) |
| 3 | Aprovação exige versão e material; erros específicos | Doc 03 P0, Aut. §8 | IMPLEMENTADO (gate no salvar; mensagens no Portal) |
| 4 | Planejamento por link externo (cadastrar, editar, copiar, abrir, liberar) + Portal | Aut. §5 | IMPLEMENTADO (testado no lab) |
| 5 | Diretório da Equipe: avatar R2 não derruba mais a consulta | Doc 03 P0 | IMPLEMENTADO (causa provável; confirmar em produção após publicação) |
| 6 | Ambiente do cliente: Cadastro, Campanhas, Financeiro, Arquivos, Histórico | Aut. §6 | IMPLEMENTADO (leitura agregada dos dados existentes; contratos detalhados dependem do Financeiro conectado) |
| 7 | Estados vazios orientativos no Portal (Contrato, Financeiro) | Doc 02 p.26–27 | IMPLEMENTADO |
| 8 | Agenda semanal às 07:00 | Doc 02 p.1.2 | IMPLEMENTADO |
| 9 | Contadores com escopo explícito (minhas) | Doc 03 P0 | PARCIAL (rótulo; unificação de fonte pendente) |
| 10 | Visão Geral: busca global, botão Criar, indicador Atrasadas (equipe) com o mesmo critério da Central de Tarefas | Aut. §3 | IMPLEMENTADO |
| 11 | Central de Tarefas: etapas com responsável e prazo (internas); pré-requisitos já existentes | Aut. §7 | PARCIAL (formulário simplificado e agrupamentos adicionais pendentes) |
| 12 | Campanhas × tarefas × criativos: vínculos existentes + selo da campanha na Central de Tarefas (mesmo registro) | Aut. §9 | IMPLEMENTADO |
| 13 | Financeiro: abas agrupadas; contratos e parcelas no Portal (homologado no lab com dados fictícios; migration local 20261220150000) | Aut. §10–11 | IMPLEMENTADO (produção depende de flags e autorização) |
| 14 | Conteúdo: modelos, legendas por canal, histórico de versões, duplicação; formulário completo preservado | Aut. §8 | IMPLEMENTADO |
| 15 | Onboarding (rótulo Cliente, modelo de 10 etapas existente), Reuniões (agenda 07:00), Notificações e Configurações (sem alteração funcional nesta rodada) | Aut. §12 | PARCIAL |
| 16 | Migrations locais reversíveis: 20261220150000_client_finance_contracts.sql (somente lab; NÃO aplicada em produção) | Aut. §13 | IMPLEMENTADO (local) |

## Correção de escopo (20/12/2026 13:59Z) — formulário de criação de conteúdo
- O formulário completo permanece, com todos os campos estratégicos, editoriais, criativos e operacionais. Nada é eliminado.
- A criação rápida (se implementada) será apenas opcional, para ideias e rascunhos. A proposta de "três campos" do Documento 03 fica revogada como substituição.
- Melhoria prevista: seções, hierarquia visual, campos condicionais, agrupamentos e melhor uso do espaço, sem remover informação.

## Verificação final desta rodada
- tsc limpo; next build --webpack aprovado; testes de contrato do repositório sem regressão (as suítes http-negative exigem stack local).

## Laboratório (somente local)
- Gate do Financeiro aceita http://127.0.0.1:<porta> sem VERCEL_ENV (produção sempre tem VERCEL_ENV). Flags do lab: ROTEVO_FINANCE_ENABLED=true, NEXT_PUBLIC_ROTEVO_FINANCE_MODE=local em e2e/tmp/lab-flags.env.
- Dados fictícios no lab: conta, contrato e 3 parcelas do cliente Aurora e uma despesa; linha de settings do Financeiro inserida no lab.
- Verificação final: tsc limpo, next build --webpack aprovado, todos os testes de contrato (exceto http-negative) aprovados.

## Verificações de fechamento (20/12/2026)
1. Notificações × Visão Geral: o sino é histórico de eventos; Aprovações na Visão Geral é o estado atual. Textos do sino não afirmam mais "aguardando" e o painel informa a diferença. CORRIGIDO.
2. Visão Geral: agenda financeira (vencimentos) já existia e funciona com Financeiro conectado; adicionada "Carteira de clientes" (atrasadas, aprovações, financeiro em atraso por cliente, mesmos critérios dos módulos). Conferido no lab (R$ 7.000,00 em atraso = 2 parcelas vencidas do Aurora). IMPLEMENTADO.
3. Campanhas × tarefas × criativos: vínculos gravados na campanha (validados no servidor), abertura da tarefa/conteúdo a partir da campanha e selo reverso na Central de Tarefas, sobre o mesmo registro. Conferido no lab. FUNCIONAL.
4. Migration financeira: cliente1 vê 1 contrato, cliente2 vê 0; acesso direto à tabela de contratos, snapshot administrativo e mutações negados a clientes; papel anônimo negado.
5. Gate do Financeiro: produção/preview/localhost/host falso/caminho/flag desligada negados; só 127.0.0.1:porta sem VERCEL_ENV ou ambiente aprovado passam.
6. Omissões remanescentes (P2/P3 do Doc 03, não essenciais): chip colorido no calendário, confirmações de cancelar/fechar, Arquivo/Lixeira em menu, filtros compactos do Portal (≤3) e ocultar módulos vazios no Portal. Notificações e Configurações preservadas sem alteração funcional.
