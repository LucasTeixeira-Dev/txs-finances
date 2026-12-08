import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card, Expansivel } from "@/components/ui";

export const metadata: Metadata = { title: "Como usar" };

/**
 * Passo a passo de uso da plataforma. Página só de texto: não lê sessão nem dados.
 * Os exemplos usam nomes fictícios (Ana e Leo).
 */
export default function PaginaComoUsar() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Como usar a plataforma</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Um roteiro para tirar o máximo da TxS Finances: primeiro a configuração (uma vez só), depois a rotina do mês.
        </p>
      </div>

      <nav aria-label="Seções desta página" className="flex flex-wrap gap-2 text-sm">
        {SECOES.map((s, i) => (
          <a key={s.id} href={`#${s.id}`}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800">
            {i + 1}. {s.titulo}
          </a>
        ))}
      </nav>

      <Secao n={1}>
        <ul className="flex flex-col gap-2">
          <Item><strong>Pote único:</strong> a renda de quem participa da carteira entra no mesmo caixa, e todas as contas, faturas e dívidas saem dele. Todos veem exatamente os mesmos números.</Item>
          <Item><strong>Carteiras separadas:</strong> a casa, a empresa e os investimentos podem ser carteiras diferentes, cada uma com contas, cartões e categorias próprios. Troque a carteira ativa no bloco da conta (no celular, tocando na sua foto no topo); nada se mistura entre elas.</Item>
          <Item><strong>Nada é criado sozinho:</strong> categorias, contas e planejamentos são cadastrados por vocês. A plataforma só gera o que vem de algo que vocês lançaram (por exemplo, as parcelas de uma compra).</Item>
          <Item><strong>Nada contado em dobro:</strong> a compra no cartão é o gasto; pagar a fatura é só o dinheiro saindo da conta. Transferir entre contas de vocês não é receita nem despesa.</Item>
          <Item><strong>Tudo se recalcula na hora,</strong> como numa planilha. Se a Ana lança algo no celular, a tela do Leo se atualiza sozinha.</Item>
          <Item><strong>O seletor de mês</strong> (◀ mês ▶) no topo das telas muda tudo para aquele mês, e o mês escolhido continua ao trocar de aba. Gastos no cartão contam no mês em que a fatura <em>vence</em>.</Item>
          <Item><strong>A cor de cada pessoa</strong> é fixa e aparece só nas compras de cartão, para saber quem usou. A situação (paga, atrasada, estourado…) sempre aparece escrita, nunca só pela cor.</Item>
        </ul>
      </Secao>

      <Secao n={2}>
        <p className="mb-3">
          Faça nesta ordem. O <Link href="/primeiros-passos" className="text-emerald-700 underline dark:text-emerald-400">assistente
          de primeiros passos</Link> guia um passo de cada vez, e cada um pode ser pulado e retomado depois. Enquanto falta algo,
          o Início mostra o que ainda falta (ou toque em <strong>Não mostrar mais</strong> para esconder; o assistente continua
          aqui).
        </p>
        <Passos>
          <Passo titulo="Perfil" href="/perfil">
            Confira seu nome completo: é ele que aparece para os outros membros e nas compras de cartão. O Perfil, a troca de
            carteira, esta Ajuda e o Sair ficam no bloco da conta, no fim do menu (no celular, toque na sua foto no topo).
          </Passo>
          <Passo titulo="Membros" href="/configuracoes">
            Um admin da carteira adiciona a outra pessoa pelo e-mail. Antes, ela precisa <strong>criar a própria conta</strong> no
            login e, na tela de boas-vindas, <strong>não criar outra carteira</strong>: só esperar ser adicionada e recarregar a
            página. Quem é admin pode tornar outra pessoa admin também.
          </Passo>
          <Passo titulo="Contas bancárias" href="/configuracoes/contas">
            Cadastre cada conta com o <strong>saldo de hoje</strong> e a data desse saldo: corrente, poupança, carteira e
            investimento. Tudo o que for lançado a partir dessa data mexe no saldo na hora, então não lance de novo o que
            já está nesse saldo. Se cada um tem um &ldquo;dinheiro livre&rdquo; pessoal, crie uma conta <strong>Livre</strong> com o titular:
            o casal vê só quanto foi transferido para ela, não os gastos lá dentro.
          </Passo>
          <Passo titulo="Cartões" href="/configuracoes/cartoes">
            Nome, titular, limite, <strong>dia de fechamento</strong> e <strong>dia de vencimento</strong>, conferidos no app do
            banco. São esses dias que decidem em qual fatura cada compra cai.
          </Passo>
          <Passo titulo="Categorias" href="/configuracoes/categorias">
            Crie as de despesa (Moradia, Supermercado, Lazer…) e as de receita (Salário, Vendas…). Marque como
            <strong> essencial</strong> o que não dá para cortar: isso alimenta os indicadores e o cálculo da reserva. Use
            subcategoria só quando ajudar (ex.: Moradia › Condomínio). Para editar ou excluir uma subcategoria, clique em
            <strong> Editar</strong> na principal: aparecem o lápis e a lixeira de cada uma. Excluir a principal leva junto as
            subcategorias dela.
          </Passo>
        </Passos>
      </Secao>

      <Secao n={3}>
        <Passos>
          <Passo titulo="A receber" href="/contas">
            Em <strong>Contas do mês › A receber</strong>, cadastre o que vocês esperam receber e escolha o tipo:
            <strong> fixa</strong> (o salário, mesmo valor todo mês), <strong>variável</strong> (uma comissão: se repete, mas o
            valor muda) ou <strong>avulsa</strong> (um freela combinado, uma vez só). Confirme com <strong>Receber</strong>{" "}
            quando o dinheiro cair. A renda variável só conta no planejado depois que entra. Dinheiro que entrou sem estar
            cadastrado vai em <strong>Registrar entrada que já caiu</strong>.
          </Passo>
          <Passo titulo="A pagar" href="/contas/pagar">
            Em <strong>Contas do mês › A pagar</strong>, os mesmos três tipos: <strong>fixa</strong> (aluguel, internet,
            streaming: já aparece com o valor), <strong>variável</strong> (luz, água, gás: aparece como lembrete, com o último
            valor de referência, e você digita ao pagar) e <strong>avulsa</strong> (IPVA, IPTU em cota única: valor e data, uma
            vez só). O botão <strong>Pagar</strong> registra o pagamento. Se o valor de uma fixa mudar, use <strong>Novo valor
            a partir de…</strong>: os meses anteriores ficam como estavam.
          </Passo>
          <Passo titulo="Caixinhas" href="/planejamento/caixinhas">
            Gastos que acontecem quase todo mês mas variam: pets, beleza, lazer, farmácia. Defina quanto entra por mês em cada
            um (ex.: Pets 500). Cada gasto da categoria, na conta ou no cartão, sai da caixinha; o que sobrar
            <strong> acumula</strong> para o mês seguinte. Se estourar, o excesso sai da sobra do mês e a caixinha recomeça do
            zero. Ficam em <strong>Planejamento › Caixinhas</strong>, e o que ainda está reservado já aparece como &ldquo;ainda falta sair&rdquo; no Início.
          </Passo>
          <Passo titulo="Dívidas" href="/dividas">
            Em <Link href="/dividas" className={LINK}>Dívidas</Link>, cadastre o que vocês devem com saldo, juros e parcela
            combinada.
          </Passo>
          <Passo titulo="Metas" href="/metas">
            Em <Link href="/metas" className={LINK}>Metas</Link>, cadastre o que vocês querem juntar, com valor-alvo e data.
            Marque uma meta como <strong>reserva de emergência</strong>.
          </Passo>
        </Passos>
        <Dica>
          Conta paga no cartão (ex.: streaming)? Escolha &ldquo;Cartão&rdquo; como forma de pagamento: o <strong>Pagar</strong>{" "}
          lança uma compra 1× na fatura, com quem usa.
        </Dica>
      </Secao>

      <Secao n={4}>
        <Passos>
          <Passo titulo="Compras no cartão" href="/cartoes">
            Lance cada compra com cartão, categoria, número de parcelas e <strong>quem usou</strong>. A plataforma divide em
            parcelas e coloca cada uma na fatura certa. Estorno ou crédito: marque &ldquo;É estorno&rdquo; e ele abate a fatura.
            Começando com uma compra antiga (ex.: 10× com 3 já pagas)? Informe as <strong>parcelas já pagas antes de
            cadastrar</strong>: o app cria só as que faltam, e o formulário mostra em qual fatura cai a primeira.
          </Passo>
          <Passo titulo="Lançamentos" href="/lancamentos">
            O que já aconteceu e não é compra de cartão nem conta cadastrada em Contas do mês: um Pix no mercado, um boleto
            pago na hora, uma transferência entre contas ou para o dinheiro livre de cada um. Com data futura, ele fica{" "}
            <strong>Agendado</strong> e só mexe no saldo quando a data chegar. Conta que ainda vai vencer (ex.: o IPVA do mês
            que vem) fica melhor como <strong>avulsa</strong> em A pagar: assim ela ganha o aviso de vencimento.
          </Passo>
          <Passo titulo="Fatura" href="/cartoes">
            Quando a fatura fechar, use <strong>Informar valor do banco</strong>. Se for maior que o que vocês lançaram, a diferença
            mostra que falta lançar alguma compra. Depois, use <strong>Pagar fatura</strong> (pode pagar em partes).
          </Passo>
        </Passos>
        <Dica>Lance no mesmo dia, de preferência pelo celular: leva 3 toques e evita esquecer.</Dica>
      </Secao>

      <Secao n={5}>
        <Passos>
          <Passo titulo="Planejamento" href="/planejamento">
            Uma tela só com o planejado e o que aconteceu: receitas, despesas por categoria, dívidas, metas e o dinheiro livre
            de cada um. Muitos valores já vêm <strong>automaticamente</strong> (contas fixas e avulsas, parcela da dívida, caixinhas); use
            <strong> Ajustar planejado</strong> na linha para mudar só aquele mês. No mês seguinte, use <strong>Copiar
            planejado</strong> do mês anterior (nunca sobrescreve o que já foi ajustado).
          </Passo>
          <Passo titulo="O retrato do mês" href="/planejamento">
            Por categoria: o planejado, o que saiu pela conta, o que foi no cartão e a situação. Abra <strong>Ver
            itens</strong> para ver cada gasto. O &ldquo;Pago&rdquo; nunca é digitado: vem dos lançamentos.
          </Passo>
        </Passos>
        <p className="mt-3">Situações do planejamento: <strong>ok</strong> (abaixo de 80%), <strong>atenção</strong> (80 a 99%),
          <strong> no limite</strong> (100%), <strong>estourado</strong> (passou) e <strong>sem planejamento</strong> (gastou sem ter
          planejado).</p>
      </Secao>

      <Secao n={6}>
        <ul className="flex flex-col gap-2">
          <Item><strong>Dívidas:</strong> registre cada pagamento pelo botão <strong>Pagar</strong>. Juros, acréscimos e descontos
            negociados entram em &ldquo;Juros, acréscimo ou desconto&rdquo;. Se aparecer o alerta <strong>parcela não cobre os
            juros</strong>, a dívida nunca acaba com essa parcela: priorize renegociar ou aumentar o valor.</Item>
          <Item><strong>Metas:</strong> use <strong>Guardar</strong> ao separar dinheiro e <strong>Resgatar</strong> ao usar. A tela
            mostra quanto guardar por mês para chegar no alvo na data.</Item>
          <Item><strong>Reserva de emergência:</strong> o Início (em Ver detalhes do mês) mostra quantos meses de gastos essenciais ela cobre. Um bom
            objetivo é de 3 a 6 meses.</Item>
        </ul>
      </Secao>

      <Secao n={7}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Rotina quando="Todo dia (ou quando gastar)">Lançar compras de cartão e Pix.</Rotina>
          <Rotina quando="Toda semana · 10 minutos">
            Abrir o Início juntos: o que vence, a sobra do mês e o limite dos cartões.
          </Rotina>
          <Rotina quando="Quando a fatura fechar">
            Informar o valor do banco, lançar o que faltou e pagar a fatura.
          </Rotina>
          <Rotina quando="Virada do mês">
            Receber os salários, copiar o planejado, pagar as contas do mês, guardar nas metas.
          </Rotina>
          <Rotina quando="Fim do mês">
            Olhar o Planejamento e a sobra, conversar sobre o que estourou e <Link href="/configuracoes/exportar" className={LINK}>exportar</Link>{" "}
            o mês (pdf ou xlsx, em Configurações › Exportar) para guardar.
          </Rotina>
        </div>
      </Secao>

      <Secao n={8}>
        <div className="flex flex-col gap-2">
          <Pergunta texto="Por que não consigo excluir uma conta, cartão ou categoria?">
            Porque ela já está em uso em algum lançamento. Use <strong>Desativar</strong>: ela some das opções, mas o histórico
            continua certo. Dá para <strong>Reativar</strong> depois. Numa categoria principal, basta uma subcategoria em
            uso para a exclusão ser recusada, e nesse caso nada é apagado.
          </Pergunta>
          <Pergunta texto="Qual a diferença entre cancelar e excluir um lançamento?">
            <strong>Cancelar</strong> deixa o lançamento na lista, riscado, mas tira dos saldos, do resumo e das contas pagas
            (ex.: um Pix que voltou ou um boleto que não foi pago). Dá para <strong>Reativar</strong> depois. Use o filtro
            Cancelados para achá-los. <strong>Excluir</strong> apaga de vez e não dá para desfazer.
          </Pergunta>
          <Pergunta texto="Quem mudou esse valor?">
            Veja em <strong>Configurações → Histórico</strong>: cada inclusão, alteração, cancelamento e exclusão aparece com
            quem fez, quando e o que mudou (ex.: valor de R$ 100,00 para R$ 120,00). Dá para filtrar por pessoa e por tipo de
            cadastro.
          </Pergunta>
          <Pergunta texto="Como sei o que está para vencer?">
            O <strong>sino</strong> no topo do menu mostra quantos vencimentos há nos próximos 5 dias (vermelho quando algo
            vence hoje ou já venceu). O Início também mostra os avisos, e a lista completa fica no sino: &ldquo;Sua conta
            Aluguel vence daqui 5 dias&rdquo;, &ldquo;Sua fatura vence amanhã&rdquo;, &ldquo;vence hoje&rdquo;. Entram contas a
            pagar em aberto (fixas, variáveis e avulsas), faturas em aberto e dívidas com dia de vencimento sem pagamento no mês. Pagou, o aviso some. Os avisos
            aparecem quando você abre a plataforma; o celular não recebe notificação com o app fechado.
          </Pergunta>
          <Pergunta texto="Fixa, variável ou avulsa: qual escolher?">
            <strong>Fixa</strong>: se repete todo mês com o mesmo valor (aluguel, salário). <strong>Variável</strong>: se repete
            todo mês, mas o valor muda (luz, comissão); você digita o valor ao pagar ou receber. <strong>Avulsa</strong>: acontece
            uma vez só, com valor e data (IPVA, um freela combinado). Na dúvida entre fixa e variável, pense: &ldquo;eu sei o
            valor antes de chegar?&rdquo; Se sim, é fixa.
          </Pergunta>
          <Pergunta texto="Cadastrei uma conta avulsa errada. Como tiro?">
            Use <strong>Excluir</strong> na própria conta. Se ela já foi paga ou recebida, cancele antes o lançamento em
            Lançamentos (a avulsa fica presa ao pagamento). Fixas e variáveis não são excluídas: use <strong>Remover</strong>,
            que guarda os meses anteriores no histórico.
          </Pergunta>
          <Pergunta texto="O que querem dizer os números do Início?">
            Cada um tem um <strong>O que é isso?</strong> embaixo. Em resumo: <strong>Disponível para gastar</strong> é o que
            sobra nas contas depois de tudo o que ainda vence no mês; <strong>Sobra do mês</strong> é o que entrou menos o que
            saiu até agora; <strong>Ainda falta sair</strong> é o planejado que ainda não aconteceu.
          </Pergunta>
          <Pergunta texto="Uma compra caiu na fatura errada.">
            Ao editar a compra, ajuste &ldquo;Fatura da 1ª parcela (mês do vencimento)&rdquo;. Isso acontece quando o banco fecha a
            fatura num dia diferente do cadastrado.
          </Pergunta>
          <Pergunta texto="Qual a diferença entre a sobra do mês e o saldo da conta?">
            A sobra é o resultado do mês (o que entrou menos o que foi gasto, contando o cartão no mês da fatura). O saldo é o
            dinheiro que está na conta hoje. Eles diferem por faturas ainda não pagas e por gastos de outros meses.
          </Pergunta>
          <Pergunta texto="A conta aparece como atrasada, mas já paguei.">
            Registre o pagamento com o botão <strong>Pagar</strong> em Contas do mês › A pagar. A plataforma só sabe que foi pago quando
            há um lançamento ligado à conta naquele mês, e impede pagar duas vezes.
          </Pergunta>
          <Pergunta texto="Esqueci minha senha.">
            Na tela de login, toque em <strong>Esqueci minha senha</strong> e informe o e-mail. Abra o link recebido no
            <strong> mesmo navegador</strong> e crie a senha nova: pelo menos 8 caracteres, com letra maiúscula, minúscula,
            número e caractere especial. Logado, dá para trocar a senha no Perfil.
          </Pergunta>
          <Pergunta texto="Dá para entrar com a digital ou o rosto?">
            Sim. Entre uma vez com a senha, vá em <strong>Perfil → Entrar com biometria</strong> e toque em
            <strong> Ativar neste aparelho</strong>. Depois, no login, use <strong>Entrar com biometria</strong>. Cada
            aparelho é cadastrado separado, e a senha continua valendo. No celular, funciona pelo endereço https do app.
          </Pergunta>
          <Pergunta texto="Posso mudar a minha cor?">
            Não. A cor de cada pessoa é fixa, para que o histórico das compras continue fazendo sentido.
          </Pergunta>
        </div>
      </Secao>
    </div>
  );
}

