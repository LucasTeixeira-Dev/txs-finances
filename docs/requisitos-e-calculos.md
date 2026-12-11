# TxS Finances — Requisitos, Cálculos e Modelo de Dados (v0.14)

> Status: **aprovado; Fase 1 (MVP) concluída e em uso** · 10/12/2026
> Arquivos: `supabase/migrations/` (modelo e cálculos, uma migration por mudança) · `supabase/tests/0001_calculos.sql` (335 verificações, incluindo bloqueios de regra e isolamento entre carteiras, todas passando)

**Histórico**
- v0.1: requisitos iniciais e modelo.
- v0.2: nome definido, nada criado automaticamente, cor por pessoa, aba Contas fixas, exportação para xlsx e especificação completa dos cálculos.
- v0.3: cor fixa por usuário e só nos cartões; aba **Entrada mensal** separada; aba **Exportar** (período, xlsx/pdf, filtros); investimentos no resumo; saldo da conta considera só até hoje.
- v0.4: aba **Gastos mensais** (saídas do mês no formato da planilha), "Pago" = soma dos lançamentos, situação **pendente** e "ainda falta sair neste mês". Filtro Investimentos e período por mês confirmados.
- v0.5: renda **fixa / variável / avulsa**; aba **Contas** com Contas fixas e **Contas mensais** (variáveis, lembrete sem valor); planejado da renda = fixa + o que já foi lançado; atualização automática.
- v0.6 (revisão de usabilidade): menu com 7 itens. **Início** (ex-Painel, enxuto, com "Ver detalhes do mês"); **Contas do mês** › A receber | A pagar; **Planejamento** › Plano do mês (Orçamento + Gastos mensais numa tela só) | Caixinhas (ex-Previstos); **Dívidas e metas** com sub-abas; **Exportar** dentro de Configurações; Como usar vira "Ajuda". O mês escolhido continua ao trocar de aba. Os endereços antigos redirecionam. Nenhuma regra de cálculo mudou.
- v0.7: **contas a pagar e a receber** com o mesmo cadastro e três tipos: **fixa** (se repete com o mesmo valor), **variável** (se repete, o valor muda; ex-"conta mensal") e **avulsa** (uma vez só, com valor e data). A renda também pode ser variável ou avulsa a receber. A renda variável só conta no planejado depois que entra. No Início, as avulsas a pagar ainda não pagas entram em "Contas fixas e avulsas pendentes" (migrations `tipo_avulsa`, `pagar_e_receber`, `avulsa_um_mes` e `avulsas_pendentes`). O saldo inicial da conta passa a ser o do começo do dia: o que for lançado nesse dia já mexe no saldo (migration `saldo_inicio_do_dia`).
- v0.8: contas e cartões podem ter o **mesmo nome com titular diferente** (ex.: "Banco do Brasil" de cada pessoa). Quando o nome se repete na carteira, telas, avisos e exportação mostram **"Nome · Titular"** (primeiro nome) ou "Nome · carteira" se não houver titular. Nome que não se repete continua igual (migration `nome_por_titular`). Contas e cartões aparecem separados por titular. Menu com 8 itens: **Dívidas** e **Metas** viram itens próprios (e dois cards no Início). Na aba Cartões, as compras da fatura ficam no pop-up **Ver compras**.
- v0.9: **caixinhas removidas** (ninguém usava e se confundiam com as metas). O planejado da categoria é o valor digitado no Planejamento ou, sem ele, as contas fixas e avulsas da categoria; cada subcategoria tem a própria linha. O Planejamento volta a ser uma tela só (migration `remover_caixinhas`). **Guardar numa meta** leva o dinheiro para a conta da meta (ou só o marca, se a meta fica na mesma conta ou não tem conta): o dinheiro continua nas contas e sai do disponível uma vez só (C10/C19). Botões lado a lado, Pagar fatura num pop-up e sem "Informar valor do banco". Ajuda e Primeiros passos reescritos.
- v0.10: a **conta variável a pagar** (luz, água) passa a ter **valor planejado**: ele entra no planejado da categoria, nas pendências e no disponível; ao pagar, digita-se o **valor real pago** e a tela mostra a diferença. O planejado muda por "Novo valor a partir de…". As variáveis antigas, sem planejado, continuam pelo último valor pago até alguém informar um em Editar. A renda variável segue sem valor (migration `variavel_com_planejado`). Conta paga fica travada no mês (sem Editar, Novo valor e Excluir): para corrigir, cancela-se o lançamento.
- v0.11: **Para confirmar** (RF27a). No dia do vencimento, a conta a pagar ou a parcela de dívida não paga vai para o topo do Início e da página do sino com **Confirmar pagamento** (data de hoje; vencida, a data é informada) e **Não confirmar**: "Não foi cobrada este mês" (sai do mês, do planejado e do disponível) ou "Lembrar amanhã". Os avisos de "vence amanhã" também podem ser confirmados. Tabela `ajustes_mes` e situação **não cobrada** (C14) (migration `confirmar_pagamentos`).
- v0.12: **dívidas por acordo e parcelas, sem juros** (RF19, RF19a, C09). Saem a taxa de juros, a estimativa de juros do mês, os prazos pela tabela Price e o alerta "parcela não cobre os juros". Entram valor original (obrigatório) e valor do acordo (opcional: com ele o saldo conta a partir do acordo e aparece a economia), número de parcelas, parcelas já pagas antes e a contagem "3 de 10 pagas · faltam 7". Pagar dívida também pela opção **Dívida** em Lançamentos, que sugere a próxima parcela; Lançamentos mostra Despesas e Dívidas pagas separadas. As dívidas que já tinham parcela ganham o número de parcelas pelo acordo ÷ parcela (migrations `dividas_acordo_parcelas` e `dividas_valor_acordo`). Parcela marcada como não cobrada tem Desfazer em Dívidas.
- v0.13: **comprovantes de pagamento** (RF11a), opcionais: foto ou PDF ao pagar conta ou dívida e no novo lançamento; depois, "Anexar comprovante" na lista de Lançamentos. Bucket privado `comprovantes` (até 4 MB por arquivo, 100 MB por carteira, só membros da carteira), aberto por URL assinada de 60 s (migration `comprovantes`). Sai o **Cancelar/Reativar** de lançamento: para tirar, Excluir. Todos os botões passam a ter o mesmo tamanho.
- v0.14: **Início enxuto** (RF22, RF22a). O Início fica com Para confirmar, avisos, primeiros passos, saldo em contas, disponível para gastar e renda × saídas dos últimos 6 meses (sempre o mês de hoje, sem seletor). Cada tela ganha no topo um gráfico de 6 meses e, ao lado, o detalhe do mês (A receber, A pagar, Cartões, Dívidas, Metas, Lançamentos); o Planejamento ganha um resumo mais enxuto. Sai o "Ver detalhes do mês". Nenhuma regra de cálculo mudou, sem migration; o previsto de A receber e A pagar deixa de contar as contas não cobradas, como já fazia o resumo do mês.

