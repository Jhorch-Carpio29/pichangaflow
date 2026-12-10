"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { Building2, Plus, Search } from "lucide-react";
import { formatearFecha, type EmpresaResumen } from "@pichangaflow/shared";
import { PASTILLA } from "@/components/graficos/paleta";
import { Avatar, colorDeNombre } from "@/components/ui/avatar";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { Tarjeta } from "@/components/ui/tarjeta";
import { useEmpresas } from "./api";
import { AccionesEmpresa } from "./acciones-empresa";
import { EstadoEmpresaEtiqueta } from "./estado-empresa";

function TablaEmpresas({ empresas }: { empresas: readonly EmpresaResumen[] }) {
  return (
    <Tabla etiqueta="Empresas registradas">
      <thead>
        <FilaTitulos>
          <Titulo>Empresa</Titulo>
          <Titulo>Subdominio</Titulo>
          <Titulo>Plan</Titulo>
          <Titulo>Estado</Titulo>
          <Titulo>Alta</Titulo>
          <Titulo className="text-right">Acciones</Titulo>
        </FilaTitulos>
      </thead>
      <tbody>
        {empresas.map((empresa) => (
          <Fila key={empresa.id}>
            <Celda>
              <div className="flex items-center gap-3">
                <Avatar nombre={empresa.nombre} className="size-10 rounded-xl" />
                <div className="min-w-0">
                  <p className="font-medium">{empresa.nombre}</p>
                  <p className="text-xs text-texto-suave">RUC {empresa.ruc}</p>
                </div>
              </div>
            </Celda>
            <Celda className="text-texto-suave">{empresa.subdominio}</Celda>
            <Celda>
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${PASTILLA[colorDeNombre(empresa.plan)]}`}>{empresa.plan}</span>
            </Celda>
            <Celda>
              <EstadoEmpresaEtiqueta estado={empresa.estado} />
            </Celda>
            <Celda>{formatearFecha(new Date(empresa.creadoEn))}</Celda>
            <Celda className="text-right">
              <AccionesEmpresa empresa={empresa} />
            </Celda>
          </Fila>
        ))}
      </tbody>
    </Tabla>
  );
}

export function ListaEmpresas() {
  const [buscar, setBuscar] = useState("");
  const buscarDiferido = useDeferredValue(buscar.trim());
  const { data: empresas, error } = useEmpresas(buscarDiferido);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="absolute top-3 left-3 size-4 text-texto-suave" aria-hidden="true" />
          <input
            type="search"
            value={buscar}
            onChange={(evento) => setBuscar(evento.target.value)}
            placeholder="Buscar por nombre, RUC o subdominio"
            aria-label="Buscar empresas"
            className="h-10 w-full rounded-control border border-borde-fuerte bg-superficie pr-3 pl-9 text-sm text-texto placeholder:text-texto-suave"
          />
        </div>
        <Boton comoHijo>
          <Link href="/empresas/nueva">
            <Plus />
            Nueva empresa
          </Link>
        </Boton>
      </div>

      {error && <Aviso tono="error" titulo={error.message} />}

      <Tarjeta className="min-w-0">
        {!empresas && !error && (
          <div className="space-y-3 p-5">
            <Esqueleto className="h-5 w-full" />
            <Esqueleto className="h-5 w-full" />
            <Esqueleto className="h-5 w-2/3" />
          </div>
        )}
        {empresas?.length === 0 && (
          <EstadoVacio
            icono={Building2}
            titulo={buscarDiferido ? "Sin resultados" : "Aún no hay empresas"}
            descripcion={buscarDiferido ? "Prueba con otro nombre, RUC o subdominio." : "Crea la primera empresa para empezar."}
          />
        )}
        {empresas && empresas.length > 0 && <TablaEmpresas empresas={empresas} />}
      </Tarjeta>
    </div>
  );
}
