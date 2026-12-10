import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import { cn } from "@/lib/cn";

const estilosBoton = cva(
  "inline-flex items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition-all duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variante: {
        principal: "bg-marca text-white shadow-marca hover:bg-marca-fuerte",
        suave: "bg-marca-suave text-marca-fuerte hover:bg-marca hover:text-white",
        brillante: "bg-marca-brillo font-semibold text-menu shadow-[0_8px_28px_rgb(46_232_159/0.35)] hover:bg-white",
        secundario: "border border-borde-fuerte bg-superficie text-texto shadow-[0_1px_2px_rgb(31_36_51/0.05)] hover:border-marca/50 hover:text-marca-fuerte",
        fantasma: "text-texto-suave hover:bg-marca-suave hover:text-marca-fuerte",
        peligro: "bg-error text-white shadow-[0_4px_14px_rgb(180_35_24/0.3)] hover:bg-error/90",
      },
      tamano: {
        sm: "h-8 px-3 text-[0.8125rem]",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-base",
        icono: "size-10",
      },
    },
    defaultVariants: { variante: "principal", tamano: "md" },
  },
);

type BotonProps = ComponentProps<"button"> &
  VariantProps<typeof estilosBoton> & {
    /** Aplica el estilo al hijo, por ejemplo a un enlace. */
    comoHijo?: boolean;
    cargando?: boolean;
  };

export function Boton({ className, variante, tamano, comoHijo = false, cargando = false, children, ...props }: BotonProps) {
  const clases = cn(estilosBoton({ variante, tamano }), className);

  if (comoHijo) {
    return (
      <Slot.Root className={clases} {...props}>
        {children}
      </Slot.Root>
    );
  }

  return (
    <button type="button" className={clases} aria-busy={cargando || undefined} {...props} disabled={props.disabled || cargando}>
      {cargando && <LoaderCircle className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
