"use client";

import { useState, type FormEvent } from "react";
import { CalendarX2, CircleCheck, UserRound, UserRoundPlus } from "lucide-react";
import { esquemaNuevoClienteMostrador, formatearSoles, type ClienteMostrador, type Reserva, type Turno } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { hoyEnLima, rangoEnLima } from "@/modulos/complejo/calendario/fechas";
import { useDisponibilidad } from "@/modulos/reservas/disponibilidad/api";
import { estadoEnMostrador } from "@/modulos/reservas/disponibilidad/estados";
import { horaDe, MapaEnVivo, SelectorFecha, siguienteSeleccion, TurnosDeCancha } from "@/modulos/reservas/disponibilidad/seccion-disponibilidad";
import { CamposCobro, useCobro } from "../cobro";
import { EmitirComprobante } from "../comprobante/emitir-comprobante";
import { ExigeTurno } from "../exige-turno";
import { useConsultaDni } from "@/modulos/externos/api";
import { useCanchasDelComplejo, useClientePorDni, useRegistrarCliente, useReservarEnMostrador } from "./api";

// ── 1 · Cliente ─────────────────────────────────────────────────

function RegistrarCliente({ dni, alRegistrar }: { dni: string; alRegistrar: (cliente: ClienteMostrador) => void }) {
  const registrar = useRegistrarCliente();
  const persona = useConsultaDni(dni);
  const [errores, setErrores] = useState<Record<string, string>>({});

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = esquemaNuevoClienteMostrador.safeParse({ dni, ...Object.fromEntries(new FormData(evento.currentTarget)) });
    if (!datos.success) return setErrores(Object.fromEntries(datos.error.issues.map(({ path, message }) => [String(path[0]), message])));
    setErrores({});
    registrar.mutate(datos.data, { onSuccess: alRegistrar });
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-3 rounded-control border border-dashed border-borde-fuerte p-4">
      <p className="flex items-center gap-2 text-sm font-medium text-texto">
        <UserRoundPlus className="size-4 text-marca" aria-hidden="true" />
        No está registrado. Regístralo en un momento:
      </p>
      {registrar.error && <Aviso tono="error" titulo={registrar.error.message} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          key={persona.data?.nombreCompleto ?? "a-mano"}
          etiqueta="Nombre y apellido"
          name="nombre"
          autoComplete="off"
          defaultValue={persona.data?.nombreCompleto}
          ayuda={persona.isFetching ? "Buscando en RENIEC…" : persona.data ? `Encontrado en ${persona.data.fuente}` : persona.error ? persona.error.message : undefined}
          error={errores.nombre}
        />
        <Campo etiqueta="Celular" name="celular" inputMode="numeric" maxLength={9} autoComplete="off" placeholder="9XXXXXXXX" error={errores.celular} />
      </div>
      <Campo etiqueta="Correo (opcional)" name="correo" type="email" autoComplete="off" ayuda="Para enviarle su comprobante." error={errores.correo} />
      <Boton type="submit" variante="secundario" cargando={registrar.isPending}>
        Registrar cliente
      </Boton>
    </form>
  );
}

function PasoCliente({ cliente, alElegir }: { cliente: ClienteMostrador | null; alElegir: (cliente: ClienteMostrador | null) => void }) {
  const [dni, setDni] = useState("");
  const buscado = useClientePorDni(dni);

  if (cliente) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-exito/30 bg-exito-suave p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-superficie text-exito">
            <UserRound className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-semibold text-texto">{cliente.nombre}</p>
            <p className="text-sm text-texto-suave tabular-nums">
              DNI {cliente.dni} · {cliente.celular}
            </p>
          </div>
        </div>
        <Boton variante="secundario" tamano="sm" onClick={() => (setDni(""), alElegir(null))}>
          Cambiar
        </Boton>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Campo
        etiqueta="DNI del cliente"
        inputMode="numeric"
        maxLength={8}
        autoComplete="off"
        placeholder="8 dígitos"
        value={dni}
        onChange={(evento) => setDni(evento.target.value.replace(/\D/g, ""))}
        ayuda={buscado.isFetching ? "Buscando…" : "Lo buscamos apenas escribas los 8 dígitos."}
      />
      {buscado.error && <Aviso tono="error" titulo={buscado.error.message} />}
      {buscado.data && (
        <button
          type="button"
          onClick={() => alElegir(buscado.data)}
          className="flex w-full items-center justify-between gap-3 rounded-control border border-borde-fuerte p-4 text-left transition-colors hover:border-marca hover:bg-marca-suave"
        >
          <span>
            <span className="block font-semibold text-texto">{buscado.data.nombre}</span>
            <span className="text-sm text-texto-suave tabular-nums">{buscado.data.celular}</span>
          </span>
          <span className="text-sm font-medium text-marca-fuerte">Elegir</span>
        </button>
      )}
      {buscado.data === null && <RegistrarCliente dni={dni} alRegistrar={alElegir} />}
    </div>
  );
}

