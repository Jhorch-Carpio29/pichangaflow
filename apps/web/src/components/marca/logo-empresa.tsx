import { cn } from "@/lib/cn";
import { inicialesDe } from "@/lib/iniciales";

type LogoEmpresaProps = {
  nombre: string;
  /** Para fondos de color: el sello va en blanco translúcido. */
  claro?: boolean;
  tamano?: "md" | "lg";
  className?: string;
};

/**
 * Sello de la empresa con sus iniciales y su color. Cuando el Admin de empresa
 * suba su logo (configuración del complejo), este componente lo mostrará en su lugar.
 */
export function LogoEmpresa({ nombre, claro = false, tamano = "md", className }: LogoEmpresaProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-tarjeta font-titulo font-semibold tracking-tight",
        tamano === "lg" ? "size-14 text-xl" : "size-10 text-base",
        claro ? "bg-white/15 text-white ring-1 ring-white/25" : "bg-marca text-white",
        className,
      )}
    >
      {inicialesDe(nombre)}
    </span>
  );
}
