"use client";

import Link from "next/link";
import { Bot, Building2, CalendarCheck, CreditCard, Plus, ShoppingCart, TriangleAlert } from "lucide-react";
import { formatearSoles, type PanelGlobal } from "@pichangaflow/shared";
import { Anillo } from "@/components/graficos/anillo";
import { Barras } from "@/components/graficos/barras";
import { Dona } from "@/components/graficos/dona";
import { Bienvenida } from "@/components/panel/bienvenida";
import { Aviso } from "@/components/ui/aviso";
import { Indicador } from "@/components/ui/indicador";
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

/** El panel ya con datos; la vista previa lo usa con datos de ejemplo. */
export function VistaGlobal({ panel }: { panel: PanelGlobal }) {
  const { activas, suspendidas, conError, preparando } = panel.empresas;
  const total = activas + suspendidas + conError + preparando;
  const masActivas = [...panel.porEmpresa].sort((a, b) => b.mes.reservas - a.mes.reservas).slice(0, 10);

  return (
    <div className="space-y-5">
      <Bienvenida
        etiqueta="Resumen de la plataforma"
        antetitulo={formatoDia.format(new Date(`${panel.hoy}T00:00:00Z`))}
        titulo="Así va tu plataforma"
        descripcion="Empresas, reservas, ventas y uso del chatbot de todos los complejos."
        accesos={[
          { href: "/empresas/nueva", nombre: "Nueva empresa", icono: Plus },
          { href: "/empresas", nombre: "Empresas", icono: Building2 },
          { href: "/planes", nombre: "Planes", icono: CreditCard },
        ]}
        datos={[
          { nombre: "Empresas", valor: total },
          { nombre: "Reservas del mes", valor: numero(panel.totalMes.reservas) },
          { nombre: "Chatbot del mes", valor: numero(panel.totalMes.mensajes) },
        ]}
      />

      <section aria-label="Indicadores de la plataforma" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador
          titulo="Empresas activas"
          valor={activas}
          detalle={`${suspendidas} suspendidas · ${conError} con error`}
          icono={<Building2 />}
          color="violeta"
          variante="destacado"
          grafico={<Anillo porcentaje={total ? (activas / total) * 100 : 0} color="blanco" etiqueta="Empresas activas del total" tamano={52} grosor={10} />}
        />
        <Indicador titulo="Reservas hoy" valor={numero(panel.totalHoy.reservas)} detalle={`${numero(panel.totalMes.reservas)} en el mes`} icono={<CalendarCheck />} color="azul" variante="destacado" />
        <Indicador titulo="Ventas de tienda hoy" valor={formatearSoles(panel.totalHoy.ventas)} detalle={`${formatearSoles(panel.totalMes.ventas)} en el mes`} icono={<ShoppingCart />} color="verde" variante="destacado" />
        <Indicador titulo="Mensajes del chatbot hoy" valor={numero(panel.totalHoy.mensajes)} detalle={`${numero(panel.totalMes.mensajes)} en el mes`} icono={<Bot />} color="cian" variante="destacado" />
      </section>

      {panel.errores.length > 0 && (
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

      <div className="grid gap-5 lg:grid-cols-3">
        <Tarjeta className="lg:col-span-2">
          <EncabezadoTarjeta titulo="Reservas del mes por empresa" descripcion="Las 10 empresas con más reservas." />
          <CuerpoTarjeta>
            {masActivas.length === 0 ? (
              <p className="py-10 text-center text-sm text-texto-suave">Aún no hay empresas.</p>
            ) : (
              <Barras titulo="Reservas del mes por empresa" barras={masActivas.map((empresa) => ({ etiqueta: empresa.subdominio, valor: empresa.mes.reservas, detalle: empresa.nombre }))} formatear={(valor) => numero(Math.round(valor))} color="varios" enteros />
            )}
          </CuerpoTarjeta>
        </Tarjeta>
        <Tarjeta>
          <EncabezadoTarjeta titulo="Empresas por estado" />
          <CuerpoTarjeta>
            <Dona
              titulo="Empresas por estado"
              porciones={[
                { nombre: "Activas", valor: activas, color: "verde" },
                { nombre: "Suspendidas", valor: suspendidas, color: "ambar" },
                { nombre: "Con error", valor: conError, color: "coral" },
                { nombre: "Preparando", valor: preparando, color: "azul" },
              ]}
              formatear={(valor) => `${valor}`}
              detalleCentro="Empresas"
              className="sm:flex-col"
            />
          </CuerpoTarjeta>
        </Tarjeta>
      </div>

      <PorEmpresa panel={panel} />
    </div>
  );
}

/** El panel global (RF-AG-06): cómo va la plataforma hoy y en el mes. */
export function PanelGlobal() {
  const { data: panel, error } = usePanelGlobal();

  if (error) return <Aviso tono="error" titulo={error.message} />;
  if (!panel)
    return (
      <div className="space-y-5" aria-busy="true">
        <Esqueleto className="h-44" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((indice) => (
            <Esqueleto key={indice} className="h-32" />
          ))}
        </div>
        <Esqueleto className="h-64" />
      </div>
    );

  return <VistaGlobal panel={panel} />;
}
