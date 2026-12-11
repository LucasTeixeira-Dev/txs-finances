# TxS Finances

**Controle financeiro para casais no modelo "pote único"**: a renda dos dois entra no mesmo caixa, e todas as contas, faturas e dívidas saem dele. Em vez de "quem deve para quem", a pergunta é: *quanto entrou, quanto saiu e quanto sobrou para o casal?*

> ✅ Fase 1 (MVP) concluída e em uso. Veja o [roadmap](#roadmap).

## Por que este projeto

Planilhas de casal costumam quebrar em três pontos: contam a compra no cartão **e** a fatura (dinheiro em dobro), confundem transferência entre contas com despesa, e não acompanham parcelas. O TxS Finances resolve isso **no banco de dados**, com regras que não deixam o erro acontecer, e calcula tudo a partir dos lançamentos, como uma planilha que se atualiza sozinha.

## Destaques técnicos

- **Cálculos no banco, não no front.** Saldos, faturas, orçamento × realizado, indicadores e exportação vêm de *views* e funções do PostgreSQL. Painel, exportação e o futuro agente de IA usam exatamente a mesma conta.
- **"Regras de ouro" como constraints.** Pagar fatura ou dívida nunca conta como despesa. Cada tipo de lançamento exige os campos certos (`CHECK` por tipo). Uma conta a pagar ou a receber não pode ser paga ou recebida duas vezes no mesmo mês.
- **Cartão de crédito de verdade.** A compra gera as parcelas e cada uma cai na fatura certa, pelo dia de fechamento e de vencimento. A última parcela absorve o arredondamento, e estornos são aceitos.
- **Multiusuário seguro.** *Row Level Security* em todas as tabelas, além de **FKs compostas `(casa_id, id)`** que impedem referenciar dados de outra casa, mesmo com o id em mãos.
- **Testado com valores conferidos à mão.** São 335 verificações em SQL (cálculos, bloqueios de regra e isolamento entre carteiras), mais 100 testes unitários (Vitest).
- **Tempo real.** Quando uma pessoa lança algo, a tela da outra se atualiza sozinha (Supabase Realtime, respeitando o RLS).

## Funcionalidades (MVP)

| Aba | O que faz |
|---|---|
| Início | Para confirmar, avisos de vencimento, saldo em contas, "disponível para gastar" e renda × saídas dos últimos 6 meses. Cada aba abaixo abre com um gráfico de 6 meses e o detalhe do mês ao lado |
| Lançamentos | Pix, boletos, receitas avulsas e transferências, com comprovante opcional (foto ou PDF) |
| Contas do mês | **A receber** e **A pagar**, cada conta **fixa** (mesmo valor), **variável** (valor muda) ou **avulsa** (uma vez só) |
| Cartões | Faturas por titular, limite disponível e as compras ("x/N" na cor de quem usou) num pop-up |
| Planejamento | Planejado × realizado do mês por categoria (Planejado · Pago · Cartão · Total) |
| Dívidas | Acordo e parcelas: saldo, % quitado, "3 de 10 pagas · faltam 7" e quanto economizaram |
| Metas | Metas e reserva de emergência, com o aporte mensal necessário |
| Configurações | Membros, contas bancárias, cartões, categorias, histórico e **exportar** (xlsx ou pdf) |

A especificação completa, com cada fórmula, exemplo e caso de borda, está em [`docs/requisitos-e-calculos.md`](docs/requisitos-e-calculos.md).

## Stack

Next.js 16 (App Router, Server Actions, Cache Components) · TypeScript · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, RLS, Realtime) · Zod · Vitest · ExcelJS e React-PDF (exportação).

```
Navegador / celular
      │
 Next.js ── Server Components + Server Actions (Zod) ── proxy.ts (sessão)
      │      @supabase/ssr: sessão em cookie, chave publishable
      │      Route Handler /configuracoes/exportar/arquivo → xlsx (ExcelJS) ou pdf (React-PDF), gerado na hora
      ▼
 Supabase ── Auth ── PostgreSQL (RLS, triggers, views e funções fn_* de cálculo) ── Realtime
```

## Como rodar

