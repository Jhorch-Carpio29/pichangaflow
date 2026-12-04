import type { ComponentProps } from "react";
import { aHora } from "@pichangaflow/shared";
import { cn } from "@/lib/cn";

/** Horas cada 30 minutos. Con `hastaMedianoche`, incluye "24:00" como fin del día. */
function horas(hastaMedianoche: boolean) {
  const lista = Array.from({ length: 48 }, (_, indice) => aHora(indice * 30));
  return hastaMedianoche ? [...lista.slice(1), "24:00"] : lista;
}

type SelectorHoraProps = Omit<ComponentProps<"select">, "onChange" | "value"> & {
  valor: string;
  alCambiar: (hora: string) => void;
  hastaMedianoche?: boolean;
};

/**
 * Lista nativa de horas: rápida en celular, accesible con teclado y sin horas inválidas.
 * Si la hora guardada no está en la lista (por ejemplo 08:15), también se muestra.
 */
export function SelectorHora({ valor, alCambiar, hastaMedianoche = false, className, ...props }: SelectorHoraProps) {
  const opciones = horas(hastaMedianoche);
  const lista = opciones.includes(valor) ? opciones : [...opciones, valor].sort();

  return (
    <select
      value={valor}
      onChange={(evento) => alCambiar(evento.currentTarget.value)}
      className={cn(
        "h-9 rounded-control border border-borde-fuerte bg-superficie px-2 text-sm text-texto tabular-nums transition-colors disabled:cursor-not-allowed disabled:bg-superficie-suave disabled:opacity-60",
        className,
      )}
      {...props}
    >
      {lista.map((hora) => (
        <option key={hora} value={hora}>
          {hora === "24:00" ? "24:00 (medianoche)" : hora}
        </option>
      ))}
    </select>
  );
}
