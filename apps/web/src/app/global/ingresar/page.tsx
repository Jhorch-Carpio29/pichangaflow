import type { Metadata } from "next";
import { Logo } from "@/components/marca/logo";
import { FondoAnimado } from "@/components/portada/fondo-animado";
import { FormularioIngreso } from "@/modulos/acceso/formulario-ingreso";

export const metadata: Metadata = { title: "Ingresar" };

export default function PaginaIngreso() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="zona-oscura relative isolate hidden overflow-hidden bg-menu p-12 lg:flex lg:flex-col lg:justify-between">
        <FondoAnimado />
        <div className="relative">
          <Logo claro />
        </div>
        <div className="relative max-w-md">
          <p className="font-titulo text-3xl leading-tight font-semibold text-white">Toda tu plataforma, en un solo panel</p>
          <p className="mt-3 text-menu-texto">Administra empresas, planes y accesos con seguridad.</p>
        </div>
      </aside>

      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="lg:hidden">
            <Logo />
          </div>
          <h1 className="mt-8 text-2xl font-semibold text-texto lg:mt-0">Ingresa al panel global</h1>
          <p className="mt-1 mb-6 text-texto-suave">Acceso solo para el Admin Global.</p>
          <FormularioIngreso />
        </div>
      </main>
    </div>
  );
}
