"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarX2, MessageCircle } from "lucide-react";
import { formatearSoles, LIMITES_RESERVA, type CanchaPublica, type Disponibilidad, type Turno } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { Plano } from "@/modulos/complejo/canchas/plano";
import { hoyEnLima, sumarDias } from "@/modulos/complejo/calendario/fechas";
import { ClimaDelTurno } from "@/modulos/externos/clima-del-turno";
import { useDisponibilidad } from "./api";
import { ESTILO_TURNO, estadoVisible, LEYENDA, type EstadoVisible } from "./estados";

/** Cómo ve cada pantalla un turno: el cliente en línea y el cajero tienen reglas distintas. */
export type EstadoDeTurno = (turno: Turno) => EstadoVisible;

const DIAS_VISIBLES = 7;

const formatoChip = new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", timeZone: "UTC" });

export const horaDe = (turno: Turno) => turno.inicio.slice(11, 16);
const instante = (fecha: string) => new Date(fecha).getTime();

/** Un turno se puede elegir si se ve libre (no pasó y entra en la anticipación), tiene precio y el complejo vende en línea. */
function esElegible(turno: Turno, dia: Disponibilidad) {
  return dia.seVendeEnLinea && turno.precio !== null && estadoVisible(turno, dia) === "disponible";
}

/**
 * Elegir turnos seguidos de una misma cancha (RF-RES-07): un toque en el turno que sigue lo suma,
 * en uno ya elegido recorta hasta ahí, y en cualquier otro empieza de nuevo.
 */
export function siguienteSeleccion(actual: Turno[], turno: Turno): Turno[] {
  const indice = actual.findIndex((elegido) => elegido.inicio === turno.inicio && elegido.canchaId === turno.canchaId);
  if (indice >= 0) return actual.slice(0, indice);

  const ultimo = actual.at(-1);
  const esSeguido = ultimo && ultimo.canchaId === turno.canchaId && instante(ultimo.fin) === instante(turno.inicio);
  return esSeguido && actual.length < LIMITES_RESERVA.turnosSeguidos ? [...actual, turno] : [turno];
}

function nombreChip(fecha: string, hoy: string) {
  if (fecha === hoy) return "Hoy";
  if (fecha === sumarDias(hoy, 1)) return "Mañana";
  return formatoChip.format(new Date(`${fecha}T12:00:00Z`));
}

/** Fechas de la semana y "otra fecha" para ir más lejos. */
export function SelectorFecha({ fecha, alCambiar }: { fecha: string; alCambiar: (fecha: string) => void }) {
  const hoy = hoyEnLima();
  const dias = Array.from({ length: DIAS_VISIBLES }, (_, indice) => sumarDias(hoy, indice));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="radiogroup" aria-label="Día">
        {dias.map((dia) => (
          <button
            key={dia}
            type="button"
            role="radio"
            aria-checked={fecha === dia}
            onClick={() => alCambiar(dia)}
            className={cn(
              "h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap capitalize transition-colors",
              fecha === dia ? "border-marca bg-marca text-white" : "border-borde-fuerte bg-superficie text-texto hover:border-marca",
            )}
          >
            {nombreChip(dia, hoy)}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm text-texto-suave">
        Otra fecha
        <input
          type="date"
          min={hoy}
          value={fecha}
          onChange={(evento) => evento.currentTarget.value && alCambiar(evento.currentTarget.value)}
          className="h-9 rounded-control border border-borde-fuerte bg-superficie px-2 text-sm text-texto"
        />
      </label>
    </div>
  );
}

function Leyenda() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-texto-suave" aria-label="Colores del mapa">
      {LEYENDA.map(({ nombre, color }) => (
        <li key={nombre} className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm" style={{ background: color }} aria-hidden="true" />
          {nombre}
        </li>
      ))}
    </ul>
  );
}