---

## 1. Visão geral

Plataforma web para o casal controlar o dinheiro da casa no modelo **pote único**: a renda dos dois entra no mesmo caixa, e todas as contas, faturas e dívidas saem dele.

**Princípios**
1. **Nada contado em dobro.** Compra no cartão é consumo; pagar a fatura é só dinheiro saindo da conta. Transferência entre contas próprias não é receita nem despesa.
2. **Tudo é preenchido pelo casal.** A plataforma não cria categorias, lançamentos nem orçamentos sozinha. O banco gera apenas **dados derivados** de algo que vocês lançaram: as parcelas e as faturas de uma compra.
3. **Os cálculos ficam no banco.** Funções e views do Postgres calculam os números. Assim, painel, exportação e o futuro agente de IA usam exatamente a mesma conta.
4. **Privacidade por padrão** (LGPD).

## 2. Decisões

| Tema | Decisão |
|---|---|
| Nome | **TxS Finances** |
| Stack | Next.js (App Router, TypeScript) + Supabase (Postgres, Auth, RLS) |
| Hospedagem | Vercel (app) + Supabase (banco/auth) |
| Acesso | Um login para cada um, ambos vendo o mesmo pote |
| Cadastro | Do zero, com onboarding manual. **Nada é semeado** |
| Cor por pessoa | Cada usuário tem uma **cor fixa**, definida na entrada e sem edição. A cor aparece **só nas compras de cartão** (quem usou o cartão) |
| Compras no cartão | Lançadas uma a uma, com cartão, categoria, nº de parcelas e quem usou (na cor da pessoa) |
| Orçamento por categoria | **Inclui o cartão.** O cartão entra no mês de vencimento da fatura |
| Contas do mês | Duas sub-abas, **A receber** e **A pagar**, com o mesmo cadastro e três tipos: **fixa** (se repete com o mesmo valor), **variável** (se repete e o valor muda: a pagar tem **valor planejado** e o real é digitado ao pagar; a receber não tem valor e é digitada ao receber) e **avulsa** (uma vez só, com valor e data). Fixas e variáveis valem até serem removidas e **não geram registros** (aparecem por cálculo). No cartão, o "Pagar" lança uma compra 1×. A receber também mostra **quanto o casal ganhou no mês** (ex-aba Entrada mensal) |
| Renda no planejado | Planejado = rendas fixas e avulsas a receber + rendas variáveis e entradas **já recebidas** no mês. Nada de previsão de renda incerta |
| Atualização | Como numa planilha: cada inclusão ou edição salva recalcula tudo na hora, sem botão de "atualizar", e a tela do outro membro também se atualiza |
| Planejamento | **Plano do mês** (ex-Orçamento + Gastos mensais numa tela só): planejado × **o que saiu no mês**, no formato das abas de mês da planilha (despesas da casa, cartões, dívidas, reservas, dinheiro livre). O "Pago" de cada categoria é a **soma dos lançamentos**. |
| Dinheiro livre | Conta pessoal de cada um. O casal vê só o **total transferido** |
| Exportação | Aba Exportar: período por mês (mês inicial → mês final), formato **xlsx ou pdf** e filtros do que incluir. O filtro Investimentos traz metas + contas de investimento (o módulo completo fica para a fase 4) |

## 3. Escopo por fase

| Fase | Entrega |
|---|---|
| **1. MVP** ✅ concluída | Login, carteiras e membros, cadastros, lançamentos, cartões, contas do mês (a pagar e a receber: fixa/variável/avulsa), planejamento (plano do mês), dívidas, metas, Início com indicadores e avisos, histórico, exportação xlsx/pdf |
| 2. Automação | Importação de extratos/faturas (OFX/CSV), categorização por regras, Radar Financeiro |
| 3. Agente de IA | Chat que consulta os dados reais (somente leitura) usando as mesmas funções de cálculo |
| 4. Integrações | Open Finance, investimentos, patrimônio completo |

---

## 4. Requisitos funcionais do MVP

### Acesso e casa
- **RF01** Cadastro e login por e-mail (Supabase Auth).
- **RF02** Quem cria a casa vira admin e escolhe a própria cor.
- **RF03** O admin adiciona o outro membro pelo e-mail, depois que a pessoa criar a conta, e define a cor dele. Duas pessoas da casa não podem ter a mesma cor.
- **RF04** Cor e papel são **fixos**: ninguém altera pelo app.
- **RF04b** O admin pode **excluir a carteira** (Configurações → Membros). Antes, a tela oferece baixar tudo em xlsx (todas as seções, todos os meses com dados, em arquivos de até 24 meses). Para confirmar, digita-se o nome da carteira. Apaga a carteira e tudo dela, inclusive o histórico de alterações (`fn_excluir_casa`); as contas de login continuam.

### Onboarding (cadastro inicial, tudo manual)
- **RF05** Assistente em passos: casa → membros e cores → contas com saldo inicial e data → cartões → categorias → contas a receber → contas a pagar → dívidas → metas. Cada passo pode ser pulado e retomado depois. A carteira nova abre direto no assistente (`/primeiros-passos`), que usa os mesmos formulários das telas. Um passo conta como feito quando tem pelo menos um cadastro (membros: duas pessoas). O Início mostra o card enquanto falta algum passo, com **Continuar de onde parei** e **Não mostrar mais**; esconder vale para a carteira toda, em qualquer aparelho (`casas.primeiros_passos_ocultos_em`), e dá para mostrar de novo no próprio assistente.

### Cadastros
- **RF06** Contas: corrente, poupança, carteira, investimento e livre (pessoal, com titular). O nome só não pode se repetir com o mesmo titular; nome repetido aparece como "Nome · Titular".
- **RF07** Cartões: nome, titular, limite, dia de fechamento, dia de vencimento e conta de pagamento padrão. Mesma regra de nome das contas.
- **RF08** Categorias de receita e despesa, marcadas como essencial ou não, com cor e subcategoria opcionais.

### Lançamentos
- **RF09** Tipos: receita, despesa, transferência, pagamento de fatura, pagamento de dívida, aporte e resgate de meta.
- **RF10** Lançamentos de conta não têm responsável nem cor. Quem digitou fica registrado na auditoria.
- **RF11** Status: efetivado (o app só cria efetivados) e só efetivados entram nos números. Para tirar um lançamento, **Excluir** (apaga de vez; fica no Histórico). O botão Cancelar/Reativar saiu na v0.13; o status `cancelado` continua no banco e, se existir, é ignorado nos cálculos. **Agendar** = lançar com data futura: aparece como "Agendado" e só entra no saldo quando a data chega. O status `previsto` existe no banco, mas não é usado pelo app.

