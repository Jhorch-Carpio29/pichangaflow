import { cn } from "@/lib/cn";
import { inicialesDe } from "@/lib/iniciales";

type LogoEmpresaProps = {
  nombre: string;
  /** Logo subido por el Admin de empresa. Sin logo se muestran sus iniciales. */
  logoUrl?: string | null;
  /** Para fondos de color: el sello va en blanco translúcido. */
  claro?: boolean;
  tamano?: "sm" | "md" | "lg";
  className?: string;
};

const TAMANOS = { sm: "size-8 text-sm", md: "size-10 text-base", lg: "size-14 text-xl" };

/** Sello de la empresa: su logo o, si no tiene, sus iniciales con su color. */
export function LogoEmpresa({ nombre, logoUrl, claro = false, tamano = "md", className }: LogoEmpresaProps) {
  if (logoUrl) {
    return (
      // El logo ya viene reducido y en caché; no necesita la optimización de Next.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={logoUrl} alt="" className={cn("shrink-0 rounded-tarjeta bg-white object-contain p-1", TAMANOS[tamano], claro && "ring-1 ring-white/25", className)} />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-tarjeta font-titulo font-semibold tracking-tight",
        TAMANOS[tamano],
        // Sobre el color de la marca se oscurece (no se aclara): así el texto blanco siempre se lee.
        claro ? "bg-black/20 text-white ring-1 ring-white/25" : "bg-marca text-white",
        className,
      )}
    >
      {inicialesDe(nombre)}
    </span>
  );
}
