"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { esquemaEmpresaPublica } from "@pichangaflow/shared";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Store } from "lucide-react";
import { PantallaMensaje } from "@/components/marca/pantalla-mensaje";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Tarjeta } from "@/components/ui/tarjeta";
import { ErrorApi, pedirApi } from "@/lib/api";

function direccionPrincipal() {
  const { protocol, host } = window.location;
  return `${protocol}//${host.split(".").slice(1).join(".")}`;
}

function PantallaAviso({ error }: { error: Error }) {
  const codigo = error instanceof ErrorApi ? error.codigo : "";

  if (codigo === "empresa_suspendida") {
    return (
      <PantallaMensaje titulo="Servicio suspendido" descripcion={error.message}>
        <p className="text-sm text-texto-suave">Si eres el responsable, comunícate con PichangaFlow.</p>
      </PantallaMensaje>
    );
  }

  if (codigo === "empresa_no_encontrada") {
    return (
      <PantallaMensaje titulo="Complejo no encontrado" descripcion="Revisa que la dirección esté bien escrita.">
        <Boton onClick={() => window.location.assign(direccionPrincipal())}>Ir al inicio</Boton>
      </PantallaMensaje>
    );
  }

  return (
    <PantallaMensaje titulo="No pudimos cargar este complejo" descripcion="Es un problema temporal. Vuelve a intentarlo en unos minutos.">
      <Boton onClick={() => window.location.reload()}>Volver a intentar</Boton>
    </PantallaMensaje>
  );
}

export function PaginaComplejo() {
  const { data: empresa, error } = useQuery({
    queryKey: ["empresa-actual"],
    queryFn: () => pedirApi("/api/empresa-actual", { esquema: esquemaEmpresaPublica }),
  });

  if (error) return <PantallaAviso error={error} />;

  if (!empresa) {
    return (
      <main className="mx-auto max-w-3xl space-y-4 p-6" aria-busy="true">
        <Esqueleto className="h-10 w-64" />
        <Esqueleto className="h-40 w-full" />
      </main>
    );
  }

  // El color de la empresa reemplaza al de la marca solo en esta página.
  const colores = empresa.colorMarca ? ({ "--marca": empresa.colorMarca, "--marca-fuerte": empresa.colorMarca } as CSSProperties) : undefined;

  return (
    <div style={colores} className="flex min-h-dvh flex-col">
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
          <span className="grid size-14 shrink-0 place-items-center rounded-tarjeta bg-white/15">
            <Store className="size-7" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-3xl font-semibold">{empresa.nombre}</h1>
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