### Cartões
- **RF11a** Comprovante (opcional): um arquivo por lançamento, foto (reduzida no aparelho para até 1600 px, sem os metadados de localização) ou PDF até 4 MB. Fica na pasta da carteira no Storage, que só os membros dela leem, enviam e apagam; a cota é de 100 MB por carteira, somada pelo tamanho real dos arquivos. Excluir o lançamento (ou a carteira) apaga o comprovante. Compras no cartão não têm comprovante (a fatura cumpre esse papel).
- **RF12** Compra lançada uma a uma: cartão, data, descrição, categoria, valor total, nº de parcelas (1–60) e **quem usou** (por padrão, quem está logado).
- **RF13** A lista mostra a parcela como "x/N" na **cor de quem usou**.
- **RF14** Estorno ou crédito: compra com valor negativo.
- **RF14a** Compra cadastrada no meio (ex.: 10× com 3 já pagas antes do app): informar as parcelas já pagas; só as restantes são criadas, cada uma na fatura certa (1ª fatura + número − 1).
- **RF15** Faturas com o total das compras lançadas, pago, falta pagar e situação. Com tudo lançado, o total é igual ao do banco. (O "valor informado pelo banco" saiu da tela na v0.9; a coluna continua no banco, sempre vazia.)

### Contas do mês (A receber + A pagar)
- **RF16** Um cadastro só para pagar e receber: descrição, **tipo** (fixa, variável ou avulsa), categoria, valor (fixa e avulsa; **valor planejado** na variável a pagar), dia de vencimento (fixa e variável) ou **data** (avulsa), forma (conta ou cartão; cartão só a pagar), conta ou cartão, quem usa (só no cartão) e mês de início.
- **RF17** **Fixa** (aluguel, salário): aparece todo mês **com o valor**. **Variável** (luz, água, comissão): aparece todo mês; a pagar, com o **valor planejado** (estimativa); a receber, **sem valor**, com o último valor recebido de referência. **Avulsa** (IPVA, um freela combinado): aparece **só no mês da data**, com o valor.
- **RF17a** Fixa e variável valem a partir do mês de início até serem **removidas** (remover grava o último mês, `fim_mes`, para preservar o histórico). A avulsa é **excluída** (se ainda não foi paga ou recebida) e tem valor e data editáveis.
- **RF18** "Pagar"/"Receber" abre o lançamento já preenchido; na variável a pagar, o valor vem preenchido com o planejado e a pessoa troca pelo **valor real pago**; na renda variável, o valor é digitado. A pagar no cartão abre uma compra 1×. A plataforma impede pagar ou receber a mesma conta duas vezes no mesmo mês. Enquanto não for feita, a conta fica **pendente** (ou **atrasada**, depois do vencimento).
- **RF18a** O lançamento recebido herda o tipo da renda (fixa, variável ou avulsa). Dinheiro que entrou sem estar cadastrado é lançado à mão ("Registrar entrada que já caiu"), como variável ou avulsa.
- **RF18c1** A receber mostra o previsto (fixas e avulsas), o que falta receber e o total do mês por tipo; A pagar mostra o previsto (variáveis pelo planejado; sem ele, pelo último valor), o já pago e o que falta pagar.

### Gastos do mês (Planejamento › Plano do mês, ex-Gastos mensais · saídas do mês)
Uma tela por mês (◀ mês ▶), no formato das abas Nov 2026, Dez 2026… da planilha:
- **RF18d** **Cabeçalho:** entradas do mês (vindas da Entrada mensal), total de saídas, **sobra do mês** e **ainda falta sair neste mês**.
- **RF18e** **Despesas da casa:** uma linha por categoria com Planejado · Pago (conta) · Cartão · Total · Diferença · Situação. Ao abrir a categoria, aparecem os itens: cada Pix, boleto ou débito e cada parcela de cartão (cartão, "x/N" e a cor de quem usou).
- **RF18f** **Cartões:** faturas que vencem no mês, com Previsto · Fatura do banco · Pago · Falta pagar · Situação.
- **RF18g** **Dívidas:** Planejado · Pago no mês · Saldo.
- **RF18h** **Reservas e metas:** Planejado · Depositado · Saldo acumulado.
- **RF18i** **Dinheiro livre de cada um:** Planejado · Transferido.
- **RF18j** O "Planejado" é editado na própria aba (grava no orçamento do mês). O "Pago" nunca é digitado: vem sempre dos lançamentos.

### Dívidas, metas e orçamento
- **RF19** Dívidas por **acordo**: valor original (obrigatório), valor do acordo (opcional; com ele, o saldo conta a partir do acordo), número de parcelas (vazio = sem parcelas), valor da parcela (acordo, ou original, ÷ parcelas, editável), parcelas já pagas antes e dia de vencimento. A tela mostra "3 de 10 pagas · faltam 7", o % quitado e, com acordo menor que o original, quanto economizaram. Mudou o valor depois (novo acordo, multa, desconto)? Edita-se a dívida; não há mais registro avulso de acréscimo ou desconto (os antigos continuam no Histórico e contam no saldo). Sem juros.
- **RF19a** Pagar dívida: em Dívidas ou em **Lançamentos › Novo lançamento › Dívida**. Escolhida a dívida, se ela é parcelada o valor vem com a próxima parcela ("parcela 5 de 10"); se não, a pessoa informa quanto pagou. Os totais do mês em Lançamentos mostram Receitas, Despesas e **Dívidas pagas** separados.
- **RF20** Metas com valor-alvo, data-alvo e conta. Uma delas pode ser marcada como **reserva de emergência**.
- **RF21a** ~~Previstos (caixinhas)~~: removido na v0.9.
- **RF21** Orçamento manual por mês: categorias, dívidas, metas e dinheiro livre de cada membro. O botão "copiar do mês anterior" é uma ação manual.

### Início (ex-Painel) e exportação
- **RF22a** Gráficos: no Início, renda × saídas dos últimos 6 meses; no topo de cada tela, um gráfico de 6 meses terminando no mês escolhido (A receber: previsto × recebido; A pagar: previsto × pago; Cartões: faturas × pago; Dívidas: planejado × pago; Metas: planejado × guardado; Lançamentos: receitas × despesas) e, no Planejamento, despesas por categoria gasto × planejado. Na exportação (filtro Gráficos: vetorial no pdf, imagem no xlsx). Sempre com legenda escrita, valor ao passar o mouse e a tabela dos valores.
- **RF22** Início enxuto: só o que pede ação (Para confirmar, avisos, primeiros passos), saldo em contas, disponível para gastar e o gráfico. O detalhe de cada parte fica na sua tela, ao lado do gráfico: entradas em A receber; contas, faturas a pagar e "ainda falta sair" em A pagar; faturas e limite em Cartões; parcela do mês de cada dívida e indicadores de crédito em Dívidas; guardado no mês e reserva em Metas; resumo planejado × realizado, indicadores e patrimônio no Planejamento. Contas marcadas como não cobradas ficam fora do previsto.

