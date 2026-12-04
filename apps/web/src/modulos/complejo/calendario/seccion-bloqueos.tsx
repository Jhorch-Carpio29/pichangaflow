"use client";

import { useState, type FormEvent } from "react";
import { Ban, Trash2 } from "lucide-react";
import { esquemaNuevoBloqueo, type Cancha } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { Selector } from "@/components/ui/selector";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { SelectorHora } from "../horarios/selector-hora";
import { useBloqueos, useCrearBloqueo, useQuitarBloqueo } from "./api";
import { DESFASE_LIMA, hoyEnLima, rangoEnLima, sumarDias } from "./fechas";

const TODO_EL_COMPLEJO = "todo";

/** Se muestran los bloqueos de hoy en adelante, hasta 4 meses. */
const DIAS_A_MOSTRAR = 120;

export function SeccionBloqueos({ canchas }: { canchas: Cancha[] }) {
  const hoy = hoyEnLima();
  const { data: bloqueos, error: errorLista } = useBloqueos(`${hoy}T00:00:00${DESFASE_LIMA}`, `${sumarDias(hoy, DIAS_A_MOSTRAR)}T00:00:00${DESFASE_LIMA}`);
  const crear = useCrearBloqueo();
  const quitar = useQuitarBloqueo();
  const [cancha, setCancha] = useState(TODO_EL_COMPLEJO);
  const [desde, setDesde] = useState("14:00");
  const [hasta, setHasta] = useState("16:00");
  const [errores, setErrores] = useState<Record<string, string | undefined>>({});
  const [formulario, setFormulario] = useState(0);
  const error = errorLista ?? crear.error ?? quitar.error;
  const nombreDe = (id: string | null) => (id ? (canchas.find((actual) => actual.id === id)?.nombre ?? "Cancha") : "Todo el complejo");

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    const fecha = String(datos.get("fecha") ?? "");
    const fin = hasta === "24:00" ? `${sumarDias(fecha, 1)}T00:00:00${DESFASE_LIMA}` : `${fecha}T${hasta}:00${DESFASE_LIMA}`;

    const resultado = esquemaNuevoBloqueo.safeParse({
      canchaId: cancha === TODO_EL_COMPLEJO ? null : cancha,
      inicio: fecha ? `${fecha}T${desde}:00${DESFASE_LIMA}` : "",
      fin: fecha ? fin : "",
      motivo: datos.get("motivo"),
    });

    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [String(path[0]), message])));
      return;
    }

    setErrores({});
    crear.mutate(resultado.data, { onSuccess: () => setFormulario((actual) => actual + 1) });
  }

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Bloqueos de horario" descripcion="Bloquea unas horas de una cancha o de todo el complejo, por mantenimiento o un cierre puntual. Nadie podrá reservarlas." />
      <CuerpoTarjeta className="space-y-4">
        {error && <Aviso tono="error" titulo={error.message} />}

        <form key={formulario} onSubmit={enviar} noValidate className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Selector
              etiqueta="¿Qué se bloquea?"
              valor={cancha}
              alCambiar={setCancha}
              opciones={[
                { valor: TODO_EL_COMPLEJO, nombre: "Todo el complejo" },
                ...canchas.filter((actual) => actual.estado !== "inactiva").map(({ id, nombre }) => ({ valor: id, nombre })),
              ]}
            />
            <Campo etiqueta="Fecha" name="fecha" type="date" min={hoy} error={errores.inicio ? "Elige la fecha." : undefined} required />
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-sm font-medium text-texto">Horario</legend>
              <div className="flex items-center gap-2 text-sm text-texto-suave">
                <SelectorHora aria-label="Desde" valor={desde} alCambiar={setDesde} />
                <span aria-hidden="true">a</span>
                <SelectorHora aria-label="Hasta" valor={hasta} hastaMedianoche alCambiar={setHasta} />
              </div>
              {errores.fin && <p className="text-xs text-error">{errores.fin}</p>}
            </fieldset>
            <div className="min-w-56 flex-1">
              <Campo etiqueta="Motivo" name="motivo" maxLength={120} placeholder="Por ejemplo: cambio de redes" error={errores.motivo} required />
            </div>
          </div>
          <div className="flex justify-end">
            <Boton type="submit" cargando={crear.isPending}>
              <Ban />
              Bloquear
            </Boton>
          </div>
        </form>

        <div className="space-y-2 border-t border-borde pt-4">
          <h3 className="text-sm font-semibold text-texto">Próximos bloqueos</h3>
          {!bloqueos && !errorLista && <Esqueleto className="h-16" />}
          {bloqueos?.length === 0 && <p className="text-sm text-texto-suave">No hay bloqueos en los próximos meses.</p>}
          {bloqueos && bloqueos.length > 0 && (
            <ul className="divide-y divide-borde rounded-control border border-borde">
              {bloqueos.map((bloqueo) => (
                <li key={bloqueo.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-texto first-letter:uppercase">{rangoEnLima(bloqueo.inicio, bloqueo.fin)}</p>
                    <p className="truncate text-xs text-texto-suave">
                      {nombreDe(bloqueo.canchaId)} · {bloqueo.motivo}
                    </p>
                  </div>
                  <Boton
                    variante="fantasma"
                    tamano="sm"
                    className="px-2 text-error hover:bg-error-suave hover:text-error"
                    aria-label={`Quitar el bloqueo de ${nombreDe(bloqueo.canchaId)}, ${rangoEnLima(bloqueo.inicio, bloqueo.fin)}`}
                    cargando={quitar.isPending && quitar.variables === bloqueo.id}
                    onClick={() => quitar.mutate(bloqueo.id)}
                  >
                    <Trash2 />
                  </Boton>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
