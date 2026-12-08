"use client";

import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { formatearSoles, MEDIOS_CAJA, type CanchaPublica, type Disponibilidad, type MedioCaja, type Reserva } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Segmentado } from "@/components/ui/segmentado";
import { cn } from "@/lib/cn";
import { hoyEnLima } from "@/modulos/complejo/calendario/fechas";
import { useDisponibilidad } from "../disponibilidad/api";
import { estadoVisible } from "../disponibilidad/estados";
import { SelectorFecha } from "../disponibilidad/seccion-disponibilidad";
import { useReprogramarReserva } from "./api";

type Opcion = { canchaId: string; inicio: string; hora: string; total: number };

/** Los horarios de una cancha donde caben `turnos` turnos seguidos que se pueden separar ahora. */
function opciones(dia: Disponibilidad, canchaId: string, turnos: number): Opcion[] {
  const libres = dia.turnos.filter((turno) => turno.canchaId === canchaId);
  return libres.flatMap((turno, indice) => {
    const tramo = libres.slice(indice, indice + turnos);
    const seguidos = tramo.length === turnos && tramo.every((actual, i) => estadoVisible(actual, dia) === "disponible" && actual.precio !== null && (i === 0 || tramo[i - 1]?.fin === actual.inicio));
    return seguidos ? [{ canchaId, inicio: turno.inicio, hora: turno.inicio.slice(11, 16), total: tramo.reduce((suma, actual) => suma + (actual.precio ?? 0), 0) }] : [];
  });
}

const MEDIOS = (Object.keys(MEDIOS_CAJA) as MedioCaja[]).map((medio) => ({ valor: medio, nombre: MEDIOS_CAJA[medio] }));

/**
 * Elegir otro horario libre con la misma cantidad de turnos (RF-RES-06). El cajero o el admin (`personal`)
 * cobra al momento la diferencia si el nuevo horario cuesta más: entra a su turno de caja (FR-011).
 */
export function Reprogramar({ reserva, canchas, personal = false }: { reserva: Reserva; canchas: CanchaPublica[]; personal?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [fecha, setFecha] = useState(() => (personal ? hoyEnLima(new Date(reserva.inicio)) : hoyEnLima()));
  const [medio, setMedio] = useState<MedioCaja>("efectivo");
  const [operacion, setOperacion] = useState("");
  const [canchaId, setCanchaId] = useState(reserva.canchaId);
  const [elegida, setElegida] = useState<Opcion | null>(null);
  const { data: dia } = useDisponibilidad(fecha);
  const reprogramar = useReprogramarReserva();
  const lista = dia && !dia.cerrado ? opciones(dia, canchaId, reserva.turnos) : [];
  const diferencia = elegida ? Math.max(0, elegida.total - reserva.monto) : 0;

  return (
    <Dialogo
      titulo="Reprogramar reserva"
      descripcion={personal ? "Elige otro horario libre. Solo se reprograma una vez; si cuesta menos, no se devuelve." : "Elige otro horario libre. Solo se puede reprogramar una vez y no vuelves a pagar."}
      ancho="lg"
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), reprogramar.reset(), setElegida(null))}
      disparador={
        <Boton variante="secundario" tamano="sm">
          <CalendarClock />
          Reprogramar
        </Boton>
      }
    >
      <div className="space-y-4">
        <SelectorFecha fecha={fecha} alCambiar={(nueva) => (setFecha(nueva), setElegida(null))} />
        <label className="flex flex-col gap-1.5 text-sm font-medium text-texto">
          Cancha
          <select
            value={canchaId}
            onChange={(evento) => (setCanchaId(evento.currentTarget.value), setElegida(null))}
            className="h-10 rounded-control border border-borde-fuerte bg-superficie px-3 text-sm"
          >
            {canchas.map((cancha) => (
              <option key={cancha.id} value={cancha.id}>
                {cancha.nombre}
              </option>
            ))}
          </select>
        </label>

        {!dia && <Esqueleto className="h-24" />}
        {dia && lista.length === 0 && <p className="text-sm text-texto-suave">No hay horarios libres ese día. Prueba otro día o cancha.</p>}
        {lista.length > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Nuevo horario">
            {lista.map((opcion) => (
              <button
                key={opcion.inicio}
                type="button"
                role="radio"
                aria-checked={elegida?.inicio === opcion.inicio}
                onClick={() => setElegida(opcion)}
                className={cn(
                  "rounded-control border px-2 py-1.5 text-center transition-colors",
                  elegida?.inicio === opcion.inicio ? "border-marca bg-marca text-white" : "border-exito/40 bg-exito-suave text-exito hover:border-exito",
                )}
              >
                <span className="block text-sm font-semibold tabular-nums">{opcion.hora}</span>
                <span className="block text-xs tabular-nums">{formatearSoles(opcion.total)}</span>
              </button>
            ))}
          </div>
        )}

        {elegida && diferencia > 0 && !personal && <Aviso tono="aviso" titulo={`Este horario cuesta ${formatearSoles(diferencia)} más: lo pagas en caja.`} />}
        {elegida && diferencia > 0 && personal && (
          <div className="space-y-3 rounded-tarjeta border border-aviso/40 bg-aviso-suave p-3">
            <p className="text-sm font-medium text-texto">Cobra {formatearSoles(diferencia)} de diferencia: entra a tu turno de caja.</p>
            <Segmentado etiqueta="Medio de pago" nombre="medio-diferencia" opciones={MEDIOS} valor={medio} alCambiar={setMedio} />
            {medio !== "efectivo" && <Campo etiqueta="N.° de operación (opcional)" autoComplete="off" maxLength={30} value={operacion} onChange={(evento) => setOperacion(evento.target.value)} />}
          </div>
        )}
        {reprogramar.error && <Aviso tono="error" titulo={reprogramar.error.message} />}
        <Boton
          className="w-full"
          disabled={!elegida}
          cargando={reprogramar.isPending}
          onClick={() =>
            elegida &&
            reprogramar.mutate(
              { id: reserva.id, canchaId: elegida.canchaId, inicio: elegida.inicio, ...(personal && diferencia > 0 ? { medio, operacion: medio === "efectivo" ? null : operacion } : {}) },
              { onSuccess: () => setAbierto(false) },
            )
          }
        >
          {personal ? "Mover la reserva" : "Mover mi reserva"}
          {elegida ? ` a las ${elegida.hora}` : ""}
        </Boton>
      </div>
    </Dialogo>
  );
}
