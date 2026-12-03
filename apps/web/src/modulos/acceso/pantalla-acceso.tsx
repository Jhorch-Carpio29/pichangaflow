import type { ReactNode } from "react";
import { Logo } from "@/components/marca/logo";
import { LogoEmpresa } from "@/components/marca/logo-empresa";
import { FondoAnimado } from "@/components/portada/fondo-animado";

type PantallaAccesoProps = {
  titulo: string;
  descripcion: string;
  frase?: string;
  /** Si llega, la pantalla lleva la marca del complejo en vez de la de PichangaFlow. */
  empresa?: { nombre: string; logoUrl?: string | null };
  children: ReactNode;
};

function PanelPichangaFlow({ frase }: { frase: string }) {
  return (
    <aside className="zona-oscura relative isolate hidden overflow-hidden bg-menu p-12 lg:flex lg:flex-col lg:justify-between">
      <FondoAnimado />
      <div className="relative">
        <Logo claro />
      </div>
      <p className="relative max-w-md font-titulo text-3xl leading-tight font-semibold text-white">{frase}</p>
    </aside>
  );
}

function PanelDelComplejo({ nombre, logoUrl, frase }: { nombre: string; logoUrl?: string | null; frase: string }) {
  return (
    <aside className="zona-oscura relative isolate hidden overflow-hidden bg-marca p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <div className="absolute inset-0 -z-10 bg-linear-to-br from-black/0 via-black/20 to-black/55" aria-hidden="true" />
      <div className="absolute -right-24 -bottom-24 -z-10 size-96 rounded-full border-[48px] border-white/5" aria-hidden="true" />

      <div className="flex items-center gap-3">
        <LogoEmpresa nombre={nombre} logoUrl={logoUrl} claro tamano="lg" />
        <p className="truncate font-titulo text-xl font-semibold">{nombre}</p>
      </div>

      <div>
        <p className="max-w-md font-titulo text-3xl leading-tight font-semibold">{frase}</p>
        <p className="mt-10 text-sm text-white/80">Con tecnología de PichangaFlow</p>
      </div>
    </aside>
  );
}

/** Diseño común de ingreso, registro y enlaces: marca a la izquierda y formulario a la derecha. */
export function PantallaAcceso({ titulo, descripcion, frase = "Tu complejo deportivo, en orden y en tiempo real", empresa, children }: PantallaAccesoProps) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      {empresa ? <PanelDelComplejo nombre={empresa.nombre} logoUrl={empresa.logoUrl} frase={frase} /> : <PanelPichangaFlow frase={frase} />}

      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="lg:hidden">
            {empresa ? (
              <span className="flex items-center gap-3">
                <LogoEmpresa nombre={empresa.nombre} logoUrl={empresa.logoUrl} />
                <span className="truncate font-titulo text-lg font-semibold text-texto">{empresa.nombre}</span>
              </span>
            ) : (
              <Logo />
            )}
          </div>
          <h1 className="mt-8 text-2xl font-semibold text-texto lg:mt-0">{titulo}</h1>
          <p className="mt-1 mb-6 text-texto-suave">{descripcion}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
