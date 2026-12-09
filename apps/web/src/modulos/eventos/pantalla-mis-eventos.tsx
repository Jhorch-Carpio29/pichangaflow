"use client";

import Link from "next/link";
import { PartyPopper, Ticket } from "lucide-react";
import { ESTADOS_EVENTO, formatearSoles, TIPOS_EVENTO, type Evento } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useMisEventos } from "./api";
import { fechasDelEvento, TONO_EVENTO } from "./lista-eventos";

const formatoPlazo = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

function MiEvento({ evento }: { evento: Evento }) {
  return (
    <li className="space-y-3 rounded-tarjeta border border-borde bg-superficie p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-texto capitalize">{fechasDelEvento(evento)}</p>
          <p className="text-sm text-texto-suave">
            {TIPOS_EVENTO[evento.tipo]} · {evento.complejoCompleto ? "Todo el complejo" : evento.canchas.map(({ nombre }) => nombre).join(", ")}
          </p>
        </div>
        <Etiqueta tono={TONO_EVENTO[evento.estado]}>{ESTADOS_EVENTO[evento.estado]}</Etiqueta>
      </div>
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
