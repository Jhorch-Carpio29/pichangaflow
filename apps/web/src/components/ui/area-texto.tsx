import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

type AreaTextoProps = ComponentProps<"textarea"> & {
  etiqueta: string;
  ayuda?: string;
  error?: string;
};

/** Texto de varias líneas, con el mismo aspecto que `Campo`. */
export function AreaTexto({ etiqueta, ayuda, error, className, id, ...props }: AreaTextoProps) {
  const idGenerado = useId();
  const idCampo = id ?? idGenerado;
  const idDetalle = `${idCampo}-detalle`;
  const detalle = error ?? ayuda;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={idCampo} className="text-sm font-medium text-texto">
        {etiqueta}
      </label>
      <textarea
        id={idCampo}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={detalle ? idDetalle : undefined}
        className={cn(
          "min-h-24 w-full rounded-control border border-borde-fuerte bg-superficie px-3.5 py-2.5 text-sm text-texto transition-[border-color,box-shadow] placeholder:text-texto-suave/80 hover:border-texto-suave/60 focus:border-marca focus:ring-4 focus:ring-marca/15 focus-visible:outline-none",
          error && "border-error focus:border-error focus:ring-error/15",
          className,
        )}
        {...props}
      />
      {detalle && (
        <p id={idDetalle} className={cn("text-xs", error ? "text-error" : "text-texto-suave")}>
          {detalle}
        </p>
      )}
    </div>
  );
}
