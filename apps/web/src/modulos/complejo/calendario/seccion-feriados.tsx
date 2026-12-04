"use client";

import { PartyPopper } from "lucide-react";
import type { Feriado } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { useCambiarFeriado } from "./api";
import { hoyEnLima, nombreDelDia } from "./fechas";

/** Interruptor accesible: se lee como "Abre el 8 de diciembre, activado". */
function Interruptor({ feriado, cargando, alCambiar }: { feriado: Feriado; cargando: boolean; alCambiar: (abre: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={feriado.abre}
      aria-label={`Abrir el ${nombreDelDia(feriado.fecha)}, ${feriado.nombre}`}
      disabled={cargando}
      onClick={() => alCambiar(!feriado.abre)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60",
        feriado.abre ? "bg-marca" : "bg-borde-fuerte",
      )}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white shadow-tarjeta transition-transform", feriado.abre ? "translate-x-5.5" : "translate-x-0.5")} />
    </button>
  );
}

export function SeccionFeriados({ anio, feriados }: { anio: number; feriados: Feriado[] }) {
  const cambiar = useCambiarFeriado();
  const hoy = hoyEnLima();

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo={`Feriados del Perú ${anio}`}
        descripcion="Se cargan solos cada año. Si abres, se cobra el precio de feriado de cada cancha; si cierras, ese día no hay turnos."
      />
      <CuerpoTarjeta className="space-y-3">
        {cambiar.error && <Aviso tono="error" titulo={cambiar.error.message} />}
        {feriados.length === 0 ? (
          <EstadoVacio icono={PartyPopper} titulo={`Aún no hay feriados de ${anio}`} descripcion="Se cargan solos cada día a las 6:00 a. m. Vuelve a revisar más tarde." />
        ) : (
          <ul className="divide-y divide-borde rounded-control border border-borde">
            {feriados.map((feriado) => {
              const paso = feriado.fecha < hoy;

              return (
                <li key={feriado.fecha} className={cn("flex items-center justify-between gap-4 px-3 py-2.5", paso && "bg-superficie-suave")}>
                  <div className="min-w-0">
                    <p className={cn("truncate text-sm font-medium", paso ? "text-texto-suave" : "text-texto")}>{feriado.nombre}</p>
                    <p className="text-xs text-texto-suave first-letter:uppercase">
                      {nombreDelDia(feriado.fecha)}
                      {paso && " · ya pasó"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className={cn("text-xs font-medium", feriado.abre ? "text-marca-fuerte" : "text-texto-suave")}>{feriado.abre ? "Abre" : "Cerrado"}</span>
                    <Interruptor
                      feriado={feriado}
                      cargando={paso || (cambiar.isPending && cambiar.variables?.fecha === feriado.fecha)}
                      alCambiar={(abre) => cambiar.mutate({ fecha: feriado.fecha, abre })}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
