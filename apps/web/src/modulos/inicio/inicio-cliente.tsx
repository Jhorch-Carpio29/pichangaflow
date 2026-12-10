"use client";

import Link from "next/link";
import { CalendarCheck, CalendarClock, CalendarPlus, Clock, MapPin, PartyPopper, Trophy, Wallet } from "lucide-react";
import { ESTADOS_RESERVA, formatearSoles, type Reserva } from "@pichangaflow/shared";
import { Barras } from "@/components/graficos/barras";
import { Dona } from "@/components/graficos/dona";
import { colorNumero } from "@/components/graficos/paleta";
import { Bienvenida } from "@/components/panel/bienvenida";
import { Aviso } from "@/components/ui/aviso";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Indicador } from "@/components/ui/indicador";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useSesion } from "@/modulos/acceso/api";
import { useMisReservas } from "@/modulos/reservas/mis-reservas/api";
import { ACTIVAS, FilaIcono, formatoHora } from "./comun";

const formatoFecha = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Lima" });
const formatoMes = new Intl.DateTimeFormat("es-PE", { month: "short", timeZone: "America/Lima" });
const claveMes = (fecha: Date) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: "America/Lima" }).format(fecha);
const horasDe = (reserva: Reserva) => (new Date(reserva.fin).getTime() - new Date(reserva.inicio).getTime()) / 3_600_000;

function cuantoFalta(desde: Date, hasta: Date) {
  const minutos = Math.round((hasta.getTime() - desde.getTime()) / 60_000);
  if (minutos <= 0) return "Ahora";
  if (minutos < 60) return `En ${minutos} min`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `En ${horas} h`;
  const dias = Math.round(horas / 24);
  return dias === 1 ? "Mañana" : `En ${dias} días`;
}

