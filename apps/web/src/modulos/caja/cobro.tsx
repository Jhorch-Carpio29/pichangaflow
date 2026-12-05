"use client";

import { useState } from "react";
import { formatearSoles, leerSoles, MEDIOS_CAJA, type MedioCaja } from "@pichangaflow/shared";
import { Campo } from "@/components/ui/campo";
import { Segmentado } from "@/components/ui/segmentado";

const MEDIOS = (Object.keys(MEDIOS_CAJA) as MedioCaja[]).map((medio) => ({ valor: medio, nombre: MEDIOS_CAJA[medio] }));

/**
 * El cobro en caja (reserva en mostrador o tienda): medio, lo recibido con su vuelto o el número de operación.
 * El id se genera una vez por intento: si la red falla y se reintenta, no se cobra dos veces.
 */
export function useCobro(total: number) {
  const [id] = useState(() => crypto.randomUUID());
  const [medio, setMedio] = useState<MedioCaja>("efectivo");
  const [recibido, setRecibido] = useState("");
  const [operacion, setOperacion] = useState("");
  // Sin monto escrito se cobra exacto.
  const leido = recibido.trim() === "" ? total : leerSoles(recibido);
  const vuelto = medio === "efectivo" && leido !== null ? leido - total : null;

  return {
    id,
    total,
    medio,
    setMedio,
    recibido,
    setRecibido,
    operacion,
    setOperacion,
    vuelto,
    /** El mensaje si no se puede cobrar, o `undefined`. */
    problema: medio === "efectivo" && (leido === null || leido < total) ? `Lo recibido no alcanza: el total es ${formatearSoles(total)}.` : undefined,
    /** Lo que se envía al back. */
    pago: { medio, recibido: medio === "efectivo" ? leido : null, operacion: medio === "efectivo" ? null : operacion },
  };
}

export function CamposCobro({ cobro }: { cobro: ReturnType<typeof useCobro> }) {
  return (
    <>
      <Segmentado etiqueta="Medio de pago" nombre="medio" opciones={MEDIOS} valor={cobro.medio} alCambiar={cobro.setMedio} />
      {cobro.medio === "efectivo" ? (
        <div className="space-y-1.5">
          <Campo
            etiqueta="Recibido (S/)"
            inputMode="decimal"
            autoComplete="off"
            placeholder={(cobro.total / 100).toFixed(2)}
            value={cobro.recibido}
            onChange={(evento) => cobro.setRecibido(evento.target.value)}
          />
          {cobro.vuelto !== null && cobro.vuelto > 0 && (
            <p className="text-sm font-semibold text-exito" role="status">
              Vuelto: {formatearSoles(cobro.vuelto)}
            </p>
          )}
        </div>
      ) : (
        <Campo etiqueta="N.° de operación (opcional)" autoComplete="off" maxLength={30} value={cobro.operacion} onChange={(evento) => cobro.setOperacion(evento.target.value)} />
      )}
    </>
  );
}
