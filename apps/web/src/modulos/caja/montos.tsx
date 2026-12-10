import { formatearFecha, formatearHora, formatearSoles, MEDIOS_CAJA, type MedioCaja, type PorMedio } from "@pichangaflow/shared";
import { PASTILLA, type Color } from "@/components/graficos/paleta";
import { cn } from "@/lib/cn";

/** Cada medio de la caja con su color, igual en el turno, los movimientos y los cierres. */
export const COLOR_MEDIO: Record<MedioCaja, Color> = { efectivo: "verde", yape: "violeta", plin: "cian" };

/** El medio como pastilla de su color. */
export function PastillaMedio({ medio }: { medio: MedioCaja }) {
  return <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-semibold", PASTILLA[COLOR_MEDIO[medio]])}>{MEDIOS_CAJA[medio]}</span>;
}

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
