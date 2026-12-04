"use client";

import { useState } from "react";
import { CalendarX2 } from "lucide-react";
import { formatearSoles, type Cancha, type Turno } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useTurnos } from "./api";

/** Hoy en Lima (UTC−5), sin depender de la zona horaria del equipo. */
function hoyEnLima() {
  return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const horaDe = (turno: Turno) => turno.inicio.slice(11, 16);

function CeldaTurno({ turno }: { turno?: Turno }) {
  if (!turno) return <span className="text-texto-suave">—</span>;

  switch (turno.estado) {
    case "disponible":
      return <span className="font-medium tabular-nums">{formatearSoles(turno.precio ?? 0)}</span>;
    case "sin_precio":
      return <Etiqueta tono="aviso">Sin precio</Etiqueta>;
    case "bloqueado":
      return (
        <Etiqueta tono="error" title={turno.motivo ?? undefined}>
          Bloqueado{turno.motivo ? `: ${turno.motivo}` : ""}
        </Etiqueta>
      );
    case "mantenimiento":
      return <Etiqueta tono="neutro">Mantenimiento</Etiqueta>;
  }
}

/** Muestra los turnos que calcula el sistema: así el admin comprueba su horario y sus precios. */
export function VistaTurnos({ canchas }: { canchas: Cancha[] }) {
  const [fecha, setFecha] = useState(hoyEnLima);
  const { data: dia, error } = useTurnos(fecha);
  const columnas = canchas.filter((cancha) => dia?.turnos.some((turno) => turno.canchaId === cancha.id));
  const horas = [...new Set(dia?.turnos.map(horaDe))];

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Turnos del día" descripcion="Así verán tus clientes y tu cajero los turnos y sus precios." />
      <CuerpoTarjeta className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-48">
            <Campo etiqueta="Fecha" type="date" value={fecha} onChange={(evento) => setFecha(evento.currentTarget.value)} />
          </div>
          {dia?.feriado && <Etiqueta tono="info">Feriado: {dia.feriado}</Etiqueta>}
        </div>

        {error && <Aviso tono="error" titulo={error.message} />}
        {!dia && !error && <Esqueleto className="h-40" />}
        {dia?.cerrado && <EstadoVacio icono={CalendarX2} titulo="Cerrado" descripcion={dia.motivo ?? "Este día no hay turnos."} />}
        {dia && !dia.cerrado && dia.turnos.length === 0 && (
          <EstadoVacio icono={CalendarX2} titulo="No hay turnos" descripcion="Crea canchas activas y revisa el horario de este día." />
        )}

        {dia && dia.turnos.length > 0 && (
          <div className="rounded-control border border-borde">
            <Tabla etiqueta={`Turnos del ${fecha}`}>
              <thead>
                <FilaTitulos>
                  <Titulo>Hora</Titulo>
                  {columnas.map((cancha) => (
                    <Titulo key={cancha.id}>{cancha.nombre}</Titulo>
                  ))}
                </FilaTitulos>
              </thead>
              <tbody>
                {horas.map((hora) => (
                  <Fila key={hora}>
                    <Celda className="font-medium tabular-nums">{hora}</Celda>
                    {columnas.map((cancha) => (
                      <Celda key={cancha.id}>
                        <CeldaTurno turno={dia.turnos.find((turno) => turno.canchaId === cancha.id && horaDe(turno) === hora)} />
                      </Celda>
                    ))}
                  </Fila>
                ))}
              </tbody>
            </Tabla>
          </div>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
