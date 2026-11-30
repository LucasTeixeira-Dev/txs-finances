import { Card } from "@/components/ui";

/** Placeholder das abas que ainda serão construídas. */
export function EmConstrucao({ titulo, descricao }: { titulo: string; descricao: string }) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">{titulo}</h1>
      <Card>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{descricao}</p>
        <p className="mt-3 text-xs font-medium uppercase tracking-wide text-amber-700 dark:text-amber-400">Em construção</p>
      </Card>
    </div>
  );
}
