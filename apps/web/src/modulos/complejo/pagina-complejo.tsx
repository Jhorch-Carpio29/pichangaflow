"use client";

import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { LogoEmpresa } from "@/components/marca/logo-empresa";
import { Tarjeta } from "@/components/ui/tarjeta";
import { ConMarcaDelComplejo } from "./marca-del-complejo";

export function PaginaComplejo() {
  return <ConMarcaDelComplejo>{(empresa) => <PortadaDelComplejo nombre={empresa.nombre} logoUrl={empresa.logoUrl} />}</ConMarcaDelComplejo>;
}

function PortadaDelComplejo({ nombre, logoUrl }: { nombre: string; logoUrl: string | null }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-marca text-white">
        <nav aria-label="Cuenta" className="mx-auto flex w-full max-w-4xl justify-end gap-2 px-4 pt-4 sm:px-6">
          <Link href="/ingresar" className="rounded-control px-3 py-2 text-sm font-medium text-white hover:bg-white/15">
            Ingresar
          </Link>
          <Link href="/registrarse" className="rounded-control bg-white px-3 py-2 text-sm font-semibold text-marca-fuerte hover:bg-white/90">
            Crear cuenta
          </Link>
        </nav>
        <div className="mx-auto flex w-full max-w-4xl items-center gap-3 px-4 pt-6 pb-14 sm:px-6">
          <LogoEmpresa nombre={nombre} logoUrl={logoUrl} claro tamano="lg" />
          <div className="min-w-0">
            <h1 className="truncate text-3xl font-semibold">{nombre}</h1>
            <p className="mt-1">Complejo deportivo</p>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        <Tarjeta className="flex items-center gap-4 p-6">
          <span className="grid size-11 shrink-0 place-items-center rounded-control bg-marca text-white">
            <CalendarCheck className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-texto">Muy pronto podrás reservar aquí</h2>
            <p className="mt-0.5 text-sm text-texto-suave">Estamos preparando los horarios y las canchas de este complejo.</p>
          </div>
        </Tarjeta>
      </main>
    </div>
  );
}
