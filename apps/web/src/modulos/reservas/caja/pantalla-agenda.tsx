"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { ESTADOS_RESERVA, formatearSoles, type EstadoReserva } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { hoyEnLima, rangoEnLima } from "@/modulos/complejo/calendario/fechas";
import { useComplejoPublico } from "@/modulos/complejo/pagina-complejo";
import { useDisponibilidad } from "../disponibilidad/api";
import { MapaEnVivo, SelectorFecha } from "../disponibilidad/seccion-disponibilidad";
import { useAgenda } from "./api";

const TONO: Record<EstadoReserva, "exito" | "aviso" | "info" | "neutro" | "error"> = {
  pagada: "exito",
  separada: "aviso",
  por_verificar: "info",
  vencida: "neutro",
  cancelada: "error",
};

/** El mapa del complejo a cualquier hora del día elegido, en vivo. */
function MapaDelDia({ fecha }: { fecha: string }) {
  const { data: complejo } = useComplejoPublico();
  const { data: dia } = useDisponibilidad(fecha);

  if (!complejo || !dia) return <Esqueleto className="h-56" />;
  if (dia.cerrado) return <Aviso tono="info" titulo={dia.motivo ?? "Cerrado este día"} />;
  return <MapaEnVivo canchas={complejo.canchas} dia={dia} />;
}

/** Agenda del día para el personal: mapa en vivo y la lista de reservas con su cliente. */
export function PantallaAgenda() {
  const [fecha, setFecha] = useState(hoyEnLima);
  const { data: agenda, error } = useAgenda(fecha);

  return (
    <div className="space-y-5">
      <Tarjeta>
        <EncabezadoTarjeta titulo="Mapa en vivo" descripcion="Elige el día y la hora para ver cómo están las canchas." />
        <CuerpoTarjeta className="space-y-4">
          <SelectorFecha fecha={fecha} alCambiar={setFecha} />
          <MapaDelDia fecha={fecha} />
        </CuerpoTarjeta>
      </Tarjeta>

      <Tarjeta>
        <EncabezadoTarjeta
          titulo="Reservas del día"
          descripcion="Separadas, por verificar y pagadas, en orden de hora."
          acciones={agenda && agenda.reservas.length > 0 && <Etiqueta tono="info">{agenda.reservas.length} reservas</Etiqueta>}
        />
        <CuerpoTarjeta>
          {error && <Aviso tono="error" titulo={error.message} />}
          {!agenda && !error && <Esqueleto className="h-40" />}
          {agenda?.reservas.length === 0 && <EstadoVacio icono={CalendarDays} titulo="Sin reservas este día" descripcion="Las reservas nuevas aparecerán aquí al instante." />}
          {agenda && agenda.reservas.length > 0 && (
            <ul className="divide-y divide-borde">
              {agenda.reservas.map((reserva) => (
                <li key={reserva.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-texto capitalize">
                      {rangoEnLima(reserva.inicio, reserva.fin).split(" · ")[1]} · {reserva.canchaNombre}
                    </p>
                    <p className="truncate text-sm text-texto-suave">
                      {reserva.cliente?.nombre}
                      {reserva.cliente?.celular && ` · ${reserva.cliente.celular}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold tabular-nums">{formatearSoles(reserva.monto)}</span>
                    <Etiqueta tono={TONO[reserva.estado]}>{ESTADOS_RESERVA[reserva.estado]}</Etiqueta>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CuerpoTarjeta>
      </Tarjeta>
    </div>
  );
}
