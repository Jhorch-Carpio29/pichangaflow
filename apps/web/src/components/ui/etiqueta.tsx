import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

const estilosEtiqueta = cva("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs leading-none font-semibold whitespace-nowrap", {
  variants: {
    tono: {
      neutro: "bg-fondo text-texto-suave ring-1 ring-borde ring-inset",
      marca: "bg-marca-suave text-marca-fuerte",
      exito: "bg-exito-suave text-exito",
      aviso: "bg-aviso-suave text-aviso",
      error: "bg-error-suave text-error",
      info: "bg-info-suave text-info",
    },
  },
  defaultVariants: { tono: "neutro" },
});

type EtiquetaProps = ComponentProps<"span"> & VariantProps<typeof estilosEtiqueta>;

export function Etiqueta({ className, tono, ...props }: EtiquetaProps) {
  return <span className={cn(estilosEtiqueta({ tono }), className)} {...props} />;
}
