"use client";

import { useDeferredValue, useState } from "react";
import { CalendarDays, MessageCircle, Search, UserX, X } from "lucide-react";
import { ESTADOS_RESERVA, formatearSoles, type CanchaPublica, type EstadoReserva, type Reserva } from "@pichangaflow/shared";
import { BORDE, PASTILLA, type Color } from "@/components/graficos/paleta";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { BarraApilada, FiltroChips } from "@/components/ui/filtro-chips";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { inicialesDe } from "@/lib/iniciales";
import { useSesion } from "@/modulos/acceso/api";
import { colorDeCancha, formatoHora } from "@/modulos/inicio/comun";
import { hoyEnLima, rangoEnLima } from "@/modulos/complejo/calendario/fechas";
import { useComplejoPublico } from "@/modulos/complejo/pagina-complejo";
import { useDisponibilidad } from "../disponibilidad/api";
import { MapaEnVivo, SelectorFecha } from "../disponibilidad/seccion-disponibilidad";
import { useCancelarReserva } from "../mis-reservas/api";
import { Reprogramar } from "../mis-reservas/reprogramar";
import { useAgenda, useMarcarInasistencia } from "./api";

const TONO: Record<EstadoReserva, "exito" | "aviso" | "info" | "neutro" | "error"> = {
  pagada: "exito",
  separada: "aviso",
  por_verificar: "info",
  vencida: "neutro",
  cancelada: "error",
  no_se_presento: "neutro",
};

/** Filtros por estado, con su color en las pastillas y en la barra del día. */
const FILTROS: { valor: string; nombre: string; estados: readonly EstadoReserva[]; color?: Color }[] = [
  { valor: "todas", nombre: "Todas", estados: [] },
  { valor: "pagada", nombre: "Pagadas", estados: ["pagada"], color: "verde" },
  { valor: "por_verificar", nombre: "Por verificar", estados: ["por_verificar"], color: "azul" },
  { valor: "separada", nombre: "Separadas", estados: ["separada"], color: "ambar" },
  { valor: "otras", nombre: "Otras", estados: ["vencida", "cancelada", "no_se_presento"], color: "coral" },
];

/** Un mensaje ya escrito al WhatsApp del cliente sobre su reserva (RF-NOT-05). */
function enlaceWhatsAppCliente(reserva: Reserva, complejo: string): string | null {
  const celular = reserva.cliente?.celular?.replace(/\D/g, "");
  if (!celular) return null;
  const texto = `Hola ${reserva.cliente?.nombre ?? ""}, te escribimos de ${complejo} por tu reserva: ${reserva.canchaNombre}, ${rangoEnLima(reserva.inicio, reserva.fin)}.`;
  return `https://wa.me/${celular.length === 9 ? `51${celular}` : celular}?text=${encodeURIComponent(texto)}`;
}

/** El personal cancela por el cliente; antes de confirmar ve si corresponde devolución (FR-011). */
function CancelarPorCliente({ reserva }: { reserva: Reserva }) {
  const [abierto, setAbierto] = useState(false);
  const cancelar = useCancelarReserva();
  const devolucion = reserva.acciones?.devolucion ?? null;

  return (
    <Dialogo
      titulo="Cancelar reserva"
      descripcion={`${reserva.cliente?.nombre ?? "Cliente"} · ${reserva.canchaNombre} · ${rangoEnLima(reserva.inicio, reserva.fin)}`}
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
          <Aviso tono="info" titulo={`Corresponde devolver ${formatearSoles(devolucion)}`}>
            Quedará como devolución pendiente en &quot;Turno de caja&quot; hasta que la marques como hecha.
          </Aviso>
        ) : (
          <Aviso tono="aviso" titulo={reserva.estado === "pagada" ? "Fuera de plazo: se cancela sin devolución" : "Aún no está pagada: se cancela sin devolución"}>
            El turno quedará libre para otros clientes.
          </Aviso>
        )}
        {cancelar.error && <Aviso tono="error" titulo={cancelar.error.message} />}
        <Boton variante="peligro" className="w-full" cargando={cancelar.isPending} onClick={() => cancelar.mutate(reserva.id, { onSuccess: () => setAbierto(false) })}>
          Sí, cancelar la reserva
        </Boton>
      </div>
    </Dialogo>
  );
}

