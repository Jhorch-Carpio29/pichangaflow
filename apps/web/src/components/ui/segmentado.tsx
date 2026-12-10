import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Opcion<Valor extends string> = { valor: Valor; nombre: string; icono?: ReactNode };

type SegmentadoProps<Valor extends string> = {
  etiqueta: string;
  /** Nombre del grupo de radios: debe ser único en el formulario. */
  nombre: string;
  opciones: readonly Opcion<Valor>[];
  valor: Valor;
  alCambiar: (valor: Valor) => void;
};

/** Elegir una opción entre pocas (2 a 4) con botones lado a lado. Son radios: se recorren con flechas. */
export function Segmentado<Valor extends string>({ etiqueta, nombre, opciones, valor, alCambiar }: SegmentadoProps<Valor>) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-texto">{etiqueta}</legend>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}>
        {opciones.map((opcion) => (
          <label
            key={opcion.valor}
            className={cn(
              "flex cursor-pointer items-center justify-center gap-2 rounded-control border px-3 py-2 text-sm font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-marca [&_svg]:size-4",
              valor === opcion.valor ? "border-marca bg-marca-suave text-marca-fuerte shadow-[0_0_0_3px_color-mix(in_srgb,var(--marca)_15%,transparent)]" : "border-borde-fuerte bg-superficie text-texto hover:border-marca/50",
            )}
          >
            <input type="radio" name={nombre} value={opcion.valor} checked={valor === opcion.valor} onChange={() => alCambiar(opcion.valor)} className="sr-only" />
            {opcion.icono}
            {opcion.nombre}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