### 1. Supabase
1. Crie um projeto em [supabase.com](https://supabase.com).
2. Aplique as migrations de `supabase/migrations/`, **em ordem**, por um destes caminhos:
   - **SQL Editor:** cole o conteúdo de cada arquivo e execute.
   - **CLI:** `npx supabase link --project-ref <seu-ref>` e depois `npx supabase db push`.
3. Em **Authentication → URL Configuration**:
   - *Site URL*: `http://localhost:3000` (depois, a URL de produção).
   - *Redirect URLs*: `http://localhost:3000/auth/confirm` (e a de produção).
4. Depois que as duas pessoas criarem suas contas, **desligue novos cadastros** em *Authentication → Sign In / Providers → Allow new users to sign up*. Assim ninguém de fora cria conta no seu projeto.

### 2. App
```bash
cp .env.example .env.local   # preencha URL e publishable key (Project Settings → API)
npm install
npm run dev                  # http://localhost:3000
```

Primeiro acesso:
1. Crie a conta e depois a **casa** (escolha sua cor).
2. A outra pessoa cria a conta dela.
3. Em **Configurações → Membros**, adicione o e-mail dela e a cor dela.

> ⚠️ Nunca use a `service_role` key no app nem em variável `NEXT_PUBLIC_*`. A chave publishable é pública por design, e quem protege os dados é o RLS.

### 3. Ambiente local completo (opcional)

Para testar mudanças sem tocar na produção, o Supabase inteiro (banco, login, Realtime e Storage) roda no Docker:

```bash
npx supabase start     # aplica as migrations de supabase/migrations/ e mostra URL e chave locais
npx supabase stop      # desliga e mantém os dados
```

Aponte o `.env.local` para `http://127.0.0.1:54321` com a chave publishable que o `start` mostra. Os e-mails do login (confirmação, recuperação de senha) caem na caixa local em `http://127.0.0.1:54324`, e o painel fica em `http://127.0.0.1:54323`. A configuração está em `supabase/config.jsonc`, com a mesma política de senha da produção.

Fluxo de uma mudança: migration nova com o caso de teste em `supabase/tests/0001_calculos.sql` → aplicada no Supabase local → app testado localmente → migration na produção e depois o deploy do código.

## Testes

```bash
npm test                     # testes unitários (formatação, datas, fuso de São Paulo, arquivos xlsx/pdf)
npm run typecheck            # TypeScript
npm run lint
PGURL=postgresql://postgres@localhost:5432/postgres npm run test:db   # cálculos no PostgreSQL (precisa de psql)
```

O `test:db` cria um banco temporário, aplica as migrations e confere cada cálculo contra o valor esperado (ex.: parcela 33,33 + 33,33 + 33,34; dívida de 1.000 em 3 parcelas fechando em 333,34; um usuário de fora não vê nada). As regras que **bloqueiam** algo usam `bloqueia()`, que falha o teste se o bloqueio não acontecer.

Sem `psql` instalado, dá para usar um PostgreSQL temporário no Docker:

```bash
docker run -d --rm --name txs-test-db -e POSTGRES_HOST_AUTH_METHOD=trust -v "$PWD/supabase:/w/supabase:ro" postgres:17
docker exec -w /w txs-test-db bash supabase/tests/rodar-local.sh
docker stop txs-test-db
```

## Roadmap

- [x] Requisitos, modelo de dados e especificação dos cálculos
- [x] Banco com RLS, cálculos e testes (aplicado no Supabase e conferido contra o banco de testes)
- [x] Login, carteiras e membros com cor fixa, menu e Início
- [x] Cadastros: contas, cartões, categorias
- [x] Lançamentos e Contas do mês (a pagar e a receber: fixas, variáveis e avulsas)
- [x] Cartões e faturas
- [x] Planejamento (plano do mês), Dívidas e Metas
- [x] Exportar (xlsx e pdf)
- [x] Avisos de vencimento, histórico de alterações, primeiros passos e excluir carteira
- [ ] Fase 2: importação de extratos (OFX/CSV) e Radar Financeiro
- [ ] Fase 3: agente de IA consultando os dados reais (somente leitura)
- [ ] Fase 4: Open Finance e investimentos

## Licença

[MIT](LICENSE) © Lucas Teixeira
