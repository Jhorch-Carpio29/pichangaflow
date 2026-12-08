"use client";

import { useState, type FormEvent } from "react";
import { Ban } from "lucide-react";
import { esquemaAnulacionVenta, formatearHora, formatearSoles, MEDIOS_CAJA, type TurnoCaja, type Venta } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Etiqueta } from "@/components/ui/etiqueta";
import { useSesion } from "@/modulos/acceso/api";
import { useAnularVenta, useVentasDelTurno } from "./api";

/** "2 × Agua 625 ml, 1 × Galleta de soda" */
const detalle = (venta: Venta) => venta.lineas.map((linea) => `${linea.cantidad} × ${linea.nombre}`).join(", ");

/** Anular con motivo, en la misma fila: el stock vuelve y la venta sale de lo esperado (FR-020). */
function AnularVenta({ venta, alTerminar }: { venta: Venta; alTerminar: () => void }) {
  const anular = useAnularVenta();
  const [error, setError] = useState<string>();

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = esquemaAnulacionVenta.safeParse({ motivo: new FormData(evento.currentTarget).get("motivo") });
    if (!datos.success) return setError(datos.error.issues[0]?.message);
    setError(undefined);
    anular.mutate({ id: venta.id, motivo: datos.data.motivo }, { onSuccess: alTerminar });
  }

  return (
    <form onSubmit={enviar} noValidate className="mt-2 space-y-2 rounded-control border border-error/30 bg-error-suave/40 p-3">
      {anular.error && <Aviso tono="error" titulo={anular.error.message} />}
      <Campo etiqueta={`Motivo para anular la venta de ${formatearSoles(venta.total)}`} name="motivo" maxLength={120} placeholder="Por ejemplo: se marcó de más" error={error} autoFocus />
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" variante="peligro" tamano="sm" cargando={anular.isPending}>
          Anular venta
        </Boton>
        <Boton type="button" variante="fantasma" tamano="sm" onClick={alTerminar}>
          No anular
        </Boton>
      </div>
    </form>
  );
}

/** Las ventas de un turno. El admin puede anular las de un turno abierto; cerrado, se corrige con un ajuste. */
export function VentasDelTurno({ turno }: { turno: TurnoCaja }) {
  const { data: ventas, error } = useVentasDelTurno(turno.id);
  const { data: sesion } = useSesion();
  const [anulando, setAnulando] = useState<string | null>(null);
  const puedeAnular = sesion?.rol === "admin_empresa" && turno.estado === "abierto";

  return (
    <section aria-labelledby={`ventas-${turno.id}`} className="space-y-2">
      <h3 id={`ventas-${turno.id}`} className="text-sm font-semibold text-texto">
        Ventas de la tienda
      </h3>
      {error && <Aviso tono="error" titulo={error.message} />}
      {!ventas && !error && <Esqueleto className="h-16" />}
      {ventas?.length === 0 && <p className="text-sm text-texto-suave">Sin ventas en este turno.</p>}
      {ventas && ventas.length > 0 && (
        <ul className="max-h-72 divide-y divide-borde overflow-y-auto rounded-control border border-borde">
          {ventas.map((venta) => (
            <li key={venta.id} className="px-3 py-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="text-texto-suave tabular-nums">{formatearHora(new Date(venta.creadaEn))}</span> · {MEDIOS_CAJA[venta.medio]}
                  <span className="block truncate text-texto-suave">{detalle(venta)}</span>
                  {venta.motivoAnulacion && <span className="block text-texto-suave">Motivo: {venta.motivoAnulacion}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className={venta.estado === "anulada" ? "text-texto-suave line-through tabular-nums" : "font-semibold tabular-nums"}>{formatearSoles(venta.total)}</span>
                  {venta.estado === "anulada" ? (
                    <Etiqueta tono="error">Anulada</Etiqueta>
                  ) : (
                    puedeAnular &&
                    anulando !== venta.id && (
                      <Boton variante="fantasma" tamano="sm" onClick={() => setAnulando(venta.id)} aria-label={`Anular la venta de las ${formatearHora(new Date(venta.creadaEn))}`}>
                        <Ban />
                        Anular
                      </Boton>
                    )
                  )}
                </span>
              </div>
              {anulando === venta.id && <AnularVenta venta={venta} alTerminar={() => setAnulando(null)} />}
            </li>
          ))}
        </ul>
      )}
      {sesion?.rol === "admin_empresa" && turno.estado === "cerrado" && (
        <p className="text-xs text-texto-suave">El turno está cerrado: para corregir una venta registra un ajuste de inventario y un ingreso o egreso en el turno actual.</p>
      )}
    </section>
  );
}
