"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarCheck, CalendarPlus, MapPin, MessageCircle, Wallet, X } from "lucide-react";
import { ESTADOS_RESERVA, formatearSoles, type ComplejoPublico, type EstadoReserva, type Reserva } from "@pichangaflow/shared";
import { BORDE, DEGRADADO, type Color } from "@/components/graficos/paleta";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { rangoEnLima } from "@/modulos/complejo/calendario/fechas";
import { colorDeCancha } from "@/modulos/inicio/comun";
import { enlaceComoLlegar, useComplejoPublico } from "@/modulos/complejo/pagina-complejo";
import { useCancelarReserva, useMisReservas } from "./api";
import { enlaceCalendario, enlaceWhatsApp } from "./enlaces";
import { Reprogramar } from "./reprogramar";

const TONO: Record<EstadoReserva, "exito" | "aviso" | "info" | "neutro" | "error"> = {
  pagada: "exito",
  separada: "aviso",
  por_verificar: "info",
  vencida: "neutro",
  cancelada: "error",
  no_se_presento: "neutro",
};

const formatoMes = new Intl.DateTimeFormat("es-PE", { month: "short", timeZone: "America/Lima" });
const formatoNumeroDia = new Intl.DateTimeFormat("es-PE", { day: "numeric", timeZone: "America/Lima" });

const formatoPlazo = new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

/** Cancelar explica antes si hay devolución o no (RF-PAG-07). */
function Cancelar({ reserva }: { reserva: Reserva }) {
  const [abierto, setAbierto] = useState(false);
  const cancelar = useCancelarReserva();
  const devolucion = reserva.acciones?.devolucion ?? null;

  return (
    <Dialogo
      titulo="Cancelar reserva"
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), cancelar.reset())}
      disparador={
        <Boton variante="fantasma" tamano="sm">
          <X />
          Cancelar
        </Boton>
      }
    >
      <div className="space-y-4">
        {devolucion !== null ? (
          <Aviso tono="info" titulo={`Te devolveremos ${formatearSoles(devolucion)}`}>
            El complejo registra la devolución y te contacta para hacerla.
          </Aviso>
        ) : (
          <Aviso tono="aviso" titulo={reserva.estado === "pagada" ? "Ya no corresponde devolución" : "El turno quedará libre para otros"}>
            {reserva.estado === "pagada" && reserva.acciones ? `La devolución aplicaba hasta el ${formatoPlazo.format(new Date(reserva.acciones.plazoHasta))}.` : "Aún no has pagado esta reserva."}
          </Aviso>
        )}
        {cancelar.error && <Aviso tono="error" titulo={cancelar.error.message} />}
        <Boton variante="peligro" className="w-full" cargando={cancelar.isPending} onClick={() => cancelar.mutate(reserva.id, { onSuccess: () => setAbierto(false) })}>
          Sí, cancelar mi reserva
        </Boton>
      </div>
    </Dialogo>
  );
}