/** El mapa del complejo a una hora: cada cancha con el color del estado de su turno (RF-RES-02). */
export function MapaEnVivo({ canchas, dia, estadoDe = (turno) => estadoVisible(turno, dia) }: { canchas: CanchaPublica[]; dia: Disponibilidad; estadoDe?: EstadoDeTurno }) {
  const horas = useMemo(() => [...new Set(dia.turnos.map(horaDe))].sort(), [dia.turnos]);
  const primeraLibre = dia.turnos.find((turno) => estadoDe(turno) === "disponible");
  const [elegida, setElegida] = useState<string | null>(null);
  const hora = elegida && horas.includes(elegida) ? elegida : (primeraLibre ? horaDe(primeraLibre) : horas[0]) ?? null;

  const enPlano = canchas.map((cancha) => {
    const turno = dia.turnos.find((actual) => actual.canchaId === cancha.id && horaDe(actual) === hora);
    const estilo = turno ? ESTILO_TURNO[estadoDe(turno)] : ESTILO_TURNO.bloqueado;
    return { ...cancha, color: estilo.color, detalle: `${estilo.nombre} a las ${hora}` };
  });

  if (!hora) return null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm font-medium text-texto">
          Ver el mapa a las
          <select
            value={hora}
            onChange={(evento) => setElegida(evento.currentTarget.value)}
            className="h-9 rounded-control border border-borde-fuerte bg-superficie px-2 text-sm tabular-nums"
          >
            {horas.map((opcion) => (
              <option key={opcion} value={opcion}>
                {opcion}
              </option>
            ))}
          </select>
        </label>
        <Leyenda />
      </div>
      <div className="-mx-1 overflow-x-auto px-1 pb-1" tabIndex={0} role="region" aria-label="Mapa en vivo, se desliza de lado">
        <Plano canchas={enPlano} etiqueta={`Mapa de canchas a las ${hora}`} className="min-w-[36rem]" />
      </div>
    </div>
  );
}

/** Los turnos del día de una cancha, con su hora, su precio y su estado (RF-RES-03). */
type TurnosDeCanchaProps = {
  cancha: CanchaPublica;
  turnos: Turno[];
  estadoDe: EstadoDeTurno;
  esElegible: (turno: Turno) => boolean;
  elegidos: Turno[];
  alElegir: (turno: Turno) => void;
};