// ── 2 · Turnos ──────────────────────────────────────────────────

function PasoTurnos({ fecha, alCambiarFecha, elegidos, alElegir }: { fecha: string; alCambiarFecha: (fecha: string) => void; elegidos: Turno[]; alElegir: (turnos: Turno[]) => void }) {
  const canchas = useCanchasDelComplejo();
  const { data: dia, error } = useDisponibilidad(fecha);
  const estadoDe = (turno: Turno) => estadoEnMostrador(turno, dia ?? { separableHasta: fecha });
  const esElegible = (turno: Turno) => turno.precio !== null && estadoDe(turno) === "disponible";

  return (
    <div className="space-y-5">
      <SelectorFecha fecha={fecha} alCambiar={alCambiarFecha} />
      {(error ?? canchas.error) && <Aviso tono="error" titulo={(error ?? canchas.error)?.message ?? ""} />}
      {(!dia || !canchas.data) && !error && <Esqueleto className="h-64" />}
      {dia?.cerrado && <EstadoVacio icono={CalendarX2} titulo="Cerrado este día" descripcion={dia.motivo ?? "Elige otro día."} />}
      {dia && !dia.cerrado && canchas.data && (
        <>
          <MapaEnVivo canchas={canchas.data} dia={dia} estadoDe={estadoDe} />
          {canchas.data.map((cancha) => (
            <TurnosDeCancha
              key={cancha.id}
              cancha={cancha}
              turnos={dia.turnos.filter((turno) => turno.canchaId === cancha.id)}
              estadoDe={estadoDe}
              esElegible={esElegible}
              elegidos={elegidos}
              alElegir={(turno) => alElegir(siguienteSeleccion(elegidos, turno))}
            />
          ))}
        </>
      )}
    </div>
  );
}

// ── 3 · Cobro ───────────────────────────────────────────────────

type CobroProps = { cliente: ClienteMostrador | null; elegidos: Turno[]; nombreCancha: string; alCobrar: (reserva: Reserva, vuelto: number | null) => void };

function Cobro({ cliente, elegidos, nombreCancha, alCobrar }: CobroProps) {
  const reservar = useReservarEnMostrador();
  const primero = elegidos[0];
  const ultimo = elegidos.at(-1);
  const cobro = useCobro(elegidos.reduce((suma, turno) => suma + (turno.precio ?? 0), 0));
  const [error, setError] = useState<string>();

  function cobrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!cliente || !primero) return;
    if (cobro.problema) return setError(cobro.problema);
    setError(undefined);
    reservar.mutate(
      { id: cobro.id, canchaId: primero.canchaId, inicio: primero.inicio, turnos: elegidos.length, clienteId: cliente.id, ...cobro.pago },
      { onSuccess: (reserva) => alCobrar(reserva, cobro.vuelto) },
    );
  }

  return (
    <form onSubmit={cobrar} noValidate className="space-y-4">
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-texto-suave">Cliente</dt>
          <dd className="text-right font-medium text-texto">{cliente?.nombre ?? "Falta elegir"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-texto-suave">Turno</dt>
          <dd className="text-right font-medium text-texto">{primero && ultimo ? `${nombreCancha} · ${horaDe(primero)} – ${ultimo.fin.slice(11, 16)}` : "Falta elegir"}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-borde pt-2">
          <dt className="font-medium text-texto">Total</dt>
          <dd className="text-2xl font-semibold text-texto tabular-nums">{formatearSoles(cobro.total)}</dd>
        </div>
      </dl>

      <CamposCobro cobro={cobro} />

      {(error ?? reservar.error?.message) && <Aviso tono="error" titulo={error ?? reservar.error?.message ?? ""} />}
      <Boton type="submit" className="w-full" tamano="lg" disabled={!cliente || !primero} cargando={reservar.isPending}>
        Cobrar {formatearSoles(cobro.total)}
      </Boton>
    </form>
  );
}

