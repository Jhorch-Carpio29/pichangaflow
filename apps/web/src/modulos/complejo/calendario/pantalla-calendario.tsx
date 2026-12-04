"use client";

import { useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Esqueleto } from "@/components/ui/esqueleto";
import { cn } from "@/lib/cn";
import { useCanchas } from "../canchas/api";
import { useCalendario } from "./api";
import { hoyEnLima } from "./fechas";
import { SeccionBloqueos } from "./seccion-bloqueos";
import { SeccionCierres } from "./seccion-cierres";
import { SeccionFeriados } from "./seccion-feriados";

/** "Feriados y bloqueos" (RF-CFG-06 y RF-CFG-07): qué días y horas no se puede jugar. */
export function PantallaCalendario() {
  const actual = Number(hoyEnLima().slice(0, 4));
  const [anio, setAnio] = useState(actual);
  const calendario = useCalendario(anio);
  const canchas = useCanchas();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-texto-suave">Los días cerrados y las horas bloqueadas no se pueden reservar.</p>
        <div className="inline-flex rounded-control border border-borde-fuerte bg-superficie p-1" role="radiogroup" aria-label="Año">
          {[actual, actual + 1].map((opcion) => (
            <button
              key={opcion}
              type="button"
              role="radio"
              aria-checked={anio === opcion}
              onClick={() => setAnio(opcion)}
              className={cn("h-8 rounded-md px-4 text-sm font-medium transition-colors", anio === opcion ? "bg-marca text-white shadow-tarjeta" : "text-texto-suave hover:text-texto")}
            >
              {opcion}
            </button>
          ))}
        </div>
      </div>

      {calendario.error && <Aviso tono="error" titulo={calendario.error.message} />}

      <div className="grid items-start gap-5 xl:grid-cols-2">
        {calendario.data ? <SeccionFeriados anio={anio} feriados={calendario.data.feriados} /> : <Esqueleto className="h-96" />}
        <div className="space-y-5">
          {calendario.data ? <SeccionCierres anio={anio} cierres={calendario.data.cierres} /> : <Esqueleto className="h-48" />}
          {canchas.data ? <SeccionBloqueos canchas={canchas.data.canchas} /> : <Esqueleto className="h-64" />}
        </div>
      </div>
    </div>
  );
}
