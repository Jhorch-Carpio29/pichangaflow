"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Bot, Building2, CalendarCheck, Plus, ShoppingCart, TriangleAlert } from "lucide-react";
import { formatearSoles, type PanelGlobal } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { usePanelGlobal } from "./api";

const formatoDia = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const formatoFechaHora = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });
const numero = (valor: number) => valor.toLocaleString("es-PE");

const ESTADO: Record<string, { texto: string; tono: "exito" | "aviso" | "error" | "neutro" }> = {
  activa: { texto: "Activa", tono: "exito" },
  suspendida: { texto: "Suspendida", tono: "aviso" },
  con_error: { texto: "Con error", tono: "error" },
  preparando: { texto: "Preparando", tono: "neutro" },
};

function Indicador({ titulo, valor, detalle, icono }: { titulo: string; valor: ReactNode; detalle: string; icono: ReactNode }) {
  return (
    <div className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-tarjeta">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-texto-suave">{titulo}</p>
        <span className="grid size-8 place-items-center rounded-full bg-marca-suave text-marca [&_svg]:size-4" aria-hidden="true">
          {icono}
        </span>
      </div>
      <p className="mt-1 text-3xl font-bold tabular-nums text-texto">{valor}</p>
      <p className="mt-0.5 text-sm text-texto-suave">{detalle}</p>
    </div>
  );
}

function PorEmpresa({ panel }: { panel: PanelGlobal }) {
  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Actividad por empresa" descripcion="Reservas creadas, ventas de tienda y mensajes del chatbot." />
      <CuerpoTarjeta>
        {panel.porEmpresa.length === 0 ? (
          <p className="text-sm text-texto-suave">Aún no hay empresas.</p>
        ) : (
          <Tabla etiqueta="Actividad por empresa">
            <thead>
              <FilaTitulos>
                <Titulo>Empresa</Titulo>
                <Titulo className="text-right">Reservas hoy</Titulo>
                <Titulo className="text-right">Ventas hoy</Titulo>
                <Titulo className="text-right">Chatbot hoy</Titulo>
                <Titulo className="text-right">Reservas del mes</Titulo>
                <Titulo className="text-right">Ventas del mes</Titulo>
                <Titulo className="text-right">Chatbot del mes</Titulo>
              </FilaTitulos>
            </thead>
            <tbody>
              {panel.porEmpresa.map((empresa) => (
                <Fila key={empresa.id}>
                  <Celda>
                    <span className="font-medium text-texto">{empresa.nombre}</span>
                    <Etiqueta tono={ESTADO[empresa.estado]?.tono ?? "neutro"} className="ml-2">
                      {ESTADO[empresa.estado]?.texto ?? empresa.estado}
                    </Etiqueta>
                  </Celda>
                  <Celda className="text-right tabular-nums">{numero(empresa.hoy.reservas)}</Celda>
                  <Celda className="text-right tabular-nums">{formatearSoles(empresa.hoy.ventas)}</Celda>
                  <Celda className="text-right tabular-nums">{numero(empresa.hoy.mensajes)}</Celda>
                  <Celda className="text-right tabular-nums">{numero(empresa.mes.reservas)}</Celda>
                  <Celda className="text-right tabular-nums">{formatearSoles(empresa.mes.ventas)}</Celda>
                  <Celda className="text-right tabular-nums">{numero(empresa.mes.mensajes)}</Celda>
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** El panel global (RF-AG-06): cómo va la plataforma hoy y en el mes. */
export function PanelGlobal() {
  const { data: panel, error } = usePanelGlobal();

  if (error) return <Aviso tono="error" titulo={error.message} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-texto-suave first-letter:uppercase">{panel ? `${formatoDia.format(new Date(`${panel.hoy}T00:00:00Z`))} · así va tu plataforma.` : "Así va tu plataforma hoy."}</p>
        <Boton comoHijo>
          <Link href="/empresas/nueva">
            <Plus />
            Nueva empresa
          </Link>
        </Boton>
      </div>

      {panel ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Indicador
            titulo="Empresas activas"
            valor={panel.empresas.activas}
            detalle={`${panel.empresas.suspendidas} suspendidas · ${panel.empresas.conError} con error`}
            icono={<Building2 />}
          />
          <Indicador titulo="Reservas hoy" valor={numero(panel.totalHoy.reservas)} detalle={`${numero(panel.totalMes.reservas)} en el mes`} icono={<CalendarCheck />} />
          <Indicador titulo="Ventas de tienda hoy" valor={formatearSoles(panel.totalHoy.ventas)} detalle={`${formatearSoles(panel.totalMes.ventas)} en el mes`} icono={<ShoppingCart />} />
          <Indicador titulo="Mensajes del chatbot hoy" valor={numero(panel.totalHoy.mensajes)} detalle={`${numero(panel.totalMes.mensajes)} en el mes`} icono={<Bot />} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
          {[0, 1, 2, 3].map((indice) => (
            <Esqueleto key={indice} className="h-28" />
          ))}
        </div>
      )}

      {panel && panel.errores.length > 0 && (
        <Aviso tono="error" titulo={`Errores recientes: ${panel.errores.length} ${panel.errores.length === 1 ? "alta falló" : "altas fallaron"} en los últimos 7 días`}>
          <ul className="mt-1 space-y-0.5">
            {panel.errores.map(({ id, empresa, creadoEn }) => (
              <li key={id} className="flex items-center gap-1.5">
                <TriangleAlert className="size-3.5" aria-hidden="true" />
                {empresa ?? "Empresa sin nombre"} · {formatoFechaHora.format(new Date(creadoEn))} ·{" "}
                <Link href="/empresas" className="font-medium underline">
                  Revisar
                </Link>
              </li>
            ))}
          </ul>
        </Aviso>
      )}

      {panel ? <PorEmpresa panel={panel} /> : <Esqueleto className="h-64" />}
    </div>
  );
}
