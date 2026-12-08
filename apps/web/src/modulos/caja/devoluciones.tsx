"use client";

import { useState } from "react";
import { HandCoins, Undo2 } from "lucide-react";
import { formatearSoles, MEDIOS_CAJA, type Devolucion, type MedioCaja } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Segmentado } from "@/components/ui/segmentado";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { rangoEnLima } from "@/modulos/complejo/calendario/fechas";
import { useDevolucionesPendientes, useMarcarDevolucionHecha } from "./api";

const MEDIOS = (Object.keys(MEDIOS_CAJA) as MedioCaja[]).map((medio) => ({ valor: medio, nombre: MEDIOS_CAJA[medio] }));

/** Marcar la devolución como hecha: en efectivo sale de la caja; por Yape o Plin, del celular del complejo. */
function MarcarHecha({ devolucion, efectivo }: { devolucion: Devolucion; efectivo: number }) {
  const [abierto, setAbierto] = useState(false);
  const [medio, setMedio] = useState<MedioCaja>("efectivo");
  const [operacion, setOperacion] = useState("");
  const marcar = useMarcarDevolucionHecha();
  const falta = medio === "efectivo" && devolucion.monto > efectivo;

  return (
    <Dialogo
      titulo={`Devolver ${formatearSoles(devolucion.monto)}`}
      descripcion={`A ${devolucion.reserva.clienteNombre} por ${devolucion.reserva.canchaNombre}, ${rangoEnLima(devolucion.reserva.inicio, devolucion.reserva.fin)}.`}
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), marcar.reset())}
      disparador={
        <Boton tamano="sm">
          <Undo2 />
          Marcar hecha
        </Boton>
      }
    >
      <div className="space-y-4">
        <Segmentado etiqueta="¿Cómo se devolvió?" nombre="medio-devolucion" opciones={MEDIOS} valor={medio} alCambiar={setMedio} />
        {medio === "efectivo" ? (
          <Aviso tono={falta ? "aviso" : "info"} titulo={falta ? `En caja hay ${formatearSoles(efectivo)} en efectivo.` : "Sale del efectivo de tu turno de caja."} />
        ) : (
          <Campo etiqueta="N.° de operación (opcional)" autoComplete="off" maxLength={30} value={operacion} onChange={(evento) => setOperacion(evento.target.value)} />
        )}
        {marcar.error && <Aviso tono="error" titulo={marcar.error.message} />}
        <Boton
          className="w-full"
          cargando={marcar.isPending}
          onClick={() => marcar.mutate({ id: devolucion.id, medio, operacion: medio === "efectivo" ? null : operacion }, { onSuccess: () => setAbierto(false) })}
        >
          Confirmar devolución
        </Boton>
      </div>
    </Dialogo>
  );
}

/** Devoluciones pendientes de reservas canceladas a tiempo (RF-PAG-07, FR-012). */
export function DevolucionesPendientes({ efectivo }: { efectivo: number }) {
  const { data: devoluciones, error } = useDevolucionesPendientes();

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Devoluciones pendientes"
        descripcion="Reservas canceladas dentro del plazo. Marca cada una al devolver el dinero."
        acciones={devoluciones && devoluciones.length > 0 && <Etiqueta tono="aviso">{devoluciones.length} por devolver</Etiqueta>}
      />
      <CuerpoTarjeta>
        {error && <Aviso tono="error" titulo={error.message} />}
        {!devoluciones && !error && <Esqueleto className="h-24" />}
        {devoluciones?.length === 0 && <EstadoVacio icono={HandCoins} titulo="Sin devoluciones pendientes" descripcion="Cuando se cancele una reserva pagada a tiempo, aparecerá aquí." />}
        {devoluciones && devoluciones.length > 0 && (
          <ul className="divide-y divide-borde">
            {devoluciones.map((devolucion) => (
              <li key={devolucion.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-texto">
                    {devolucion.reserva.clienteNombre}
                    {devolucion.reserva.clienteCelular && <span className="font-normal text-texto-suave"> · {devolucion.reserva.clienteCelular}</span>}
                  </p>
                  <p className="text-sm text-texto-suave capitalize">
                    {devolucion.reserva.canchaNombre} · {rangoEnLima(devolucion.reserva.inicio, devolucion.reserva.fin)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold tabular-nums">{formatearSoles(devolucion.monto)}</span>
                  <MarcarHecha devolucion={devolucion} efectivo={efectivo} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
