import type { ReactNode } from "react";
import { Logo } from "@/components/marca/logo";
import { FondoAnimado } from "@/components/portada/fondo-animado";

type PantallaAccesoProps = {
  titulo: string;
  descripcion: string;
  frase?: string;
  children: ReactNode;
};

/** Diseño común de ingreso, registro y enlaces: marca a la izquierda y formulario a la derecha. */
export function PantallaAcceso({ titulo, descripcion, frase = "Tu complejo deportivo, en orden y en tiempo real", children }: PantallaAccesoProps) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="zona-oscura relative isolate hidden overflow-hidden bg-menu p-12 lg:flex lg:flex-col lg:justify-between">
        <FondoAnimado />
        <div className="relative">
          <Logo claro />
        </div>
        <p className="relative max-w-md font-titulo text-3xl leading-tight font-semibold text-white">{frase}</p>
      </aside>

      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="lg:hidden">
            <Logo />
          </div>
          <h1 className="mt-8 text-2xl font-semibold text-texto lg:mt-0">{titulo}</h1>
          <p className="mt-1 mb-6 text-texto-suave">{descripcion}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