### Aba Exportar
- **RF23** Escolher o **período** (mês inicial → mês final) e o **formato**: xlsx ou pdf.
- **RF24** Escolher **o que trazer** (marcar um ou mais):

| Filtro | Conteúdo | Fonte |
|---|---|---|
| Resumo completo | Resumo de cada mês + linha de total + indicadores | C20, C18 |
| Entradas | Receitas (mensais e avulsas) | C21 `entrada` |
| Saídas | Despesas na conta + parcelas de cartão (com cartão, x/N e cor) | C21 `saida` |
| Cartões | Faturas do período, limite e uso por pessoa | C07, C08, C12b |
| Dívidas | Pagamentos no período + posição de cada dívida | C21 `divida`, C09 |
| Investimentos | Aportes e resgates de metas + aplicações e resgates em contas de investimento | C21 `investimento`, C10 |
| Dinheiro livre | Transferências para as contas livres | C21 `livre` |
| Orçamento | Planejado × realizado de cada mês | C16 |

- **RF25** No xlsx, cada filtro vira uma aba da planilha, com valores numéricos (não texto). No pdf, cada filtro vira uma seção, com cabeçalho TxS Finances, período e data de geração.

### Auditoria
- **RF26** Toda inclusão, alteração e exclusão grava quem, quando, o antes e o depois. A tela **Configurações → Histórico** mostra isso por mês, em frases (ex.: "Ana alterou o lançamento "Mercado" · valor: R$ 100,00 → R$ 120,00"), com filtro por pessoa e por tipo de cadastro. O que o sistema faz sozinho (a fatura criada pela compra) e alterações sem campo visível ficam de fora.
- **RF27** **Avisos de vencimento** dentro da plataforma (sem notificação no celular): sino no menu com o número de avisos, card no Início e a página `/avisos`. Entram contas a pagar (fixas, variáveis e avulsas) não pagas, faturas com valor em aberto e dívidas com dia de vencimento sem pagamento no mês, de 30 dias atrás até daqui 5 dias. Frases: "Sua conta Aluguel vence daqui 5 dias", "Sua fatura Nubank vence amanhã", "vence hoje", "venceu há 2 dias". Calculado na hora; pagar faz o aviso sumir.
- **RF27a** **Para confirmar**: conta a pagar (fixa, variável ou avulsa; na conta ou no cartão) ou parcela de dívida que venceu ou vence hoje, sem pagamento, aparece no topo do Início e da página `/avisos`. Os avisos dos próximos dias também têm os botões.
  - **Confirmar pagamento**: data de pagamento = **hoje** (o vencimento não muda). Fixa ou avulsa com valor e conta cadastrada (ou no cartão) e ainda não vencida: **1 clique** (no cartão, compra 1×). Variável: pede o **valor real pago** (vem o planejado). Sem conta cadastrada ou parcela de dívida: pede a conta (a parcela vem preenchida e conta para o mês dela). **Já vencida**: pede também a data do pagamento, preenchida com hoje.
  - **Não confirmar** → **Não foi cobrada este mês**: a conta ou parcela sai daquele mês, dos avisos, do planejado e do disponível (C14/C16/C17/C19); na conta, dá para desfazer em Contas do mês. Pagar mesmo assim continua valendo. → **Lembrar amanhã**: o aviso some até o dia seguinte, para a carteira toda; nenhum cálculo muda.

---

## 5. Especificação de cálculos

Todos os cálculos estão implementados na migration (marcados com o mesmo código Cxx) e testados.

**Convenções gerais**
- Contas feitas em `numeric` exato. Valores exibidos com 2 casas; percentuais com 1 casa.
- Só lançamentos **efetivados** entram nos cálculos. Os **cancelados** são ignorados (o status `previsto` não é usado pelo app; ver RF11).
- **Competência** = o mês a que o valor pertence (sempre o dia 1). Para lançamentos, o padrão é o mês da data. Para o cartão, é o **mês de vencimento da fatura**.
- Divisão por zero dá **vazio** (exibir "—"), nunca erro e nunca 0%.
- "Hoje" usa o fuso America/Sao_Paulo.

**Exemplo usado na especificação.** É o cenário do teste, com "hoje" = 15/12/2026 e mês = dez/2026:
- Renda de R$ 16.000 (salários de R$ 12.000 e R$ 4.000).
- Aluguel de R$ 1.832,11 pago e luz de R$ 100 pendente, ambos na conta conjunta.
- Netflix de R$ 55,90 como conta fixa no cartão Nubank.
- Mercado de R$ 350 no Pix (Ana); mercado de R$ 300 em 3× no Inter (Ana); estorno de R$ 50 no Inter (Ana).
- Cinema de R$ 120 (Leo) e TV de R$ 1.000 em 10× (Leo), ambos no Nubank.
- Aplicação de R$ 200 numa conta de investimento.
- IPVA de R$ 3.205 com 2% a.m. e parcela de R$ 500.
- Reserva de emergência com meta de R$ 15.000 até dez/2027.

### C01 · Datas
| Função | Regra |
|---|---|
| Dia no mês | Dia D no mês M; se D não existir, usa o último dia (31 em fevereiro → 28 ou 29) |
| Meses entre | (ano₂ − ano₁) × 12 + (mês₂ − mês₁) |

### C02 · Em qual fatura cai uma compra
1. Fechamento no mês da compra = dia de fechamento (ajustado pelo C01).
2. Se o **dia da compra ≥ dia do fechamento**, a compra entra no ciclo seguinte: mês de fechamento + 1.
3. Se o **dia de vencimento ≤ dia de fechamento**, a fatura vence no mês seguinte ao fechamento.

| Cartão | Compra | Fatura (vencimento) |
|---|---|---|
| Inter (fecha 6, vence 12) | 05/11 | 12/nov |
| Inter | 20/11 | 12/dez |
| Bradesco (fecha 28, vence 10) | 27/11 | 10/dez |
| Bradesco | 28/11 | 10/jan |
| Nubank (fecha 5, vence 14) | 10/12 | 14/jan |

Quando o banco fizer diferente, a 1ª competência pode ser corrigida à mão na compra.

### C03 · Datas da fatura
- Vencimento = dia de vencimento no mês da competência.
- Fechamento = dia de fechamento no mesmo mês, ou no mês anterior se vencimento ≤ fechamento.