const SECOES = [
  { id: "como-pensa", titulo: "Como a plataforma pensa" },
  { id: "configuracao", titulo: "Configuração inicial" },
  { id: "recorrentes", titulo: "Contas a pagar e a receber" },
  { id: "dia-a-dia", titulo: "No dia a dia" },
  { id: "planejar", titulo: "Planejar o mês" },
  { id: "dividas-metas", titulo: "Dívidas e metas" },
  { id: "rotina", titulo: "Rotina recomendada" },
  { id: "perguntas", titulo: "Perguntas rápidas" },
] as const;

const LINK = "text-emerald-700 underline dark:text-emerald-400";

function Secao({ n, children }: { n: number; children: ReactNode }) {
  const s = SECOES[n - 1];
  return (
    <section id={s.id} className="scroll-mt-4 rounded-xl border border-zinc-200 bg-white p-4 text-sm leading-relaxed text-zinc-700 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
      <h2 className="mb-3 text-base font-semibold text-zinc-900 dark:text-zinc-100">{n}. {s.titulo}</h2>
      {children}
    </section>
  );
}

function Item({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <span aria-hidden className="text-emerald-700 dark:text-emerald-400">•</span>
      <span>{children}</span>
    </li>
  );
}

function Passos({ children }: { children: ReactNode }) {
  return <ol className="flex flex-col gap-3">{children}</ol>;
}

function Passo({ titulo, href, children }: { titulo: string; href: string; children: ReactNode }) {
  return (
    <li className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
      <p className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <strong className="text-zinc-900 dark:text-zinc-100">{titulo}</strong>
        <Link href={href} className={`text-xs ${LINK}`}>Abrir {titulo.toLowerCase()} →</Link>
      </p>
      <p>{children}</p>
    </li>
  );
}

function Dica({ children }: { children: ReactNode }) {
  return (
    <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
      <strong>Dica:</strong> {children}
    </p>
  );
}

function Rotina({ quando, children }: { quando: string; children: ReactNode }) {
  return (
    <Card>
      <p className="mb-1 font-semibold text-zinc-900 dark:text-zinc-100">{quando}</p>
      <p>{children}</p>
    </Card>
  );
}

function Pergunta({ texto, children }: { texto: string; children: ReactNode }) {
  return (
    <Expansivel rotulo={texto}>
      <p>{children}</p>
    </Expansivel>
  );
}