export function TurnosDeCancha({ cancha, turnos, estadoDe, esElegible, elegidos, alElegir }: TurnosDeCanchaProps) {
  return (
    <section aria-labelledby={`turnos-${cancha.id}`} className="space-y-2">
      <h3 id={`turnos-${cancha.id}`} className="text-sm font-semibold text-texto">
        {cancha.nombre}
      </h3>
      {turnos.length === 0 ? (
        <p className="text-sm text-texto-suave">Sin turnos este día.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {turnos.map((turno) => {
            const visible = estadoDe(turno);
            const estilo = ESTILO_TURNO[visible];
            const contenido = (
              <>
                <p className="text-sm font-semibold tabular-nums">{horaDe(turno)}</p>
                <p className="text-xs tabular-nums">{visible === "disponible" && turno.precio !== null ? formatearSoles(turno.precio) : estilo.nombre}</p>
              </>
            );

            if (!esElegible(turno)) {
              return (
                <li
                  key={turno.inicio}
                  className={cn("rounded-control border px-2 py-1.5 text-center", estilo.clases)}
                  title={turno.motivo ? `${estilo.nombre}: ${turno.motivo}` : estilo.nombre}
                >
                  {contenido}
                </li>
              );
            }

            const elegido = elegidos.some((actual) => actual.inicio === turno.inicio && actual.canchaId === turno.canchaId);
            return (
              <li key={turno.inicio}>
                <button
                  type="button"
                  aria-pressed={elegido}
                  aria-label={`${cancha.nombre} a las ${horaDe(turno)}`}
                  onClick={() => alElegir(turno)}
                  className={cn(
                    "w-full rounded-control border px-2 py-1.5 text-center transition-colors",
                    elegido ? "border-marca bg-marca text-white" : estilo.clases,
                  )}
                >
                  {contenido}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Barra fija con lo elegido y el botón para separar. */
function BarraSeparar({ elegidos, cancha }: { elegidos: Turno[]; cancha?: CanchaPublica }) {
  const primero = elegidos[0];
  const ultimo = elegidos.at(-1);
  if (!primero || !ultimo) return null;

  const total = elegidos.reduce((suma, turno) => suma + (turno.precio ?? 0), 0);
  const destino = `/reservar?cancha=${primero.canchaId}&inicio=${encodeURIComponent(primero.inicio)}&turnos=${elegidos.length}`;

  return (
    <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-tarjeta border border-borde bg-superficie p-3 shadow-lg" role="status">
      <div className="space-y-0.5">
        <p className="text-sm text-texto">
          <span className="font-semibold">{cancha?.nombre}</span> · {horaDe(primero)} – {ultimo.fin.slice(11, 16)} ·{" "}
          <span className="font-semibold tabular-nums">{formatearSoles(total)}</span>
        </p>
        {cancha && !cancha.techada && <ClimaDelTurno fecha={primero.inicio.slice(0, 10)} hora={horaDe(primero)} />}
      </div>
      <Boton comoHijo>
        <Link href={destino}>Separar</Link>
      </Boton>
    </div>
  );
}

/** Una fecha "AAAA-MM-DD" desde hoy en adelante. */
function fechaElegible(valor: unknown): valor is string {
  return typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor) && valor >= hoyEnLima();
}

/** Disponibilidad del complejo sin cuenta: fecha, mapa en vivo y turnos con precio (RF-RES-12). */
export function SeccionDisponibilidad({ canchas }: { canchas: CanchaPublica[] }) {
  // La sección se arma en el navegador (después de cargar el complejo): puede leer ?fecha= del enlace del chatbot.
  const [fecha, setFechaElegida] = useState(() => {
    const deLaUrl = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("fecha");
    return fechaElegible(deLaUrl) ? deLaUrl : hoyEnLima();
  });
  const [seleccion, setSeleccion] = useState<Turno[]>([]);
  const { data: dia, error, isFetching } = useDisponibilidad(fecha);
  const setFecha = (nueva: string) => {
    setFechaElegida(nueva);
    setSeleccion([]);
  };

  // En esta misma página, el enlace "Reservar" del chatbot cambia el día con un evento.
  useEffect(() => {
    const alElegir = (evento: Event) => {
      const elegida = (evento as CustomEvent<unknown>).detail;
      if (fechaElegible(elegida)) {
        setFechaElegida(elegida);
        setSeleccion([]);
      }
    };
    window.addEventListener("pf:elegir-fecha", alElegir);
    return () => window.removeEventListener("pf:elegir-fecha", alElegir);
  }, []);

  // Si en vivo alguien ocupa un turno elegido, deja de estar elegido.
  const elegidos = dia ? seleccion.filter((turno) => dia.turnos.some((actual) => actual.inicio === turno.inicio && actual.canchaId === turno.canchaId && esElegible(actual, dia))) : [];

  return (
    <Tarjeta id="disponibilidad" className="scroll-mt-20">
      <EncabezadoTarjeta titulo="Disponibilidad" descripcion="Elige un día y mira qué canchas están libres. Se actualiza en vivo." />
      <CuerpoTarjeta className="space-y-5" aria-busy={isFetching || undefined}>
        <SelectorFecha fecha={fecha} alCambiar={setFecha} />

        {error && <Aviso tono="error" titulo={error.message} />}
        {!dia && !error && <Esqueleto className="h-64" />}

        {dia?.cerrado && <EstadoVacio icono={CalendarX2} titulo="Cerrado este día" descripcion={dia.motivo ?? "Elige otro día."} />}

        {dia && !dia.cerrado && (
          <>
            {dia.feriado && <Aviso tono="info" titulo={`Feriado: ${dia.feriado}`} />}
            {!dia.seVendeEnLinea && (
              <Aviso tono="info" titulo="Este complejo aún no recibe reservas en línea">
                {dia.whatsapp && (
                  <Boton comoHijo variante="secundario" tamano="sm" className="mt-2">
                    <a href={`https://wa.me/51${dia.whatsapp}`} target="_blank" rel="noreferrer">
                      <MessageCircle />
                      Reservar por WhatsApp
                    </a>
                  </Boton>
                )}
              </Aviso>
            )}
            <MapaEnVivo canchas={canchas} dia={dia} />
            <div className="space-y-5">
              {canchas.map((cancha) => (
                <TurnosDeCancha
                  key={cancha.id}
                  cancha={cancha}
                  estadoDe={(turno) => estadoVisible(turno, dia)}
                  esElegible={(turno) => esElegible(turno, dia)}
                  elegidos={elegidos}
                  alElegir={(turno) => setSeleccion(siguienteSeleccion(elegidos, turno))}
                  turnos={dia.turnos.filter((turno) => turno.canchaId === cancha.id)}
                />
              ))}
            </div>
            <BarraSeparar elegidos={elegidos} cancha={canchas.find((cancha) => cancha.id === elegidos[0]?.canchaId)} />
          </>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