### C04 · Parcelas
- Parcela = arredondar(total ÷ N; 2 casas). **A última parcela recebe total − parcela × (N − 1).**
- A parcela *k* cai na competência = 1ª competência + (k − 1) meses.
- Exemplo: R$ 300 em 3× → 100 / 100 / 100 em dez, jan e fev. R$ 100 em 3× → 33,33 / 33,33 / 33,34.
- Estorno: valor negativo, que abate a fatura e o consumo da categoria.
- Exibição: "1/10", "2/10"… e **parcelas restantes** = N − k.

### C05 · Saldo da conta
`saldo = saldo inicial + entradas − saídas` (efetivados com data **a partir da** data do saldo inicial, inclusive, e **até hoje**: o saldo inicial é o do começo do dia; lançamentos com data futura só entram quando a data chegar).
- Exemplo (Conjunta): 2.000 + 16.000 − 1.832,11 − 350 − 1.000 (livres) − 1.000 (reserva) − 200 (aplicação) − 500 (IPVA) − 80 (fatura) = **13.037,89**.
- Conta **livre** não tem saldo exibido, porque os gastos dentro dela não são lançados.

### C06 · Lista de parcelas
Para cada parcela: x/N, valor, cartão, categoria, fatura, **quem usou e a cor fixa dessa pessoa**.

### C07 · Fatura
| Campo | Fórmula |
|---|---|
| Previsto | Σ parcelas lançadas na fatura |
| Valor | valor informado pelo banco, se preenchido; senão, o previsto |
| Diferença não lançada | informado − previsto (> 0 = compras ainda não lançadas na plataforma) |
| Pago | Σ pagamentos de fatura efetivados |
| Falta pagar | máx(0; valor − pago) |
| Pago a maior | máx(0; pago − valor) |
| Situação | sem valor → **paga** se falta = 0 → **aberta** se hoje < fechamento → **vencida** se hoje > vencimento → **parcial** se pago > 0 → **fechada** |

Exemplo, Inter dez: previsto = 100 − 50 = 50; banco informou 80, então valor = 80 e diferença não lançada = 30; pago 80 → **paga**. Nubank dez: venceu 14/12 sem pagamento → **vencida**.

### C08 · Limite do cartão
- **Usado** = Σ "falta pagar" de todas as faturas do cartão, inclusive as futuras.
- **Disponível** = limite − usado. **% usado** = usado ÷ limite.
- Exemplo, Nubank: 120 (dez) + 1.000 (TV, jan a out) = 1.120 usados → disponível **780** (58,9%).

### C09 · Dívidas (por acordo e parcelas)
Uma dívida tem o **valor original** (`valor_original`, obrigatório) e, se foi negociada, o **valor do acordo** (`valor_acordo`, opcional). O **valor devido** é o acordo ou, sem acordo, o original. Depois vêm em quantas parcelas (`num_parcelas`, vazio = sem parcelas), o valor da parcela (`parcela_combinada`; o app sugere devido ÷ parcelas) e quantas já foram pagas antes da plataforma (`parcelas_pagas_antes`). Sem juros (saíram na v0.12).

| Campo | Fórmula |
|---|---|
| Valor devido | acordo, ou o original quando não há acordo |
| Total pago | pagamentos pela plataforma + parcelas pagas antes × parcela + descontos + pagamentos anteriores avulsos |
| Saldo | devido + acréscimos − total pago (mínimo 0) |
| % quitado | total pago ÷ (devido + acréscimos) |
| Parcelas pagas | quitada: todas; senão ⌊total pago ÷ parcela⌋, no máximo N − 1 (um pagamento que cobre 2 parcelas conta 2) |
| Parcelas que faltam | N − parcelas pagas |
| Próxima parcela | a parcela, sem passar do saldo; a última fecha o saldo (1.000 em 3 de 333,33: a 3ª é 333,34) |
| Economia | original − acordo (só quando há acordo e ele é menor; acordo maior, como renegociação com taxa, não mostra economia) |

Exemplo: devia 1.600 (original) e fechou acordo de 1.000 em 10 parcelas de 100, com 3 pagas antes. Saldo **700**, 30% quitado, **3 de 10 pagas, faltam 7**, economia de **600**. Pagando 200 pela plataforma: 5 de 10, saldo 500. As parcelas pagas antes não tiram dinheiro de conta nenhuma; os pagamentos pela plataforma saem da conta escolhida e **não são despesa** (nos Lançamentos, "Dívidas pagas" aparece separado de "Despesas").

### C10 · Metas
| Campo | Fórmula |
|---|---|
| Saldo | saldo inicial + aportes − resgates |
| % / falta | saldo ÷ alvo · máx(0; alvo − saldo) |
| Meses restantes | máx(1; meses entre hoje e a data-alvo + 1) |
| Aporte mensal necessário | falta ÷ meses restantes, arredondado **para cima** no centavo |
| Média de aportes | aportes líquidos dos 3 meses anteriores ao atual ÷ 3 |
| Previsão de conclusão | mês atual + ⌈falta ÷ média⌉ (vazio se a média for 0) |

Exemplo, Reserva: saldo de 1.000 (6,7%); 13 meses até dez/27; aporte necessário = 14.000 ÷ 13 = **1.076,93/mês**.

### C11 · Consumo
Consumo do mês = despesas efetivadas na conta (exceto na conta livre) + **parcelas de cartão da fatura que vence no mês**. Cada item carrega categoria, origem (conta ou cartão) e, no cartão, o cartão, a parcela e quem usou.

### C12 · Consumo por categoria
Total, quanto foi pela conta e quanto foi pelo cartão. Exemplo, Supermercado dez: 350 (Pix) + 100 (parcela) − 50 (estorno) = **400**, dos quais 50 pelo cartão.

### C12b · Uso dos cartões por pessoa
Σ parcelas do mês por cartão e por quem usou, na cor da pessoa. Exemplo, dez: Inter/Ana **50** (100 − 50, **1 compra**: o estorno abate o valor, mas não conta como compra); Nubank/Leo **120**. É só informativo: o pote continua único.

### C13 · Caixa do mês (o que realmente saiu da conta)
`sobra de caixa = renda − despesas na conta − faturas pagas − dívidas pagas − aportes líquidos em metas − investido líquido − dinheiro livre líquido`
- **Investido líquido** = transferências para contas de investimento − resgates de volta.

