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
| 10 | Visão Geral: busca global e botão Criar contextual | Aut. §3 | IMPLEMENTADO (indicadores de carteira/vencimentos e fonte única de contadores permanecem pendentes) |
| 11 | Central de Tarefas: etapas com responsável e prazo (internas); pré-requisitos já existentes | Aut. §7 | PARCIAL (formulário simplificado e agrupamentos adicionais pendentes) |
| 12 | Campanhas × tarefas × criativos | Aut. §9 | PENDENTE (vínculos básicos já existem) |
| 13 | Financeiro: abas agrupadas (Receitas, Despesas, Contratos e serviços, Caixa e relatórios) | Aut. §10–11 | PARCIAL (conexão ao Portal exige flags/ambiente aprovado; não homologável no lab) |
| 14 | Conteúdo: duplicação como novo rascunho; formulário completo preservado | Aut. §8 | PARCIAL (modelos, legendas por canal e histórico de versões pendentes) |
| 15 | Onboarding, Reuniões, Notificações, Configurações, desempenho | Aut. §12 | PENDENTE |
| 16 | Migrations locais reversíveis | Aut. §13 | Nenhuma necessária até aqui |

## Correção de escopo (20/12/2026 13:59Z) — formulário de criação de conteúdo
- O formulário completo permanece, com todos os campos estratégicos, editoriais, criativos e operacionais. Nada é eliminado.
- A criação rápida (se implementada) será apenas opcional, para ideias e rascunhos. A proposta de "três campos" do Documento 03 fica revogada como substituição.
- Melhoria prevista: seções, hierarquia visual, campos condicionais, agrupamentos e melhor uso do espaço, sem remover informação.

## Verificação final desta rodada
- tsc limpo; next build --webpack aprovado; testes de contrato do repositório sem regressão (as suítes http-negative exigem stack local).