function TarjetaReserva({ reserva, complejo, proxima, color }: { reserva: Reserva; complejo?: ComplejoPublico; proxima: boolean; color: Color }) {
  const whatsapp = complejo ? enlaceWhatsApp(reserva, complejo) : null;
  const comoLlegar = complejo ? enlaceComoLlegar(complejo) : null;

  return (
    <li className={cn("space-y-3 rounded-tarjeta border border-l-4 border-borde bg-superficie p-4 transition-shadow hover:shadow-tarjeta", BORDE[color], !proxima && "opacity-90")}>
      <div className="flex flex-wrap items-start gap-3">
        <span className={cn("grid w-14 shrink-0 place-items-center rounded-xl py-1.5 text-white shadow-tarjeta", proxima ? DEGRADADO[color] : "bg-texto-suave")} aria-hidden="true">
          <span className="text-[0.6875rem] font-semibold uppercase">{formatoMes.format(new Date(reserva.inicio)).replace(".", "")}</span>
          <span className="font-titulo text-xl leading-none font-bold">{formatoNumeroDia.format(new Date(reserva.inicio))}</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-texto capitalize">{rangoEnLima(reserva.inicio, reserva.fin)}</p>
          <p className="text-sm text-texto-suave">
            {reserva.canchaNombre} · <span className="tabular-nums">{formatearSoles(reserva.monto)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {reserva.reprogramada && <Etiqueta tono="neutro">Reprogramada</Etiqueta>}
          <Etiqueta tono={TONO[reserva.estado]}>{ESTADOS_RESERVA[reserva.estado]}</Etiqueta>
        </div>
      </div>

      {reserva.diferenciaPorCobrar > 0 && proxima && <Aviso tono="aviso" titulo={`Paga ${formatearSoles(reserva.diferenciaPorCobrar)} en caja al llegar`} />}
      {reserva.estado === "cancelada" && reserva.motivo && <p className="text-sm text-texto-suave">Motivo: {reserva.motivo}</p>}

      {proxima && (
        <div className="flex flex-wrap gap-2">
          {reserva.estado === "separada" && (
            <Boton comoHijo tamano="sm">
              <Link href={`/cuenta/reservas/${reserva.id}`}>
                <Wallet />
                Pagar ahora
              </Link>
            </Boton>
          )}
          {reserva.estado === "por_verificar" && (
            <Boton comoHijo variante="secundario" tamano="sm">
              <Link href={`/cuenta/reservas/${reserva.id}`}>Ver pago</Link>
            </Boton>
          )}
          {reserva.acciones?.reprogramar && complejo && <Reprogramar reserva={reserva} canchas={complejo.canchas} />}
          {complejo && (
            <Boton comoHijo variante="secundario" tamano="sm">
              <a href={enlaceCalendario(reserva, complejo)} target="_blank" rel="noreferrer">
                <CalendarPlus />
                Google Calendar
              </a>
            </Boton>
          )}
          {whatsapp && (
            <Boton comoHijo variante="secundario" tamano="sm">
              <a href={whatsapp} target="_blank" rel="noreferrer">
                <MessageCircle />
                WhatsApp
              </a>
            </Boton>
          )}
          {comoLlegar && (
            <Boton comoHijo variante="secundario" tamano="sm">
              <a href={comoLlegar} target="_blank" rel="noreferrer">
                <MapPin />
                Cómo llegar
              </a>
            </Boton>
          )}
          {reserva.acciones?.cancelar && <Cancelar reserva={reserva} />}
        </div>
      )}
    </li>
  );
}

/** Mis reservas del complejo (RF-RES-05): primero las próximas, luego el historial. */
export function PantallaMisReservas() {
  const { data: reservas, error } = useMisReservas();
  const { data: complejo } = useComplejoPublico();
  // La hora al abrir la pantalla basta: la lista se recarga con cada cambio.
  const [ahora] = useState(() => Date.now());
  const proximas = reservas?.filter((reserva) => new Date(reserva.fin).getTime() > ahora && reserva.estado !== "vencida" && reserva.estado !== "cancelada") ?? [];
  const historial = reservas?.filter((reserva) => !proximas.includes(reserva)) ?? [];
  const colorCancha = colorDeCancha(reservas ?? []);

  return (
    <div className="space-y-5">
      <Tarjeta>
        <EncabezadoTarjeta
          titulo="Próximas"
          descripcion="Tus reservas por jugar. Se actualizan solas cuando el complejo confirma tu pago."
          acciones={
            <Boton comoHijo tamano="sm">
              <Link href="/">Reservar otra</Link>
            </Boton>
          }
        />
        <CuerpoTarjeta>
          {error && <Aviso tono="error" titulo={error.message} />}
          {!reservas && !error && <Esqueleto className="h-32" />}
          {reservas && proximas.length === 0 && (
            <EstadoVacio
              icono={CalendarCheck}
              titulo="No tienes reservas próximas"
              descripcion="Elige un turno libre en la página del complejo."
              accion={
                <Boton comoHijo>
                  <Link href="/">Ver disponibilidad</Link>
                </Boton>
              }
            />
          )}
          {proximas.length > 0 && (
            <ul className="space-y-3">
              {proximas.map((reserva) => (
                <TarjetaReserva key={reserva.id} reserva={reserva} complejo={complejo} proxima color={colorCancha(reserva.canchaId)} />
              ))}
            </ul>
          )}
        </CuerpoTarjeta>
      </Tarjeta>

      {historial.length > 0 && (
        <Tarjeta>
          <EncabezadoTarjeta titulo="Historial" descripcion="Reservas jugadas, canceladas o vencidas." />
          <CuerpoTarjeta>
            <ul className="space-y-3">
              {historial.map((reserva) => (
                <TarjetaReserva key={reserva.id} reserva={reserva} complejo={complejo} proxima={false} color={colorCancha(reserva.canchaId)} />
              ))}
            </ul>
          </CuerpoTarjeta>
        </Tarjeta>
      )}
    </div>
  );
}