### C14 · Contas a pagar e a receber do mês (fixas, variáveis e avulsas)
- Aparece no mês M se início ≤ M e (sem fim ou fim ≥ M). A avulsa tem início = fim: aparece só no mês dela.
- Vencimento = dia de vencimento em M (C01).
- Realizado = lançamento efetivado (ou compra no cartão) vinculado à recorrência naquele mês.
- Situação: **paga/recebida** se houver realizado; **não cobrada** se marcada como "Não foi cobrada este mês" (RF27a), com valor de referência nulo e fora do planejado e das pendências; **atrasada** se hoje > vencimento; senão **pendente**.
- Diferença = realizado − previsto (fixas, avulsas e variáveis a pagar com planejado).
- **Valor de referência** = previsto/planejado; sem ele (variável antiga ou renda variável), o último valor.
- **Último valor** = o que foi pago no mês mais recente antes de M. Na variável sem planejado, ele é a **referência** usada nas estimativas.

| Exemplo, dez | Natureza | Previsto | Último valor | Situação |
|---|---|---|---|---|
| Aluguel | fixa | 1.832,11 | — | paga |
| Luz | fixa | 100,00 | — | pendente |
| Água | variável (antiga, sem planejado) | — | 80,00 (nov) | pendente |
| IPVA | avulsa (só em dez) | 1.200,00 | — | pendente |

Com planejado de 90,00, a Água entraria por 90,00 no lugar dos 80,00 (e, paga por 95,00, mostraria +5,00 do planejado). Os exemplos seguintes usam a Água sem planejado.

### C15 · A receber (ex-aba Entrada mensal)
Lista = contas a receber do mês (C14: fixas, variáveis e avulsas) + entradas lançadas à mão no mês. Totais: recebido por tipo (fixa, variável, avulsa) e previsto × recebido (fixas e avulsas; a variável não tem previsto).
Exemplo, jan/27: Salário Ana e Salário Leo **pendentes** (fixas) + Vendas ML R$ 500 (variável) + Freela R$ 300 (avulsa), recebidas.

### C16 · Orçamento × realizado (linha a linha)
**Planejado** = valor digitado no orçamento; se não houver, o padrão do bloco:

| Bloco | Padrão quando não há orçamento | Realizado |
|---|---|---|
| Receitas (por categoria) | Σ valor das rendas fixas e avulsas a receber da categoria + Σ do que já entrou sem valor previsto (lançado à mão ou renda variável recebida) | receitas efetivadas |
| Consumo (por categoria) | Σ contas fixas, avulsas e variáveis a pagar (pelo planejado) da categoria | consumo C11 |
| Dívidas | parcela combinada (limitada ao saldo); a parcela marcada como não cobrada no mês fica de fora (inclusive o valor digitado) | pagamentos no mês |
| Metas | — | aportes − resgates |
| Dinheiro livre (por membro) | — | transferências para a conta livre − devoluções |

**% usado** = realizado ÷ planejado.

**Situação:**
- Consumo e livre: **pendente** (planejado, nada realizado ainda), **ok** (< 80%), **atenção** (80–99,9%), **no limite** (100%), **estourado** (> 100%), **sem planejamento** (gastou sem ter planejado).
- Receitas, dívidas e metas: **atingido** (realizado ≥ planejado) ou **pendente**.

Exemplos: Moradia sem orçamento → planejado 1.832,11 (conta fixa) → no limite. Supermercado 400 de 800 → 50% ok. Livre da Ana: 500 de 400 → estourado.
Jan/27: renda planejada = 16.000 (fixas) + 800 (variável + avulsa já lançadas) = **16.800**. Renda variável **não é prevista**, mesmo cadastrada a receber: ela entra no planejado no momento em que é recebida (prudência). A conta variável, sem valor, não entra no planejado da categoria (só o valor ajustado entra). A avulsa entra no planejado do mês dela, mas não em "contas fixas previstas" nem no comprometimento com contas fixas.

### C17 · Resumo do mês
| | Planejado | Realizado (competência) |
|---|---|---|
| Renda | Σ receitas planejadas | Σ receitas |
| (−) Consumo | Σ consumo planejado | C11 (conta + cartão) |
| (−) Dívidas | Σ dívidas planejadas | pagamentos |
| (−) Metas | Σ metas planejadas | aportes líquidos |
| (−) Investido | — | aplicações líquidas em contas de investimento |
| (−) Dinheiro livre | Σ livre planejado | transferências líquidas |
| **= Sobra** | 16.000 − 2.988,01 − 580 − 1.000 − 900 = **10.531,99** | 16.000 − 2.352,11 − 500 − 1.000 − 200 − 1.000 = **10.947,89** |

O resumo também traz: faturas do mês (200), faturas pagas (80), falta pagar (120), **sobra de caixa** (C13: 11.037,89), contas fixas previstas (1.988,01) e pendentes (155,90), **contas variáveis pendentes** (1, estimado em 80,00 pelo último valor), entradas fixas previstas (16.000) e pendentes (0), e a renda do mês por natureza (fixa, variável, avulsa).

**Ainda falta sair neste mês** = Σ máx(0; planejado − realizado) das linhas de consumo, dívidas, metas e livre + faturas do mês em aberto.
Exemplo, dez: consumo (400 + 80 + 0 + 100 + 55,90 = 635,90) + dívida Loja 80 + fatura Nubank 120 = **835,90**.

> A diferença entre a sobra por competência e a de caixa vem de faturas ainda não pagas e de compras que o banco mostra mas ainda não foram lançadas.

### C18 · Indicadores do mês
| Indicador | Fórmula | Exemplo |
|---|---|---|
| Taxa de poupança | (aportes líquidos em metas + investido) ÷ renda | (1.000 + 200) ÷ 16.000 = 7,5% |
| Taxa de amortização | dívidas pagas ÷ renda | 3,1% |
| Comprometimento com crédito | (faturas do mês + dívidas pagas) ÷ renda — **alerta acima de 30%** | 4,4% |
| Comprometimento com fixas | contas fixas de despesa do mês ÷ renda | 12,4% |
| Consumo essencial | Σ categorias essenciais · % do consumo | 2.232,11 · 94,9% |
| Reserva em meses | saldo da reserva ÷ média do consumo essencial dos 3 meses anteriores (meses com dados) | 1.000 ÷ 2.480 = 0,4 |
| Variação × mês anterior | (atual − anterior) ÷ \|anterior\|; vazio se o anterior for 0 | consumo −5,2% |

### C19 · Posição atual
| Campo | Fórmula | Exemplo |
|---|---|---|
| Saldo em contas | Σ saldos (exceto livre), incluindo investimentos | 13.037,89 + 2.000 + 200 = 15.237,89 |
| Patrimônio líquido | saldo em contas − faturas em aberto (todas) − saldo das dívidas | 15.237,89 − 1.320 − 6.160 = **7.757,89** |
| Saldo líquido | Σ saldos de corrente, poupança e carteira | 15.037,89 |
| **Disponível para gastar** até o fim do mês | saldo líquido − metas guardadas nessas contas − faturas que vencem até o fim do mês − contas pendentes na conta (fixas e avulsas pelo valor; variáveis pelo **planejado** ou, sem ele, pelo **último valor pago**) − dívidas, metas e livre planejados e ainda não feitos | 15.037,89 − 1.000 − 120 − 100 (luz) − 80 (água) − 80 (dívida) = **13.657,89** |

