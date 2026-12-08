"use client";

import { Aviso } from "@/components/ui/aviso";
import { Esqueleto } from "@/components/ui/esqueleto";
import { TarifasPorDia } from "@/modulos/eventos/tarifas-por-dia";
import { useCanchas } from "../canchas/api";
import { useHorario } from "./api";
import { SeccionHorario } from "./seccion-horario";
import { SeccionTarifas } from "./seccion-tarifas";
import { VistaTurnos } from "./vista-turnos";

/** "Horarios y tarifas" (RF-CFG-04 y RF-CFG-05): qué turnos existen y cuánto cuestan. */
export function PantallaHorarios() {
  const horario = useHorario();
  const canchas = useCanchas();
  const error = horario.error ?? canchas.error;

  if (error) return <Aviso tono="error" titulo={error.message} />;

  if (!horario.data || !canchas.data) {
    return (
      <div className="grid gap-5 xl:grid-cols-2" aria-busy="true">
        <Esqueleto className="h-96" />
        <Esqueleto className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-texto-suave">Define cuándo abres y cuánto cuesta cada turno. Abajo puedes comprobar los turnos de cualquier día.</p>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <SeccionHorario horario={horario.data} />
        <SeccionTarifas canchas={canchas.data.canchas} />
      </div>
      <VistaTurnos canchas={canchas.data.canchas} />
      <TarifasPorDia />
    </div>
  );
}
