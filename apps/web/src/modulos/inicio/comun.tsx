"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ESTADOS_RESERVA, formatearSoles, type Reserva } from "@pichangaflow/shared";
import { Barras } from "@/components/graficos/barras";
import { colorNumero, FONDO, PASTILLA, type Color } from "@/components/graficos/paleta";
import { Etiqueta } from "@/components/ui/etiqueta";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";

export const formatoDia = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export const formatoHora = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });
const horaEnLima = (iso: string) => Number(new Intl.DateTimeFormat("es-PE", { hour: "numeric", hour12: false, timeZone: "America/Lima" }).format(new Date(iso)));
export const dia = (fecha: string) => new Date(`${fecha}T00:00:00Z`);

/** Las reservas que cuentan en el día: las que siguen en pie. */
export const ACTIVAS = new Set(["separada", "por_verificar", "pagada"]);

const TONO_ESTADO: Record<string, "exito" | "aviso" | "info" | "error" | "neutro"> = { pagada: "exito", por_verificar: "info", separada: "aviso", no_se_presento: "error" };

/** Un color fijo para cada cancha según su orden, el mismo en la lista y en el gráfico. */
export function colorDeCancha(reservas: readonly Reserva[]) {
  const ids = [...new Set(reservas.map((reserva) => reserva.canchaId))];
  return (canchaId: string) => colorNumero(Math.max(0, ids.indexOf(canchaId)));
}

/** Línea de tiempo de las próximas reservas con la hora, la cancha y el estado. */
export function ProximasReservas({ reservas, ahora, titulo = "Próximas reservas", enlace, vacio = "No hay más reservas por hoy." }: { reservas: readonly Reserva[]; ahora: Date; titulo?: string; enlace: { href: string; texto: string }; vacio?: string }) {
  const color = colorDeCancha(reservas);
  const proximas = reservas.filter((reserva) => ACTIVAS.has(reserva.estado) && new Date(reserva.fin) > ahora).sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(0, 6);

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo={titulo}
        descripcion="Lo que viene en las canchas."
        acciones={
          <Link className="text-sm font-semibold text-marca hover:underline" href={enlace.href}>
            {enlace.texto}
          </Link>
        }
      />
      <CuerpoTarjeta className="py-4">
        {proximas.length === 0 ? (
          <p className="py-3 text-sm text-texto-suave">{vacio}</p>
        ) : (
          <ol className="relative space-y-1 before:absolute before:top-3 before:bottom-3 before:left-[2.6rem] before:w-px before:bg-borde">
            {proximas.map((reserva) => {
              const enCurso = new Date(reserva.inicio) <= ahora;
              return (
                <li key={reserva.id} className="relative flex items-center gap-3 rounded-control py-2 pr-2">
                  <span className="w-12 shrink-0 text-right text-xs font-semibold text-texto-suave tabular-nums">{formatoHora.format(new Date(reserva.inicio))}</span>
                  <span className={cn("relative z-10 size-3 shrink-0 rounded-full ring-4 ring-superficie", FONDO[color(reserva.canchaId)], enCurso && "animate-pulse")} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {reserva.canchaNombre}
                      {enCurso && <span className="ml-2 text-xs font-semibold text-exito">· jugando ahora</span>}
                    </p>
                    <p className="truncate text-xs text-texto-suave">
                      {reserva.cliente?.nombre ?? "Cliente"} · hasta {formatoHora.format(new Date(reserva.fin))} · {formatearSoles(reserva.monto)}
                    </p>
                  </div>
                  <Etiqueta tono={TONO_ESTADO[reserva.estado] ?? "neutro"}>{ESTADOS_RESERVA[reserva.estado]}</Etiqueta>
                </li>
              );
            })}
          </ol>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** Barras de colores: cuántas canchas están reservadas en cada hora del día. */
export function ReservasPorHora({ reservas }: { reservas: readonly Reserva[] }) {
  const activas = reservas.filter((reserva) => ACTIVAS.has(reserva.estado));
  const conteo = new Map<number, number>();
  for (const reserva of activas) {
    const desde = horaEnLima(reserva.inicio);
    const horasJugadas = Math.max(1, Math.round((new Date(reserva.fin).getTime() - new Date(reserva.inicio).getTime()) / 3_600_000));
    for (let hora = desde; hora < desde + horasJugadas; hora++) conteo.set(hora % 24, (conteo.get(hora % 24) ?? 0) + 1);
  }
  const horas = conteo.size === 0 ? [] : Array.from({ length: Math.max(...conteo.keys()) - Math.min(...conteo.keys()) + 1 }, (_, i) => Math.min(...conteo.keys()) + i);

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Canchas ocupadas por hora" descripcion="Para ver de un vistazo las horas punta de hoy." />
      <CuerpoTarjeta>
        {horas.length === 0 ? (
          <p className="py-10 text-center text-sm text-texto-suave">Aún no hay reservas hoy.</p>
        ) : (
          <Barras titulo="Canchas ocupadas por hora de hoy" barras={horas.map((hora) => ({ etiqueta: `${hora}:00`, valor: conteo.get(hora) ?? 0 }))} formatear={(valor) => `${Math.round(valor)}`} color="varios" enteros />
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** Lista simple con ícono de color, título y detalle. */
export function FilaIcono({ icono, color, titulo, detalle, fin }: { icono: ReactNode; color: Color; titulo: ReactNode; detalle?: ReactNode; fin?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2.5 text-sm">
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-4", PASTILLA[color])} aria-hidden="true">
        {icono}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{titulo}</p>
        {detalle && <p className="truncate text-xs text-texto-suave">{detalle}</p>}
      </div>
      {fin}
    </li>
  );
}
