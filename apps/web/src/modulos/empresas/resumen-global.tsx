"use client";

import Link from "next/link";
import { Building2, CirclePause, CircleCheck, Plus, TriangleAlert, type LucideIcon } from "lucide-react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Tarjeta } from "@/components/ui/tarjeta";
import { useEmpresas } from "./api";

type Indicador = { nombre: string; valor: number; icono: LucideIcon };

export function ResumenGlobal() {
  const { data: empresas, error } = useEmpresas();

  if (error) return <Aviso tono="error" titulo={error.message} />;

  const contar = (estado: string) => empresas?.filter((empresa) => empresa.estado === estado).length ?? 0;

  const indicadores: Indicador[] = [
    { nombre: "Empresas", valor: empresas?.length ?? 0, icono: Building2 },
    { nombre: "Activas", valor: contar("activa"), icono: CircleCheck },
    { nombre: "Suspendidas", valor: contar("suspendida"), icono: CirclePause },
    { nombre: "Con error", valor: contar("con_error"), icono: TriangleAlert },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-texto-suave">Así va tu plataforma hoy.</p>
        <Boton comoHijo>
          <Link href="/empresas/nueva">
            <Plus />
            Nueva empresa
          </Link>
        </Boton>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {indicadores.map(({ nombre, valor, icono: Icono }) => (
          <Tarjeta key={nombre} className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-sans text-sm font-medium tracking-normal text-texto-suave">{nombre}</h2>
              <span className="grid size-9 place-items-center rounded-control bg-marca-suave text-marca">
                <Icono className="size-4.5" aria-hidden="true" />
              </span>
            </div>
            {empresas ? <p className="mt-2 font-titulo text-2xl font-semibold text-texto">{valor}</p> : <Esqueleto className="mt-3 h-7 w-12" />}
          </Tarjeta>
        ))}
      </div>
    </div>
  );
}