/** Pasados 15 minutos del inicio sin que el cliente llegue: no se presentó, sin devolución (FR-013). */
function MarcarInasistencia({ reserva }: { reserva: Reserva }) {
  const [abierto, setAbierto] = useState(false);
  const marcar = useMarcarInasistencia();

  return (
    <Dialogo
      titulo="¿El cliente no se presentó?"
      descripcion={`${reserva.cliente?.nombre ?? "Cliente"} · ${reserva.canchaNombre} · ${rangoEnLima(reserva.inicio, reserva.fin)}`}
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), marcar.reset())}
      disparador={
        <Boton variante="secundario" tamano="sm">
          <UserX />
          No se presentó
        </Boton>
      }
    >
      <div className="space-y-4">
        <Aviso tono="aviso" titulo="La reserva queda como “No se presentó”, sin devolución." />
        {marcar.error && <Aviso tono="error" titulo={marcar.error.message} />}
        <Boton className="w-full" cargando={marcar.isPending} onClick={() => marcar.mutate(reserva.id, { onSuccess: () => setAbierto(false) })}>
          Marcar inasistencia
        </Boton>
      </div>
    </Dialogo>
  );
}

function AccionesDeReserva({ reserva, canchas, complejo }: { reserva: Reserva; canchas: CanchaPublica[]; complejo: string }) {
  const whatsapp = enlaceWhatsAppCliente(reserva, complejo);
  const acciones = reserva.acciones;
  if (!whatsapp && !acciones?.cancelar && !acciones?.reprogramar && !acciones?.inasistencia) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {acciones?.inasistencia && <MarcarInasistencia reserva={reserva} />}
      {acciones?.reprogramar && canchas.length > 0 && <Reprogramar reserva={reserva} canchas={canchas} personal />}
      {whatsapp && (
        <Boton comoHijo variante="secundario" tamano="sm">
          <a href={whatsapp} target="_blank" rel="noreferrer">
            <MessageCircle />
            WhatsApp
          </a>
        </Boton>
      )}
      {acciones?.cancelar && <CancelarPorCliente reserva={reserva} />}
    </div>
  );
}

/** El mapa del complejo a cualquier hora del día elegido, en vivo. */
function MapaDelDia({ fecha }: { fecha: string }) {
  const { data: complejo } = useComplejoPublico();
  const { data: dia } = useDisponibilidad(fecha);

  if (!complejo || !dia) return <Esqueleto className="h-56" />;
  if (dia.cerrado) return <Aviso tono="info" titulo={dia.motivo ?? "Cerrado este día"} />;
  return <MapaEnVivo canchas={complejo.canchas} dia={dia} />;
}

/**
 * Agenda del día para el personal: mapa en vivo y la lista de reservas con su cliente y sus acciones.
 * Se busca por DNI o nombre; el garitero ve quién y a qué hora, sin montos ni acciones (RF-GAR-04).
 */
