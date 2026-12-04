"use client";

import { useState } from "react";
import { CopyCheck } from "lucide-react";
import { aMinutos, DIAS_SEMANA, DURACIONES_TURNO, esquemaHorario, type DiaHorario, type Horario } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Etiqueta } from "@/components/ui/etiqueta";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { useGuardarHorario } from "./api";
import { SelectorHora } from "./selector-hora";

/** Cuántos turnos entran en la jornada, contando que puede cruzar la medianoche. */
function turnosDelDia({ abre, apertura, cierre }: DiaHorario, duracion: number) {
  if (!abre) return 0;
  const inicio = aMinutos(apertura);
  const fin = aMinutos(cierre) + (aMinutos(cierre) <= inicio ? 24 * 60 : 0);
  return Math.floor((fin - inicio) / duracion);
}

export function SeccionHorario({ horario }: { horario: Horario }) {
  const guardar = useGuardarHorario();
  const [borrador, setBorrador] = useState(horario);
  const [error, setError] = useState<string | null>(null);
  const hayCambios = JSON.stringify(borrador) !== JSON.stringify(horario);

  function cambiarDia(dia: number, cambio: Partial<DiaHorario>) {
    guardar.reset();
    setBorrador((actual) => ({ ...actual, dias: actual.dias.map((fila) => (fila.dia === dia ? { ...fila, ...cambio } : fila)) }));
  }

  function copiarLunes() {
    const lunes = borrador.dias.find((dia) => dia.dia === 1);
    if (!lunes) return;
    guardar.reset();
    setBorrador((actual) => ({ ...actual, dias: actual.dias.map((dia) => ({ ...lunes, dia: dia.dia })) }));
  }

  function enviar() {
    const resultado = esquemaHorario.safeParse(borrador);
    if (!resultado.success) {
      setError(resultado.error.issues[0]?.message ?? "Revisa el horario.");
      return;
    }
    setError(null);
    guardar.mutate(resultado.data);
  }

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Horario de atención" descripcion="Qué días abres y a qué hora. Si el cierre es antes de la apertura, el horario cruza la medianoche." />
      <CuerpoTarjeta className="space-y-5">
        {(error ?? guardar.error) && <Aviso tono="error" titulo={error ?? guardar.error?.message ?? ""} />}
        {guardar.isSuccess && <Aviso tono="exito" titulo="Horario guardado" />}

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-texto">Duración de cada turno</legend>
          <div className="inline-flex rounded-control border border-borde-fuerte p-1" role="radiogroup" aria-label="Duración de cada turno">
            {DURACIONES_TURNO.map((duracion) => (
              <button
                key={duracion}
                type="button"
                role="radio"
                aria-checked={borrador.duracionTurno === duracion}
                onClick={() => {
                  guardar.reset();
                  setBorrador((actual) => ({ ...actual, duracionTurno: duracion }));
                }}
                className={cn(
                  "h-8 rounded-md px-4 text-sm font-medium transition-colors",
                  borrador.duracionTurno === duracion ? "bg-marca text-white shadow-tarjeta" : "text-texto-suave hover:text-texto",
                )}
              >
                {duracion} min
              </button>
            ))}
          </div>
        </fieldset>

        <ul className="divide-y divide-borde rounded-control border border-borde">
          {borrador.dias.map((dia) => {
            const nombre = DIAS_SEMANA[dia.dia];
            const cruza = dia.abre && aMinutos(dia.cierre) <= aMinutos(dia.apertura);

            return (
              <li key={dia.dia} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
                <label className="flex w-32 items-center gap-2.5 text-sm font-medium text-texto">
                  <input type="checkbox" checked={dia.abre} onChange={(evento) => cambiarDia(dia.dia, { abre: evento.currentTarget.checked })} className="size-4 accent-(--marca)" />
                  {nombre}
                </label>

                {dia.abre ? (
                  <div className="flex flex-wrap items-center gap-2 text-sm text-texto-suave">
                    <SelectorHora aria-label={`Apertura del ${nombre}`} valor={dia.apertura} alCambiar={(apertura) => cambiarDia(dia.dia, { apertura })} />
                    <span aria-hidden="true">a</span>
                    <SelectorHora aria-label={`Cierre del ${nombre}`} valor={dia.cierre} alCambiar={(cierre) => cambiarDia(dia.dia, { cierre })} />
                    {cruza && <Etiqueta tono="info">Cruza la medianoche</Etiqueta>}
                    <span className="tabular-nums">{turnosDelDia(dia, borrador.duracionTurno)} turnos</span>
                  </div>
                ) : (
                  <span className="text-sm text-texto-suave">Cerrado</span>
                )}
              </li>
            );
          })}
        </ul>

        <div className="flex flex-wrap justify-between gap-2">
          <Boton variante="secundario" tamano="sm" onClick={copiarLunes}>
            <CopyCheck />
            Usar el horario del lunes en todos los días
          </Boton>
          <Boton cargando={guardar.isPending} disabled={!hayCambios} onClick={enviar}>
            Guardar horario
          </Boton>
        </div>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