/** El inicio del cliente: su próxima pichanga, cuánto juega y accesos para reservar. */
export function VistaCliente({ nombre, reservas, ahora }: { nombre: string; reservas: readonly Reserva[]; ahora: Date }) {
  const proximas = reservas.filter((reserva) => ACTIVAS.has(reserva.estado) && new Date(reserva.fin) > ahora).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const jugadas = reservas.filter((reserva) => reserva.estado === "pagada" && new Date(reserva.fin) <= ahora);
  const proxima = proximas[0];
  const gastado = reservas.filter((reserva) => reserva.estado === "pagada").reduce((suma, reserva) => suma + reserva.monto, 0);
  const horas = jugadas.reduce((suma, reserva) => suma + horasDe(reserva), 0);

  const porCancha = new Map<string, number>();
  for (const reserva of jugadas) porCancha.set(reserva.canchaNombre, (porCancha.get(reserva.canchaNombre) ?? 0) + 1);
  const canchas = [...porCancha.entries()].sort((a, b) => b[1] - a[1]);

  const meses = Array.from({ length: 6 }, (_, i) => {
    const fecha = new Date(ahora.getFullYear(), ahora.getMonth() - 5 + i, 15);
    return { clave: claveMes(fecha), etiqueta: formatoMes.format(fecha) };
  });
  const porMes = meses.map(({ clave, etiqueta }) => ({ etiqueta, valor: jugadas.filter((reserva) => claveMes(new Date(reserva.inicio)) === clave).length }));

  return (
    <div className="space-y-5">
      <Bienvenida
        etiqueta="Tu resumen"
        antetitulo={formatoFecha.format(ahora)}
        titulo={`¡Hola, ${nombre.split(" ")[0]}!`}
        descripcion={proxima ? `Tu próxima pichanga es ${cuantoFalta(ahora, new Date(proxima.inicio)).toLowerCase()}.` : "¿Armamos la próxima pichanga?"}
        accesos={[
          { href: "/reservar", nombre: "Reservar cancha", icono: CalendarPlus },
          { href: "/cuenta/reservas", nombre: "Mis reservas", icono: CalendarCheck },
          { href: "/cuenta/eventos/solicitar", nombre: "Solicitar evento", icono: PartyPopper },
        ]}
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <section aria-label="Próxima reserva" className="degradado-azul relative overflow-hidden rounded-tarjeta p-6 text-white shadow-flotante">
          <span className="pointer-events-none absolute -top-12 -right-12 size-40 rounded-full bg-white/10" aria-hidden="true" />
          <p className="flex items-center gap-2 text-sm font-medium text-white/85">
            <CalendarClock className="size-4" aria-hidden="true" />
            Tu próxima reserva
          </p>
          {proxima ? (
            <>
              <p className="mt-3 font-titulo text-3xl font-bold">{cuantoFalta(ahora, new Date(proxima.inicio))}</p>
              <p className="mt-1 text-sm text-white/90 first-letter:uppercase">
                {formatoFecha.format(new Date(proxima.inicio))} · {formatoHora.format(new Date(proxima.inicio))} a {formatoHora.format(new Date(proxima.fin))}
              </p>
              <p className="mt-4 flex items-center gap-2 font-semibold">
                <MapPin className="size-4" aria-hidden="true" />
                {proxima.canchaNombre}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold">{ESTADOS_RESERVA[proxima.estado]}</span>
                <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold tabular-nums">{formatearSoles(proxima.monto)}</span>
              </div>
              {proxima.estado === "separada" && (
                <Link href="/cuenta/reservas" className="mt-5 inline-flex h-9 items-center rounded-control bg-white px-3.5 text-sm font-semibold text-[#1d5fc4] hover:bg-white/90">
                  Subir la captura del pago
                </Link>
              )}
            </>
          ) : (
            <>
              <p className="mt-3 font-titulo text-2xl font-bold">Sin reservas próximas</p>
              <Link href="/reservar" className="mt-5 inline-flex h-9 items-center rounded-control bg-white px-3.5 text-sm font-semibold text-[#1d5fc4] hover:bg-white/90">
                Reservar ahora
              </Link>
            </>
          )}
        </section>

        <section aria-label="Tus números" className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          <Indicador titulo="Partidos jugados" valor={jugadas.length} detalle="En este complejo" icono={<Trophy />} color="violeta" />
          <Indicador titulo="Horas en cancha" valor={horas.toLocaleString("es-PE", { maximumFractionDigits: 1 })} detalle="Sumando todos tus partidos" icono={<Clock />} color="cian" />
          <Indicador titulo="Total pagado" valor={formatearSoles(gastado)} detalle="Reservas pagadas" icono={<Wallet />} color="verde" />
          <Indicador titulo="Tu cancha favorita" valor={<span className="text-xl">{canchas[0]?.[0] ?? "—"}</span>} detalle={canchas[0] ? `${canchas[0][1]} partidos` : "Juega para descubrirla"} icono={<MapPin />} color="ambar" />
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Tarjeta className="lg:col-span-2">
          <EncabezadoTarjeta titulo="Partidos por mes" descripcion="Tus últimos 6 meses." />
          <CuerpoTarjeta>
            <Barras titulo="Partidos jugados por mes" barras={porMes} formatear={(valor) => `${Math.round(valor)}`} color="varios" enteros />
          </CuerpoTarjeta>
        </Tarjeta>
        <Tarjeta>
          <EncabezadoTarjeta titulo="Dónde juegas" descripcion="Partidos por cancha." />
          <CuerpoTarjeta>
            {canchas.length === 0 ? (
              <p className="py-10 text-center text-sm text-texto-suave">Aún no tienes partidos jugados.</p>
            ) : (
              <Dona
                titulo="Partidos por cancha"
                porciones={canchas.slice(0, 5).map(([cancha, partidos], indice) => ({ nombre: cancha, valor: partidos, color: colorNumero(indice) }))}
                formatear={(valor) => `${valor}`}
                detalleCentro="Partidos"
                className="sm:flex-col"
              />
            )}
          </CuerpoTarjeta>
        </Tarjeta>
      </div>

      <Tarjeta>
        <EncabezadoTarjeta
          titulo="Próximas reservas"
          acciones={
            <Link className="text-sm font-semibold text-marca hover:underline" href="/cuenta/reservas">
              Ver todas
            </Link>
          }
        />
        <CuerpoTarjeta className="py-3">
          {proximas.length === 0 ? (
            <p className="py-3 text-sm text-texto-suave">No tienes reservas próximas.</p>
          ) : (
            <ul className="divide-y divide-borde/70">
              {proximas.slice(0, 5).map((reserva, indice) => (
                <FilaIcono
                  key={reserva.id}
                  icono={<CalendarCheck />}
                  color={colorNumero(indice)}
                  titulo={reserva.canchaNombre}
                  detalle={`${formatoFecha.format(new Date(reserva.inicio))} · ${formatoHora.format(new Date(reserva.inicio))}`}
                  fin={<Etiqueta tono={reserva.estado === "pagada" ? "exito" : reserva.estado === "por_verificar" ? "info" : "aviso"}>{ESTADOS_RESERVA[reserva.estado]}</Etiqueta>}
                />
              ))}
            </ul>
          )}
        </CuerpoTarjeta>
      </Tarjeta>
    </div>
  );
}

export function InicioCliente() {
  const sesion = useSesion();
  const reservas = useMisReservas();

  if (reservas.error) return <Aviso tono="error" titulo="No pudimos cargar tu resumen.">Revisa tu conexión y vuelve a intentarlo.</Aviso>;
  if (!reservas.data || !sesion.data)
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Cargando tu resumen">
        <Esqueleto className="h-40" />
        <Esqueleto className="h-56" />
      </div>
    );

  return <VistaCliente nombre={sesion.data.nombre} reservas={reservas.data} ahora={new Date()} />;
}
