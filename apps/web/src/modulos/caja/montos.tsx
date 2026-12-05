import { formatearFecha, formatearHora, formatearSoles, type PorMedio } from "@pichangaflow/shared";
import { cn } from "@/lib/cn";

export const total = ({ efectivo, yape, plin }: PorMedio) => efectivo + yape + plin;

export const fechaYHora = (iso: string) => `${formatearFecha(new Date(iso))} · ${formatearHora(new Date(iso))}`;

/** Un monto con signo: verde si entra o sobra, rojo si sale o falta. */
export function MontoConSigno({ centimos, className }: { centimos: number; className?: string }) {
  return (
    <span className={cn("font-semibold tabular-nums", centimos > 0 && "text-exito", centimos < 0 && "text-error", className)}>
      {centimos > 0 ? "+" : ""}
      {formatearSoles(centimos)}
    </span>
  );
}

/** La diferencia de un cierre dicha en palabras: cuadra, sobra o falta. */
export function textoDiferencia(centimos: number) {
  if (centimos === 0) return "Cuadra";
  return centimos > 0 ? `Sobra ${formatearSoles(centimos)}` : `Falta ${formatearSoles(-centimos)}`;
}
