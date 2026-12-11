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
          Como a TxS Finances funciona: primeiro a configuração (uma vez só), depois o dia a dia e o que cada número quer dizer.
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
          <Item><strong>Cada valor pertence a um mês.</strong> Um Pix conta no mês da data. <strong>Uma compra no cartão conta no mês em que a fatura vence</strong>, não no mês da compra. O seletor de mês (◀ mês ▶) no topo das telas muda tudo para aquele mês.</Item>
          <Item><strong>Nada conta em dobro:</strong> a compra no cartão é o gasto; pagar a fatura é só o dinheiro saindo da conta. Transferir entre contas de vocês não é receita nem despesa.</Item>
          <Item><strong>Tudo se recalcula na hora,</strong> como numa planilha. Se a Ana lança algo no celular, a tela do Leo se atualiza sozinha.</Item>
          <Item><strong>Nada é criado sozinho:</strong> categorias, contas e planejamentos são cadastrados por vocês. A plataforma só gera o que vem de algo que vocês lançaram (por exemplo, as parcelas de uma compra).</Item>
          <Item><strong>A cor de cada pessoa</strong> é fixa e mostra quem usou cada compra de cartão. A situação (paga, atrasada, estourado…) sempre aparece escrita, nunca só pela cor.</Item>
        </ul>
        <p className="mb-2 mt-4 font-semibold text-zinc-900 dark:text-zinc-100">O que cada ação mexe</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-zinc-500">
              <tr><th className="py-1 pr-3 font-medium">Você faz</th><th className="py-1 pr-3 font-medium">Saldo da conta</th><th className="py-1 font-medium">Conta no mês como</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {ACOES.map(([faz, saldo, conta]) => (
                <tr key={faz}><td className="py-1.5 pr-3">{faz}</td><td className="py-1.5 pr-3">{saldo}</td><td className="py-1.5">{conta}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Secao>

      <Secao n={2}>
        <p className="mb-3">
          Faça nesta ordem. O <Link href="/primeiros-passos" className={LINK}>assistente de primeiros passos</Link> guia um passo
          de cada vez, e cada um pode ser pulado e retomado depois. Enquanto falta algo, o Início mostra o que ainda falta (ou
          toque em <strong>Não mostrar mais</strong> para esconder; o assistente continua aqui).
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
            investimento. Tudo o que for lançado a partir dessa data mexe no saldo, então não lance de novo o que já está nesse
            saldo. A Ana e o Leo podem ter cada um uma conta com o mesmo nome: ela aparece como <strong>Banco do Brasil · Ana</strong>,
            e a tela separa as contas por pessoa. Se cada um tem um &ldquo;dinheiro livre&rdquo; pessoal, crie uma conta
            <strong> Livre</strong> com o titular: o casal vê só quanto foi transferido para ela, não os gastos lá dentro.
          </Passo>
          <Passo titulo="Cartões" href="/configuracoes/cartoes">
            Nome, titular, limite, <strong>dia de fechamento</strong> e <strong>dia de vencimento</strong>, conferidos no app do
            banco. São esses dias que decidem em qual fatura cada compra cai.
          </Passo>
          <Passo titulo="Categorias" href="/configuracoes/categorias">
            Crie as de despesa (Moradia, Supermercado, Lazer…) e as de receita (Salário, Vendas…). Marque como
            <strong> essencial</strong> o que não dá para cortar: isso alimenta os indicadores e o cálculo da reserva. Use
            subcategoria só quando ajudar (ex.: Moradia › Condomínio). Para editar ou excluir uma subcategoria, clique em
            <strong> Editar</strong> na principal. Excluir a principal leva junto as subcategorias dela.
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
            Em <strong>Contas do mês › A pagar</strong>, os mesmos três tipos: <strong>fixa</strong> (aluguel, internet: já
            aparece com o valor), <strong>variável</strong> (luz, água, gás: você cadastra um <strong>valor planejado</strong>,
            a sua estimativa, e ao pagar digita o <strong>valor real pago</strong>; a tela mostra a diferença) e
            <strong> avulsa</strong> (IPVA, IPTU em cota única: valor e data, uma vez só). O botão <strong>Pagar</strong>
            registra o pagamento; ali dá para anexar o <strong>comprovante</strong> (foto ou PDF, opcional). No dia do
            vencimento, a conta ainda não paga aparece em <strong>Para confirmar</strong>, no topo do Início: um clique em
            <strong> Confirmar pagamento</strong> registra com a data de hoje. Se o valor de uma fixa ou o planejado de uma
            variável mudar, use <strong>Novo valor a partir de…</strong>: os meses anteriores ficam como estavam.
          </Passo>
          <Passo titulo="Assinaturas no cartão" href="/contas/pagar">
            Streaming, assinatura de IA, academia: cadastre em <strong>A pagar</strong> com a forma <strong>Cartão de
            crédito</strong>. Valor sempre igual, em real: <strong>fixa</strong>. Cobrada em dólar: <strong>variável</strong>,
            com um valor planejado aproximado, porque o câmbio e o IOF mudam o valor. Todo mês ela aparece como pendente, e o <strong>Pagar</strong> lança a compra
            na fatura certa. Antes de você clicar, ela já conta no planejado, mas ainda não na fatura.
          </Passo>
        </Passos>
      </Secao>

      <Secao n={4}>
        <Passos>
          <Passo titulo="Compras no cartão" href="/cartoes">
            Lance cada compra com cartão, categoria, número de parcelas e <strong>quem usou</strong>. Use sempre a
            <strong> data real da compra</strong>: é ela que decide a fatura. Exemplo: o Leo comprou em 25/11 e só lançou em
            08/12; com a data 25/11, a compra cai na fatura de dezembro; com 08/12, iria para janeiro. Compra antiga parcelada
            (ex.: 10× com 3 já pagas)? Informe as <strong>parcelas já pagas antes de cadastrar</strong>. Estorno ou crédito:
            marque &ldquo;É estorno&rdquo; e ele abate a fatura. Se o banco colocou a compra em outra fatura, use
            <strong> O banco colocou em outra fatura?</strong>.
          </Passo>
          <Passo titulo="Fatura" href="/cartoes">
            Em <strong>Cartões</strong>, cada fatura mostra o total das compras lançadas, o pago e o que falta. O botão
            <strong> Ver compras</strong> abre as compras da fatura para conferir, editar ou excluir. Com tudo lançado, o total
            é igual ao do app do banco; se não bater, falta lançar alguma compra. Depois, use <strong>Pagar fatura</strong>
            (pode pagar em partes).
          </Passo>
          <Passo titulo="Lançamentos" href="/lancamentos">
            O que já aconteceu e não é compra de cartão nem conta cadastrada em Contas do mês: um Pix no mercado, um boleto
            pago na hora, uma transferência entre contas ou para o dinheiro livre de cada um. Com data futura, ele fica{" "}
            <strong>Agendado</strong> e só mexe no saldo quando a data chegar. Conta que ainda vai vencer (ex.: o IPVA do mês
            que vem) fica melhor como <strong>avulsa</strong> em A pagar: assim ela ganha o aviso de vencimento. Lançou
            errado? Use <strong>Editar</strong> ou <strong>Excluir</strong>. No topo, o gráfico de receitas × despesas dos
            últimos 6 meses e o card <strong>Totais</strong> do mês, com dívidas, faturas, metas e transferências separadas. Para guardar o recibo, anexe o <strong>comprovante</strong> ao
            lançar ou depois, em <strong>Anexar comprovante</strong>; o <strong>📎 Ver comprovante</strong> abre o arquivo.
          </Passo>
        </Passos>
        <Dica>Lance no mesmo dia, de preferência pelo celular: leva 3 toques e evita esquecer.</Dica>
      </Secao>

      <Secao n={5}>
        <Passos>
          <Passo titulo="Planejamento" href="/planejamento">
            Uma tela só com o planejado e o que aconteceu: receitas, despesas por categoria, dívidas, metas e o dinheiro livre
            de cada um. De onde vem o planejado de cada linha: na <strong>categoria</strong>, o valor que vocês digitaram ou,
            sem ele, a soma das contas fixas e avulsas da categoria; na <strong>dívida</strong>, a parcela combinada; nas
            <strong> metas</strong> e no <strong>dinheiro livre</strong>, só o que vocês digitarem. Use <strong>Ajustar
            planejado</strong> na linha para mudar só aquele mês e <strong>Copiar planejado</strong> para trazer o mês anterior
            (nunca sobrescreve o que já foi ajustado).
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
          <Item><strong>O que é:</strong> empréstimo, financiamento, acordo ou imposto atrasado.</Item>
          <Item><strong>Como cadastrar:</strong> em <Link href="/dividas" className={LINK}>Dívidas</Link>, informe o
            <strong> valor original</strong> (quanto a dívida era), em quantas parcelas (vazio = sem parcelas), o valor da
            parcela (vem do valor ÷ parcelas; troque se o boleto for outro) e quantas já pagou antes do app. Se negociaram,
            informe também o <strong>valor do acordo</strong> (opcional): o saldo passa a contar a partir dele e a tela mostra
            quanto vocês economizaram.</Item>
          <Item><strong>Pagar:</strong> em Dívidas (&ldquo;Pagar&rdquo;) ou em Lançamentos › Novo lançamento ›
            <strong> Dívida</strong>. Escolha a dívida: se ela é parcelada, o valor já vem com a próxima parcela (&ldquo;parcela 5
            de 10&rdquo;); se não, informe quanto pagou. O dinheiro sai da conta e o saldo da dívida desce. Não conta como
            despesa: nos Lançamentos, as dívidas pagas aparecem separadas das despesas.</Item>
          <Item><strong>O que a tela mostra:</strong> o saldo, o % quitado, <strong>quantas parcelas foram pagas e quantas
            faltam</strong> (um pagamento que cobriu 2 parcelas conta 2) e a economia do acordo. Se o valor mudar depois
            (novo acordo, multa, desconto), use &ldquo;Editar&rdquo; na dívida.</Item>
        </ul>
      </Secao>

      <Secao n={7}>
        <ul className="flex flex-col gap-2">
          <Item><strong>O que é:</strong> dinheiro que vocês <strong>separam para um objetivo</strong>: viagem, carro, reserva de
            emergência. Guardar <strong>não é gasto</strong>; o dinheiro continua de vocês.</Item>
          <Item><strong>Guardar:</strong> escolha de qual conta sai. Se a meta fica em outra conta (ex.: a reserva na
            poupança), o dinheiro vai para ela. Se fica na mesma conta, o saldo não muda; o valor só fica marcado como da meta e
            deixa de contar no &ldquo;Disponível para gastar&rdquo;.</Item>
          <Item><strong>Resgatar:</strong> devolve o dinheiro para a conta.</Item>
          <Item><strong>O que a tela mostra:</strong> o % atingido, <strong>quanto guardar por mês</strong> para chegar na data e a
            previsão de quando termina.</Item>
          <Item><strong>Reserva de emergência:</strong> marque uma meta como reserva. O topo da tela Metas mostra
            quantos meses de gastos essenciais ela cobre. Um bom objetivo é de 3 a 6 meses.</Item>
          <Item><strong>Meta ou planejamento?</strong> O planejamento diz quanto vocês pretendem <strong>gastar</strong>. A meta
            guarda dinheiro que <strong>não é para gastar</strong>.</Item>
        </ul>
      </Secao>

      <Secao n={8}>
        <p className="mb-3 rounded-lg bg-zinc-100 p-3 dark:bg-zinc-800/60">
          Exemplo: a Ana e o Leo têm R$ 5.000 na conta. Desse valor, R$ 1.000 estão guardados na reserva. A fatura de R$ 1.200
          vence dia 10 e a luz (uns R$ 150) ainda não foi paga.
        </p>
        <p className="mb-3">
          O Início mostra só o essencial: o que pede ação, dois números de hoje e o gráfico de renda × saídas dos últimos 6 meses.
          O detalhe de cada parte fica na sua tela, sempre no topo: um gráfico de 6 meses à esquerda e o mês à direita.
        </p>
        <ul className="flex flex-col gap-2">
          <Item><strong>Saldo em contas (Início):</strong> a soma de hoje das contas do pote, sem o dinheiro livre de cada um.
            No exemplo: <strong>R$ 5.000</strong>.</Item>
          <Item><strong>Disponível para gastar (Início):</strong> o que dá para gastar até o fim do mês sem faltar para nada. No exemplo:
            5.000 − 1.000 (reserva) − 1.200 (fatura) − 150 (luz) = <strong>R$ 2.650</strong>.</Item>
          <Item><strong>Sobra do mês (Planejamento):</strong> quanto entrou menos o que foi gasto no mês (o cartão conta no mês da fatura).
            Dívidas pagas, o que foi guardado em metas, investimentos e o dinheiro livre também saem da sobra.</Item>
          <Item><strong>Ainda falta sair (A pagar):</strong> o que foi planejado para o mês e ainda não aconteceu, mais as faturas em aberto.</Item>
          <Item><strong>Patrimônio (Planejamento):</strong> tudo o que vocês têm nas contas, menos todas as faturas em aberto (incluindo as
            parcelas futuras) e o saldo das dívidas.</Item>
          <Item><strong>Limite do cartão (Cartões):</strong> uma compra parcelada ocupa o limite <strong>inteiro</strong> na hora e vai
            liberando conforme vocês pagam as faturas.</Item>
          <Item><strong>Gráficos de 6 meses:</strong> previsto × recebido (A receber), previsto × pago (A pagar), faturas × pago
            (Cartões), planejado × pago (Dívidas), planejado × guardado (Metas) e receitas × despesas (Lançamentos). Passe o
            mouse numa coluna para ver os valores ou abra <strong>Ver em tabela</strong>.</Item>
        </ul>
        <p className="mt-3">Os números principais têm um <strong>O que é isso?</strong> embaixo, com a explicação curta.</p>
      </Secao>

      <Secao n={9}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Rotina quando="Todo dia (ou quando gastar)">
            Lançar compras de cartão e Pix, com a data real, e responder o <strong>Para confirmar</strong> do Início.
          </Rotina>
          <Rotina quando="Toda semana · 10 minutos">
            Abrir juntos o Início (o que vence e o disponível), A pagar e Cartões (faturas e limite) e o Planejamento (a sobra do mês).
          </Rotina>
          <Rotina quando="Quando a fatura fechar">
            Abrir <strong>Ver compras</strong>, conferir com o app do banco, lançar o que faltou e pagar a fatura.
          </Rotina>
          <Rotina quando="Virada do mês">
            Receber os salários, copiar o planejado, pagar as contas do mês e guardar nas metas.
          </Rotina>
          <Rotina quando="Fim do mês">
            Olhar o Planejamento e a sobra, conversar sobre o que estourou e <Link href="/configuracoes/exportar" className={LINK}>exportar</Link>{" "}
            o mês (pdf ou xlsx, em Configurações › Exportar) para guardar.
          </Rotina>
        </div>
      </Secao>

      <Secao n={10}>
        <div className="flex flex-col gap-2">
          <Pergunta texto="Comprei no mês passado e só agora vou lançar. Que data uso?">
            A data real da compra. É ela que decide em qual fatura a compra cai. Se usar a data de hoje, a compra pode ir para
            a fatura seguinte. Se mesmo assim o banco colocou em outra fatura, use &ldquo;O banco colocou em outra fatura?&rdquo;
            na compra.
          </Pergunta>
          <Pergunta texto="Onde cadastro assinaturas (streaming, IA)?">
            Em <strong>Contas do mês › A pagar</strong>, com a forma <strong>Cartão de crédito</strong>: fixa se o valor é sempre
            igual em real, variável se for cobrada em dólar. Todo mês o <strong>Pagar</strong> lança a compra na fatura.
          </Pergunta>
          <Pergunta texto="Qual a diferença entre meta e planejamento?">
            O planejamento é quanto vocês pretendem gastar em cada categoria no mês. A meta é dinheiro separado para um
            objetivo, que não é para gastar: guardar não é despesa, e o dinheiro continua nas contas de vocês.
          </Pergunta>
          <Pergunta texto="Por que aparece “Banco do Brasil · Ana”?">
            Porque há mais de uma conta (ou cartão) com o mesmo nome na carteira. O nome de quem é a titular aparece junto para
            não confundir. Nome que não se repete aparece sozinho.
          </Pergunta>
          <Pergunta texto="Por que não consigo excluir uma conta, cartão ou categoria?">
            Porque ela já está em uso em algum lançamento. Use <strong>Desativar</strong>: ela some das opções, mas o histórico
            continua certo. Dá para <strong>Reativar</strong> depois. Numa categoria principal, basta uma subcategoria em
            uso para a exclusão ser recusada, e nesse caso nada é apagado.
          </Pergunta>
          <Pergunta texto="Lancei errado. Como corrijo?">
            Despesa, receita e transferência têm <strong>Editar</strong>. Para tirar um lançamento (um Pix que voltou, um boleto
            que não foi pago), use <strong>Excluir</strong>: ele sai dos saldos, do resumo e das contas pagas. Não dá para
            desfazer, mas fica registrado em Configurações → Histórico.
          </Pergunta>
          <Pergunta texto="Posso guardar o comprovante?">
            Sim, é opcional. Ao pagar uma conta ou uma dívida, ou num novo lançamento, use o campo <strong>Comprovante (foto ou
            PDF)</strong>: no celular ele abre a câmera ou a galeria. A foto é reduzida no próprio aparelho antes de enviar (e
            perde a localização GPS); o PDF vai como está, até 4 MB. Confirmou com 1 clique? Em Lançamentos, use
            <strong> Anexar comprovante</strong> no lançamento. O <strong>📎 Ver comprovante</strong> abre o arquivo. Só quem
            participa da carteira vê; excluir o lançamento apaga o comprovante junto. Cada carteira tem até 100 MB de
            comprovantes (uns 300).
          </Pergunta>
          <Pergunta texto="Quem mudou esse valor?">
            Veja em <strong>Configurações → Histórico</strong>: cada inclusão, alteração e exclusão aparece com
            quem fez, quando e o que mudou (ex.: valor de R$ 100,00 para R$ 120,00). Dá para filtrar por pessoa e por tipo de
            cadastro.
          </Pergunta>
          <Pergunta texto="Como sei o que está para vencer?">
            O <strong>sino</strong> no topo do menu mostra quantos vencimentos há nos próximos 5 dias (vermelho quando algo
            vence hoje ou já venceu). O Início também mostra os avisos, e a lista completa fica no sino: &ldquo;Sua conta
            Aluguel vence daqui 5 dias&rdquo;, &ldquo;Sua fatura vence amanhã&rdquo;, &ldquo;vence hoje&rdquo;. Entram contas a
            pagar em aberto (fixas, variáveis e avulsas), faturas em aberto e dívidas com dia de vencimento sem pagamento no mês.
            Pagou, o aviso some. Os avisos aparecem quando você abre a plataforma; o celular não recebe notificação com o app
            fechado.
          </Pergunta>
          <Pergunta texto="O que é o &ldquo;Para confirmar&rdquo;?">
            No dia do vencimento, a conta a pagar ou a parcela de dívida ainda não paga vai para o topo do Início e do sino em
            <strong> Para confirmar</strong>. <strong>Confirmar pagamento</strong> registra com a data de hoje: a conta fixa ou
            avulsa com conta cadastrada vai com 1 clique (no cartão, lança a compra 1× na fatura); a variável pede o valor real
            pago; sem conta cadastrada ou na dívida, você escolhe a conta. Se já venceu, você também informa a data em que pagou
            (vem preenchida com hoje). Dá para confirmar antes do vencimento pelos avisos de &ldquo;vence amanhã&rdquo;: a data do
            pagamento é a de hoje e o vencimento continua o mesmo. <strong>Não confirmar</strong> oferece &ldquo;Não foi cobrada
            este mês&rdquo; (sai do mês, do planejado e do disponível; desfaça em Contas do mês) ou &ldquo;Lembrar
            amanhã&rdquo; (o aviso volta no dia seguinte, para os dois).
          </Pergunta>
          <Pergunta texto="Fixa, variável ou avulsa: qual escolher?">
            <strong>Fixa</strong>: se repete todo mês com o mesmo valor (aluguel, salário). <strong>Variável</strong>: se repete
            todo mês, mas o valor muda (luz, comissão). A conta variável a pagar tem um valor planejado, que entra no
            planejamento, e você digita o valor real ao pagar; a renda variável não tem valor e só conta depois de recebida.
            <strong> Avulsa</strong>: acontece
            uma vez só, com valor e data (IPVA, um freela combinado). Na dúvida entre fixa e variável, pense: &ldquo;eu sei o
            valor antes de chegar?&rdquo; Se sim, é fixa.
          </Pergunta>
          <Pergunta texto="Cadastrei uma conta avulsa errada. Como tiro?">
            Use <strong>Excluir</strong> na própria conta. Se ela já foi paga ou recebida, exclua antes o lançamento em
            Lançamentos (a avulsa fica presa ao pagamento). Fixas e variáveis não são excluídas: use <strong>Remover</strong>,
            que guarda os meses anteriores no histórico.
          </Pergunta>
          <Pergunta texto="Uma compra caiu na fatura errada.">
            Confira a data da compra: ela decide a fatura. Se a data está certa e o banco fechou num dia diferente do
            cadastrado, ao editar a compra ajuste &ldquo;Fatura da 1ª parcela (mês do vencimento)&rdquo;.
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

/** "O que cada ação mexe" (seção 1). */
const ACOES = [
  ["Recebe o salário", "sobe", "renda"],
  ["Paga um Pix, boleto ou débito", "desce", "gasto da categoria"],
  ["Compra no cartão", "não muda", "gasto da categoria, no mês da fatura"],
  ["Paga a fatura", "desce", "não é gasto (a compra já contou)"],
  ["Paga uma dívida", "desce", "pagamento de dívida"],
  ["Guarda numa meta", "só muda se a meta fica em outra conta", "dinheiro guardado (não é gasto)"],
  ["Transfere entre contas", "uma desce, a outra sobe", "nada: o dinheiro só trocou de lugar"],
  ["Transfere para a conta livre", "desce", "dinheiro livre da pessoa"],
] as const;

const SECOES = [
  { id: "como-pensa", titulo: "Como a plataforma pensa" },
  { id: "configuracao", titulo: "Configuração inicial" },
  { id: "recorrentes", titulo: "Contas a pagar e a receber" },
  { id: "dia-a-dia", titulo: "No dia a dia" },
  { id: "planejar", titulo: "Planejar o mês" },
  { id: "dividas", titulo: "Dívidas" },
  { id: "metas", titulo: "Metas e reserva" },
  { id: "numeros", titulo: "Entendendo os números" },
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