- Os saldos das metas já estão dentro das contas: por isso são subtraídos no disponível e não somados no patrimônio.
- Dinheiro em conta de investimento conta no patrimônio, mas **não** no disponível para gastar.

### C20 · Exportação: resumo do período
Para cada mês entre o mês inicial e o final: o resumo C17 (renda, consumo conta/cartão, dívidas, metas, investido, livre, sobra, faturas, sobra de caixa) + uma linha **TOTAL** com a soma.
Exemplo, nov–dez: 2 meses + total; consumo total = 2.480 + 2.352,11 = **4.832,11**.

### C21 · Exportação: movimentos do período
Todos os movimentos efetivados com competência no período, classificados por **grupo** (os filtros da aba Exportar):

| Grupo | O que entra | Sinal |
|---|---|---|
| entrada | receitas (exceto na conta livre) | + |
| saida | despesas na conta + parcelas de cartão (cartão, x/N, quem usou e a cor) | + (estorno −) |
| divida | pagamentos de dívida | + |
| investimento | aportes/resgates de metas + aplicações/resgates em contas de investimento | + aplica / − resgata |
| livre | transferências para/da conta livre | + / − |
| pagamento_fatura | pagamentos de fatura (para conferir com o extrato) | + |

Exemplo, dez: entrada 16.000 · saída 2.352,11 · dívida 500 · investimento 1.200 · livre 1.000 · pagamento de fatura 80.

> Os totais do grupo **saída** batem com o consumo (C11) e os do **investimento** com metas + investido (C17). Exportação e painel usam a mesma conta.

### C22 · Gastos do mês (Planejamento, ex-aba Gastos mensais)
Por categoria de despesa, no mês:

| Coluna | Fórmula |
|---|---|
| Planejado | C16: valor do orçamento ou, se não houver, Σ contas fixas da categoria |
| Pago (conta) | Σ despesas efetivadas na conta (exceto livre) com competência no mês |
| Cartão | Σ parcelas da categoria nas faturas que vencem no mês (estornos negativos) |
| Total | Pago + Cartão |
| Diferença · % · Situação | Planejado − Total · Total ÷ Planejado · regras do C16 |

O **detalhe** de cada categoria lista os itens que formam o Pago e o Cartão. A soma do detalhe é sempre igual ao total da aba (verificado no teste).

| Exemplo, dez | Planejado | Pago | Cartão | Total | Situação |
|---|---|---|---|---|---|
| Moradia | 1.832,11 | 1.832,11 | 0 | 1.832,11 | no limite |
| Supermercado | 800,00 | 350,00 | 50,00 | 400,00 | ok (50%) |
| Energia | 100,00 | 0 | 0 | 0 | pendente |
| Lazer | 200,00 | 0 | 120,00 | 120,00 | ok (60%) |
| Assinaturas | 55,90 | 0 | 0 | 0 | pendente |

As outras seções da aba usam C07 (cartões), C09 e C16 (dívidas), C10 e C16 (metas) e C16 (livre).

---

### C23 · Caixinhas (removida na v0.9)
As caixinhas (tabela `previstos`) foram removidas pela migration `remover_caixinhas`: ninguém usava e elas se confundiam com as metas. O código C23 fica reservado para não renumerar os outros.

## 6. Requisitos não funcionais

**Segurança e LGPD**
- RLS em todas as tabelas, liberando o acesso a quem é membro da casa. As funções de cálculo e de exportação também respeitam o RLS: um usuário de fora recebe resultado vazio.
- FKs compostas `(casa_id, id)` impedem referências entre casas. Quem usou o cartão precisa ser membro da casa.
- Pelo app, ninguém altera papel nem cor dos membros.
- A chave `service_role` nunca vai para o front. Nenhum valor financeiro em logs ou mensagens de erro.
- Sem CPF, número de conta ou de cartão.
- Os arquivos exportados são gerados sob demanda e entregues direto ao usuário, sem ficarem armazenados no servidor.

**Dados**
- `numeric(14,2)` e fuso `America/Sao_Paulo`. Migrations versionadas em `supabase/migrations/`, e o teste `supabase/tests/0001_calculos.sql` roda a cada mudança.
- Backup: confirmar o que o plano do Supabase inclui e, se preciso, agendar um `pg_dump` criptografado.

**Atualização automática (como planilha)**
- Os números não ficam gravados: são **calculados na hora** pelas funções do banco a partir dos lançamentos. Por isso, qualquer inclusão, edição ou exclusão aparece imediatamente em todas as abas (Início, Contas do mês, Planejamento e Exportar).
- Formulários têm botão **Salvar**. Nas grades (ex.: Ajustar planejado no Planejamento), o valor salva ao sair do campo ou com Enter, com indicação "salvo ✓", como numa planilha.
- **Tempo real entre os dois:** com Supabase Realtime, se a Ana lançar algo no celular, a tela do Leo se atualiza sozinha, sem recarregar.

**Uso**
- Mobile-first: lançar uma despesa ou compra em até 3 toques. Formatação brasileira (R$ 1.234,56; dd/mm/aaaa).
- As cores dos usuários têm contraste suficiente, e a situação (paga, vencida, estourado…) nunca é indicada só pela cor: sempre há texto ou ícone.

## 7. Telas do MVP
1. Login / cadastro e onboarding
2. **Início** (Para confirmar, avisos, primeiros passos enquanto faltar algo, saldo em contas e disponível para gastar C19, renda × saídas dos últimos 6 meses C20)
3. **Lançamentos** (no topo: receitas × despesas lançadas em 6 meses e os totais do mês; lista + lançamento rápido)
4. **Contas do mês** › A receber | A pagar (no topo: previsto × recebido ou previsto × pago em 6 meses e o detalhe do mês; A pagar traz também as faturas a pagar e o "ainda falta sair" C17; fixas, variáveis e avulsas com os botões Receber e Pagar)
5. **Cartões** (no topo: faturas × pago em 6 meses e as faturas do mês por cartão com o limite; faturas por mês, separadas por titular; as compras com "x/N" na cor de quem usou ficam no pop-up "Ver compras")
6. **Planejamento** › Plano do mês (no topo: despesas por categoria gasto × planejado e o resumo planejado × realizado C17 com taxa de poupança, consumo essencial, contas fixas C18 e patrimônio C19; depois o planejado × realizado de todos os blocos, C16, com o detalhe por categoria da C22)
7. **Dívidas** (no topo: planejado × pago em 6 meses e o mês de cada dívida, com saldo total, taxa de amortização e comprometimento com crédito C18)
8. **Metas** (no topo: planejado × guardado em 6 meses e o mês, com o total guardado e quantos meses a reserva cobre C18; metas e reservas)
9. **Configurações** › Membros | Contas bancárias | Cartões | Categorias | Histórico | Exportar (período + xlsx/pdf + filtros)
10. **Ajuda** (Como usar), no bloco da conta; o sino dos avisos fica no topo do menu

