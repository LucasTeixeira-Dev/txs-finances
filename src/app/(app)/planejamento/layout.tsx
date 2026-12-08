/** Planejamento: planejado × gasto do mês (antigos Orçamento e Gastos mensais). */
export default function LayoutPlanejamento({ children }: LayoutProps<"/planejamento">) {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Planejamento</h1>
      {children}
    </div>
  );
}