// ── Listo: comprobante ──────────────────────────────────────────

function Listo({ reserva, vuelto, dni, alSeguir }: { reserva: Reserva; vuelto: number | null; dni: string; alSeguir: () => void }) {
  return (
    <Tarjeta className="mx-auto max-w-xl">
      <CuerpoTarjeta className="space-y-5">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-exito-suave text-exito">
            <CircleCheck className="size-6" aria-hidden="true" />
          </span>
          <h2 className="text-lg font-semibold text-texto">Reserva pagada</h2>
          <p className="text-sm text-texto-suave capitalize">
            {reserva.canchaNombre} · {rangoEnLima(reserva.inicio, reserva.fin)} · {formatearSoles(reserva.monto)}
          </p>
          {vuelto !== null && vuelto > 0 && <p className="text-2xl font-semibold text-exito tabular-nums">Vuelto {formatearSoles(vuelto)}</p>}
        </div>
        <EmitirComprobante cobro={{ reservaId: reserva.id }} dni={dni} nombre={reserva.cliente?.nombre ?? ""} textoSeguir="Nueva reserva" alSeguir={alSeguir} />
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

// ── Pantalla ────────────────────────────────────────────────────

function NuevaReserva() {
  const [cliente, setCliente] = useState<ClienteMostrador | null>(null);
  const [fecha, setFecha] = useState(hoyEnLima);
  const [seleccion, setSeleccion] = useState<Turno[]>([]);
  const [hecho, setHecho] = useState<{ reserva: Reserva; vuelto: number | null; dni: string } | null>(null);
  const [intento, setIntento] = useState(0);
  const { data: dia } = useDisponibilidad(fecha);
  const canchas = useCanchasDelComplejo();

  // Si en vivo alguien toma un turno elegido, deja de estar elegido.
  const elegidos = dia
    ? seleccion.filter((turno) => dia.turnos.some((actual) => actual.inicio === turno.inicio && actual.canchaId === turno.canchaId && estadoEnMostrador(actual, dia) === "disponible"))
    : [];

  if (hecho) {
    return (
      <Listo
        {...hecho}
        alSeguir={() => {
          setHecho(null);
          setCliente(null);
          setSeleccion([]);
          setIntento((actual) => actual + 1);
        }}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-6">
        <Tarjeta>
          <EncabezadoTarjeta titulo="1 · Cliente" descripcion="Búscalo por DNI. Si es nuevo, regístralo sin cuenta en línea." />
          <CuerpoTarjeta>
            <PasoCliente cliente={cliente} alElegir={setCliente} />
          </CuerpoTarjeta>
        </Tarjeta>
        <Tarjeta>
          <EncabezadoTarjeta titulo="2 · Turnos" descripcion="Elige uno o varios turnos seguidos de la misma cancha. El mapa se actualiza en vivo." />
          <CuerpoTarjeta>
            <PasoTurnos fecha={fecha} alCambiarFecha={(nueva) => (setFecha(nueva), setSeleccion([]))} elegidos={elegidos} alElegir={setSeleccion} />
          </CuerpoTarjeta>
        </Tarjeta>
      </div>
      <Tarjeta className="lg:sticky lg:top-6">
        <EncabezadoTarjeta titulo="3 · Cobro" />
        <CuerpoTarjeta>
          <Cobro
            key={intento}
            cliente={cliente}
            elegidos={elegidos}
            nombreCancha={canchas.data?.find((cancha) => cancha.id === elegidos[0]?.canchaId)?.nombre ?? ""}
            alCobrar={(reserva, vuelto) => setHecho({ reserva, vuelto, dni: cliente?.dni ?? "" })}
          />
        </CuerpoTarjeta>
      </Tarjeta>
    </div>
  );
}

/** Reserva en mostrador (FR-006 a FR-008): cliente, turnos y cobro con vuelto, dentro del turno de caja. */
export function PantallaNuevaReserva() {
  return <ExigeTurno>{() => <NuevaReserva />}</ExigeTurno>;
}
