"use client";

import Link from "next/link";
import { PartyPopper, Ticket } from "lucide-react";
import { ESTADOS_EVENTO, formatearSoles, TIPOS_EVENTO, type Evento } from "@pichangaflow/shared";
import { BORDE, DEGRADADO, FONDO } from "@/components/graficos/paleta";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { useMisEventos } from "./api";
import { ESTILO_EVENTO, fechasDelEvento, TONO_EVENTO } from "./lista-eventos";

const formatoPlazo = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

function MiEvento({ evento }: { evento: Evento }) {
  const { color, icono: Icono } = ESTILO_EVENTO[evento.tipo];
  const avance = evento.total > 0 ? Math.min(100, Math.round((evento.pagado / evento.total) * 100)) : 0;
  return (
    <li className={cn("space-y-3 rounded-tarjeta border border-l-4 border-borde bg-superficie p-4", BORDE[color])}>
      <div className="flex flex-wrap items-start gap-3">
        <span className={cn("grid size-12 shrink-0 place-items-center rounded-xl text-white shadow-tarjeta", DEGRADADO[color])} aria-hidden="true">
          <Icono className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-texto capitalize">{fechasDelEvento(evento)}</p>
          <p className="text-sm text-texto-suave">
            {TIPOS_EVENTO[evento.tipo]} · {evento.complejoCompleto ? "Todo el complejo" : evento.canchas.map(({ nombre }) => nombre).join(", ")}
          </p>
        </div>
        <Etiqueta tono={TONO_EVENTO[evento.estado]}>{ESTADOS_EVENTO[evento.estado]}</Etiqueta>
      </div>
      {evento.total > 0 && (
        <div className="h-2 overflow-hidden rounded-full bg-fondo" role="progressbar" aria-label="Pagado del total" aria-valuemin={0} aria-valuemax={100} aria-valuenow={avance}>
          <div className={cn("h-full rounded-full", FONDO[color])} style={{ width: `${avance}%` }} />
        </div>
      )}
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-texto-suave">Total</dt>
          <dd className="font-semibold tabular-nums">{evento.total === 0 ? "Por definir" : formatearSoles(evento.total)}</dd>
        </div>
        <div>
          <dt className="text-texto-suave">Pagado</dt>
          <dd className="font-semibold tabular-nums">{formatearSoles(evento.pagado)}</dd>
        </div>
        <div>
          <dt className="text-texto-suave">Saldo</dt>
          <dd className="font-semibold tabular-nums">{evento.saldo === 0 && evento.pagado > 0 ? "Pagado" : formatearSoles(evento.saldo)}</dd>
        </div>
      </dl>
      {evento.estado === "aprobado" && evento.adelanto !== null && evento.venceEn && (
        <Aviso tono="aviso" titulo={`Paga el adelanto de ${formatearSoles(Math.max(0, evento.adelanto - evento.pagado))}`}>
          Hasta el {formatoPlazo.format(new Date(evento.venceEn))}, en caja del complejo. Si no, los días se liberan.
        </Aviso>
      )}
      {evento.estado === "solicitado" && (
        <p className="text-sm text-texto-suave">{evento.total === 0 ? "El complejo revisará tu pedido y te dirá el total al aprobarlo." : "El complejo revisará tu pedido; te avisamos por correo al aprobarlo."}</p>
      )}
      {evento.tipo === "concierto" && (evento.estado === "confirmado" || evento.estado === "finalizado") && (
        <Aviso tono="info" titulo="Tus entradas con QR">
          El complejo las genera; aquí las imprimes o guardas en PDF para venderlas o repartirlas. Cada QR entra una sola vez por la puerta.
          <span className="mt-2 block">
            <Boton comoHijo tamano="sm" variante="secundario">
              <Link href={`/cuenta/eventos/${evento.id}/entradas`}>
                <Ticket />
                Ver mis entradas
              </Link>
            </Boton>
          </span>
        </Aviso>
      )}
      {evento.motivo && (evento.estado === "rechazado" || evento.estado === "cancelado") && <p className="text-sm text-texto-suave">Motivo: {evento.motivo}</p>}
    </li>
  );
}

/** "Mis eventos" del cliente (RF-EVE-11): estado, fechas, lo pagado y el saldo, al día en vivo. */
export function PantallaMisEventos() {
  const { data: eventos, error } = useMisEventos();

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Tus eventos"
        descripcion="Se actualizan solos cuando el complejo aprueba o registra un pago."
        acciones={
          <Boton comoHijo tamano="sm">
            <Link href="/cuenta/eventos/solicitar">Solicitar evento</Link>
          </Boton>
        }
      />
      <CuerpoTarjeta>
        {error && <Aviso tono="error" titulo={error.message} />}
        {!eventos && !error && <Esqueleto className="h-32" />}
        {eventos && eventos.length === 0 && <EstadoVacio icono={PartyPopper} titulo="Aún no tienes eventos" descripcion="Alquila canchas o todo el complejo por días para tu campeonato o celebración." />}
        {eventos && eventos.length > 0 && (
          <ul className="space-y-3">
            {eventos.map((evento) => (
              <MiEvento key={evento.id} evento={evento} />
            ))}
          </ul>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
