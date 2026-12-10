import { colorNumero, PASTILLA, type Color } from "@/components/graficos/paleta";
import { cn } from "@/lib/cn";
import { inicialesDe } from "@/lib/iniciales";

/** Siempre el mismo color para el mismo nombre: la persona se reconoce en cada lista. */
export function colorDeNombre(nombre: string): Color {
  let suma = 0;
  for (const letra of nombre) suma = (suma * 31 + letra.charCodeAt(0)) >>> 0;
  return colorNumero(suma);
}

/** Círculo con las iniciales de una persona, en su color. */
export function Avatar({ nombre, color, className }: { nombre: string; color?: Color; className?: string }) {
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold", PASTILLA[color ?? colorDeNombre(nombre)], className)} aria-hidden="true">
      {inicialesDe(nombre || "?")}
    </span>
  );
}