## 8. Arquitetura

```
Navegador / celular (PWA)
        │
   Next.js na Vercel ── Server Components + Server Actions (Zod)
        │                @supabase/ssr (sessão via cookie, chave anon)
        │                Route Handler /configuracoes/exportar/arquivo → xlsx (ExcelJS) ou pdf (@react-pdf/renderer)
        ▼
   Supabase ── Auth ── Postgres (RLS, triggers, views e funções de cálculo)
```
- Escrita: Server Actions → tabelas. As regras ficam no banco (constraints e triggers).
- Leitura: views `vw_*` e funções `fn_*` via `supabase.rpc()`. O front **não recalcula** nada; só formata.
- Exportação: o Route Handler chama `fn_resumo_periodo`, `fn_movimentos_periodo` e as demais funções com a sessão do usuário (RLS ativo) e monta o arquivo em memória.
- Tipos: `supabase gen types typescript`.

## 9. Modelo de dados

```mermaid
erDiagram
  casas ||--o{ membros : tem
  perfis ||--o{ membros : participa
  casas ||--o{ contas : ""
  casas ||--o{ categorias : ""
  casas ||--o{ cartoes : ""
  casas ||--o{ recorrencias : "contas a pagar e a receber"
  cartoes ||--o{ faturas : "1 por mês de vencimento"
  cartoes ||--o{ compras_cartao : ""
  compras_cartao ||--|{ parcelas_cartao : gera
  faturas ||--o{ parcelas_cartao : contém
  recorrencias ||--o{ lancamentos : "pago/recebido no mês"
  recorrencias ||--o{ compras_cartao : "pago no mês (cartão)"
  casas ||--o{ dividas : ""
  dividas ||--o{ movimentos_divida : ""
  casas ||--o{ metas : ""
  contas ||--o{ lancamentos : "origem / destino"
  categorias ||--o{ lancamentos : ""
  faturas ||--o{ lancamentos : "pagamento_fatura"
  dividas ||--o{ lancamentos : "pagamento_divida"
  metas ||--o{ lancamentos : "aporte / resgate"
  membros ||--o{ compras_cartao : "quem usou (cor)"
  casas ||--o{ orcamento_itens : ""
```

| Objeto | Descrição |
|---|---|
| `casas`, `perfis`, `membros` | Multiusuário; `membros.cor` fixa e única na casa |
| `contas`, `categorias`, `cartoes` | Cadastros |
| `recorrencias` | despesa → A pagar · receita → A receber; `natureza` fixa (com valor), variável (com valor planejado a pagar; sem valor a receber) ou avulsa (com valor, `inicio_mes` = `fim_mes`) |
| `faturas`, `compras_cartao`, `parcelas_cartao` | Cartão (faturas e parcelas são derivadas); `compras_cartao.responsavel_id` = quem usou |
| `dividas`, `movimentos_divida`, `metas` | Dívidas (`valor_original` obrigatório, `valor_acordo` opcional, `num_parcelas`, `parcela_combinada`, `parcelas_pagas_antes`; tem parcelas ⇔ tem valor da parcela) e objetivos |
| `lancamentos` | Toda movimentação de dinheiro; receitas com `natureza_receita` (fixa, variável, avulsa); `comprovante_path` (opcional, bucket privado `comprovantes`) |
| `orcamento_itens` | Planejado manual |
| `ajustes_mes` | Por conta a pagar ou dívida e mês: `nao_cobrada` ("Não foi cobrada este mês") e `lembrar_em` ("Lembrar amanhã"). Só despesas; RLS por carteira |
| `audit_log` | Histórico |
| Views | `vw_saldo_contas`, `vw_parcelas`, `vw_faturas`, `vw_limite_cartoes`, `vw_saldo_dividas`, `vw_saldo_metas`, `vw_consumo_itens`, `vw_gastos_categoria`, `vw_cartao_pessoa`, `vw_caixa_mensal` |
| Funções do mês (rpc) | `fn_recorrencias_mes`, `fn_entradas_mes`, `fn_gastos_mes`, `fn_gastos_itens`, `fn_orcamento_mes`, `fn_resumo_mes`, `fn_indicadores`, `fn_posicao` |
| Funções de exportação (rpc) | `fn_resumo_periodo`, `fn_movimentos_periodo` |
| Funções de cadastro | `fn_criar_casa`, `fn_adicionar_membro` |

### Validação (30/11/2026, PostgreSQL 16)
> Registro da primeira validação. Hoje o teste é `supabase/tests/0001_calculos.sql`, com 263 verificações, e cada migration nova traz o seu caso de teste.

O `0001_teste.sql` monta o cenário de exemplo e confere **95 resultados** calculados à mão. **Todos passaram:**
- Competência, parcelas, faturas, limite, saldos, dívidas (acordo, parcelas pagas e que faltam, economia), metas, contas fixas e mensais, entrada mensal (fixa/variável/avulsa), gastos mensais (com detalhe), consumo, uso do cartão por pessoa, orçamento, resumo, indicadores, posição e exportação (resumo do período e movimentos por grupo).
- **7 bloqueios** confirmados:
  - pagar a mesma conta fixa duas vezes no mês;
  - categoria de receita numa compra;
  - membro tentando virar admin;
  - membro tentando trocar a cor;
  - "quem usa" numa conta fixa paga na conta;
  - receita marcada como fixa sem vir de uma renda fixa cadastrada;
  - avulsa sem valor ou valendo mais de um mês; renda variável com valor; fixa sem valor; reajuste de renda variável ou de avulsa;
  - renda marcada como não cobrada; ajuste sem conta nem dívida (ou com as duas); dois ajustes do mesmo item no mesmo mês.
- Além disso: um usuário de fora não vê nenhum dado, nem nas funções de cálculo e exportação.

---

## 10. Pontos em aberto
- **Backup:** o plano grátis do Supabase não oferece backup para baixar. Por enquanto, a cópia é o xlsx completo da aba Exportar; avaliar um `pg_dump` periódico.
- **Instalar no celular (PWA):** ícone e manifesto para "Adicionar à tela inicial" e abrir em tela cheia.
- **Botão global "+ Novo":** atalho em todas as telas para lançar gasto, compra no cartão, entrada, transferência e contas a pagar e a receber sem trocar de aba.