export function PantallaAgenda() {
  const [fecha, setFecha] = useState(hoyEnLima);
  const [buscar, setBuscar] = useState("");
  const { data: agenda, error } = useAgenda(fecha, useDeferredValue(buscar));
  const { data: complejo } = useComplejoPublico();
  const { data: sesion } = useSesion();
  const esPuerta = sesion?.rol === "garitero";
  const [filtro, setFiltro] = useState("todas");
  const estados = FILTROS.find((opcion) => opcion.valor === filtro)?.estados ?? [];
  const visibles = (agenda?.reservas ?? []).filter((reserva) => filtro === "todas" || estados.includes(reserva.estado));
  const colorCancha = colorDeCancha(agenda?.reservas ?? []);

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
          descripcion={esPuerta ? "En orden de hora, al día en vivo." : "En orden de hora. Cancela, reprograma o marca la inasistencia según la política."}
          acciones={agenda && agenda.reservas.length > 0 && <Etiqueta tono="marca">{agenda.reservas.length} reservas</Etiqueta>}
        />
        <CuerpoTarjeta className="space-y-3">
          <div className="relative">
            <Campo etiqueta="Buscar por DNI o nombre" name="buscar" inputMode="search" autoComplete="off" value={buscar} onChange={(e) => setBuscar(e.currentTarget.value)} />
            <Search className="pointer-events-none absolute right-3 bottom-3 size-4 text-texto-suave" aria-hidden />
          </div>
          {error && <Aviso tono="error" titulo={error.message} />}
          {!agenda && !error && <Esqueleto className="h-40" />}
          {agenda?.reservas.length === 0 &&
            (buscar.trim() ? (
              <EstadoVacio icono={Search} titulo="Nadie con ese DNI o nombre" descripcion="Revisa el dato o busca por otro." />
            ) : (
              <EstadoVacio icono={CalendarDays} titulo="Sin reservas este día" descripcion="Las reservas nuevas aparecerán aquí al instante." />
            ))}
          {agenda && agenda.reservas.length > 0 && (
            <>
              <BarraApilada
                etiqueta="Reservas del día por estado"
                partes={FILTROS.slice(1).map((filtro) => ({ nombre: filtro.nombre, valor: agenda.reservas.filter((reserva) => filtro.estados.includes(reserva.estado)).length, color: filtro.color ?? "coral" }))}
              />
              <FiltroChips
                etiqueta="Filtrar por estado"
                valor={filtro}
                alCambiar={setFiltro}
                chips={FILTROS.map((opcion) => ({
                  valor: opcion.valor,
                  nombre: opcion.nombre,
                  color: opcion.color,
                  cantidad: opcion.valor === "todas" ? agenda.reservas.length : agenda.reservas.filter((reserva) => opcion.estados.includes(reserva.estado)).length,
                }))}
              />
              {visibles.length === 0 ? (
                <p className="py-6 text-center text-sm text-texto-suave">No hay reservas con ese estado.</p>
              ) : (
                <ul className="space-y-2.5">
                  {visibles.map((reserva) => {
                    const color = colorCancha(reserva.canchaId);
                    return (
                      <li key={reserva.id} className={cn("space-y-3 rounded-xl border border-l-4 border-borde/70 bg-superficie p-3.5 transition-shadow hover:shadow-tarjeta", BORDE[color])}>
                        <div className="flex flex-wrap items-center gap-4">
                          <div className="w-16 shrink-0 text-center">
                            <p className="font-titulo text-lg leading-none font-bold tabular-nums">{formatoHora.format(new Date(reserva.inicio))}</p>
                            <p className="mt-1 text-xs text-texto-suave tabular-nums">a {formatoHora.format(new Date(reserva.fin))}</p>
                          </div>
                          <span className={cn("grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold", PASTILLA[color])} aria-hidden="true">
                            {inicialesDe(reserva.cliente?.nombre ?? "?")}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-texto">{reserva.cliente?.nombre}</p>
                            <p className="truncate text-sm text-texto-suave">
                              {reserva.canchaNombre}
                              {reserva.cliente?.celular && ` · ${reserva.cliente.celular}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            {!esPuerta && <span className="font-titulo font-bold tabular-nums">{formatearSoles(reserva.monto)}</span>}
                            {reserva.reprogramada && <Etiqueta tono="neutro">Reprogramada</Etiqueta>}
                            <Etiqueta tono={TONO[reserva.estado]}>{ESTADOS_RESERVA[reserva.estado]}</Etiqueta>
                          </div>
                        </div>
                        {reserva.diferenciaPorCobrar > 0 && <p className="text-sm font-medium text-aviso">Falta cobrar {formatearSoles(reserva.diferenciaPorCobrar)} de diferencia.</p>}
                        {!esPuerta && <AccionesDeReserva reserva={reserva} canchas={complejo?.canchas ?? []} complejo={complejo?.nombre ?? "el complejo"} />}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </CuerpoTarjeta>
      </Tarjeta>
    </div>
  );
}
