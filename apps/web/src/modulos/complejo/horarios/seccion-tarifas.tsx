"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, LandPlot, Plus, Trash2 } from "lucide-react";
import { aMinutos, aHora, DIAS_SEMANA, esquemaTarifasCancha, type Cancha, type DiaSemana, type Tarifa, type TarifasCancha } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Casilla } from "@/components/ui/casilla";
import { CerrarDialogo, Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Selector } from "@/components/ui/selector";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { useCopiarTarifas, useGuardarTarifas, useTarifas } from "./api";
import { SelectorHora } from "./selector-hora";

const DIAS: DiaSemana[] = [1, 2, 3, 4, 5, 6, 7];
const INICIAL: Record<DiaSemana, string> = { 1: "L", 2: "M", 3: "X", 4: "J", 5: "V", 6: "S", 7: "D" };

/** En pantalla el precio se escribe en soles; se guarda en céntimos. */
type FranjaEnEdicion = Omit<Tarifa, "precio"> & { clave: string; soles: string };

const aSoles = (centimos: number) => (centimos / 100).toFixed(2);
const aCentimos = (soles: string) => Math.round(Number.parseFloat(soles.replace(",", ".")) * 100);

function nuevaFranja(anteriores: FranjaEnEdicion[]): FranjaEnEdicion {
  const desde = anteriores.at(-1)?.hasta ?? "08:00";
  const inicio = Math.min(aMinutos(desde === "24:00" ? "08:00" : desde), 23 * 60);
  const fin = Math.min(inicio + 4 * 60, 24 * 60);
  return { clave: crypto.randomUUID(), dias: [...DIAS], desde: aHora(inicio), hasta: fin === 24 * 60 ? "24:00" : aHora(fin), soles: "" };
}

function EditorTarifas({ cancha, otras, inicial }: { cancha: Cancha; otras: Cancha[]; inicial: TarifasCancha }) {
  const guardar = useGuardarTarifas(cancha.id);
  const copiar = useCopiarTarifas(cancha.id);
  const [franjas, setFranjas] = useState<FranjaEnEdicion[]>(() =>
    inicial.tarifas.map(({ precio, ...tarifa }) => ({ ...tarifa, clave: crypto.randomUUID(), soles: aSoles(precio) })),
  );
  const [feriado, setFeriado] = useState(inicial.precioFeriado === null ? "" : aSoles(inicial.precioFeriado));
  const [destinos, setDestinos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  function cambiar(clave: string, cambio: Partial<FranjaEnEdicion>) {
    guardar.reset();
    setFranjas((actuales) => actuales.map((franja) => (franja.clave === clave ? { ...franja, ...cambio } : franja)));
  }

  function alternarDia(franja: FranjaEnEdicion, dia: DiaSemana) {
    const dias = franja.dias.includes(dia) ? franja.dias.filter((actual) => actual !== dia) : [...franja.dias, dia].sort();
    cambiar(franja.clave, { dias });
  }

  function enviar() {
    const datos = {
      tarifas: franjas.map(({ dias, desde, hasta, soles }) => ({ dias, desde, hasta, precio: aCentimos(soles) })),
      precioFeriado: feriado.trim() === "" ? null : aCentimos(feriado),
    };
    const resultado = esquemaTarifasCancha.safeParse(datos);

    if (!resultado.success) {
      const [problema] = resultado.error.issues;
      const fila = typeof problema?.path[1] === "number" ? `Franja ${problema.path[1] + 1}: ` : "";
      setError(`${fila}${problema?.message ?? "Revisa las tarifas."}`);
      return;
    }

    setError(null);
    guardar.mutate(resultado.data);
  }

  return (
    <div className="space-y-4">
      {(error ?? guardar.error) && <Aviso tono="error" titulo={error ?? guardar.error?.message ?? ""} />}
      {guardar.isSuccess && <Aviso tono="exito" titulo={`Tarifas de ${cancha.nombre} guardadas`} />}
      {copiar.isSuccess && <Aviso tono="exito" titulo="Tarifas copiadas" />}

      {franjas.length === 0 ? (
        <p className="rounded-control border border-dashed border-borde-fuerte p-4 text-sm text-texto-suave">
          Esta cancha aún no tiene precios. Agrega una franja, por ejemplo de 08:00 a 18:00 todos los días.
        </p>
      ) : (
        <ol className="space-y-3">
          {franjas.map((franja, indice) => (
            <li key={franja.clave} className="rounded-control border border-borde p-3">
              <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <legend className="sr-only">Franja {indice + 1}</legend>
                <div className="flex gap-1" role="group" aria-label={`Días de la franja ${indice + 1}`}>
                  {DIAS.map((dia) => (
                    <button
                      key={dia}
                      type="button"
                      aria-pressed={franja.dias.includes(dia)}
                      aria-label={DIAS_SEMANA[dia]}
                      title={DIAS_SEMANA[dia]}
                      onClick={() => alternarDia(franja, dia)}
                      className={cn(
                        "grid size-8 place-items-center rounded-full text-xs font-semibold transition-colors",
                        franja.dias.includes(dia) ? "bg-marca text-white" : "border border-borde-fuerte text-texto-suave hover:text-texto",
                      )}
                    >
                      {INICIAL[dia]}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-sm text-texto-suave">
                  <SelectorHora aria-label={`Inicio de la franja ${indice + 1}`} valor={franja.desde} alCambiar={(desde) => cambiar(franja.clave, { desde })} />
                  <span aria-hidden="true">a</span>
                  <SelectorHora aria-label={`Fin de la franja ${indice + 1}`} valor={franja.hasta} hastaMedianoche alCambiar={(hasta) => cambiar(franja.clave, { hasta })} />
                </div>
                <label className="flex items-center gap-2 text-sm text-texto-suave">
                  <span>S/</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={1}
                    step={0.5}
                    value={franja.soles}
                    onChange={(evento) => cambiar(franja.clave, { soles: evento.currentTarget.value })}
                    aria-label={`Precio de la franja ${indice + 1}, en soles`}
                    placeholder="60.00"
                    className="h-9 w-24 rounded-control border border-borde-fuerte bg-superficie px-2 text-sm text-texto tabular-nums"
                  />
                </label>
                <Boton
                  variante="fantasma"
                  tamano="sm"
                  className="ml-auto px-2 text-error hover:bg-error-suave hover:text-error"
                  aria-label={`Quitar la franja ${indice + 1}`}
                  onClick={() => setFranjas((actuales) => actuales.filter((actual) => actual.clave !== franja.clave))}
                >
                  <Trash2 />
                </Boton>
              </fieldset>
            </li>
          ))}
        </ol>
      )}

      <Boton variante="secundario" tamano="sm" onClick={() => setFranjas((actuales) => [...actuales, nuevaFranja(actuales)])}>
        <Plus />
        Agregar franja
      </Boton>

      <label className="flex flex-wrap items-center gap-2 border-t border-borde pt-4 text-sm text-texto">
        <span className="font-medium">Precio en feriados (opcional)</span>
        <span className="text-texto-suave">S/</span>
        <input
          type="number"
          inputMode="decimal"
          min={1}
          step={0.5}
          value={feriado}
          onChange={(evento) => setFeriado(evento.currentTarget.value)}
          placeholder="Igual que un día normal"
          className="h-9 w-44 rounded-control border border-borde-fuerte bg-superficie px-2 text-sm tabular-nums"
        />
      </label>

      <div className="flex flex-wrap justify-between gap-2">
        {otras.length > 0 ? (
          <Dialogo
            titulo={`Copiar las tarifas de ${cancha.nombre}`}
            descripcion="Las canchas elegidas tendrán las mismas franjas y el mismo precio de feriado. Guarda antes los cambios de esta cancha."
            disparador={
              <Boton variante="secundario" tamano="sm">
                <Copy />
                Copiar a otras canchas
              </Boton>
            }
          >
            <div className="space-y-4">
              <div className="space-y-2">
                {otras.map((otra) => (
                  <Casilla
                    key={otra.id}
                    checked={destinos.includes(otra.id)}
                    onChange={(evento) => {
                      const marcado = evento.currentTarget.checked;
                      setDestinos((actuales) => (marcado ? [...actuales, otra.id] : actuales.filter((id) => id !== otra.id)));
                    }}
                  >
                    {otra.nombre}
                  </Casilla>
                ))}
              </div>
              {copiar.error && <Aviso tono="error" titulo={copiar.error.message} />}
              <div className="flex justify-end gap-2">
                <CerrarDialogo asChild>
                  <Boton variante="secundario">Cancelar</Boton>
                </CerrarDialogo>
                <CerrarDialogo asChild>
                  <Boton disabled={destinos.length === 0} onClick={() => copiar.mutate(destinos, { onSuccess: () => setDestinos([]) })}>
                    Copiar
                  </Boton>
                </CerrarDialogo>
              </div>
            </div>
          </Dialogo>
        ) : (
          <span />
        )}
        <Boton cargando={guardar.isPending} onClick={enviar}>
          Guardar tarifas
        </Boton>
      </div>
    </div>
  );
}

export function SeccionTarifas({ canchas }: { canchas: Cancha[] }) {
  const disponibles = canchas.filter((cancha) => cancha.estado !== "inactiva");
  const [elegida, setElegida] = useState(disponibles[0]?.id);
  const cancha = disponibles.find((actual) => actual.id === elegida) ?? disponibles[0];
  const { data: tarifas, error } = useTarifas(cancha?.id);

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Tarifas por cancha" descripcion="Precio de cada turno según el día y la hora. Las franjas de un mismo día no pueden cruzarse." />
      <CuerpoTarjeta className="space-y-4">
        {!cancha ? (
          <EstadoVacio
            icono={LandPlot}
            titulo="Aún no tienes canchas activas"
            descripcion="Crea tus canchas para ponerles precio."
            accion={
              <Boton comoHijo variante="secundario" tamano="sm">
                <Link href="/panel/canchas">Ir a Canchas y plano</Link>
              </Boton>
            }
          />
        ) : (
          <>
            <Selector
              etiqueta="Cancha"
              className="max-w-xs"
              valor={cancha.id}
              alCambiar={setElegida}
              opciones={disponibles.map(({ id, nombre }) => ({ valor: id, nombre }))}
            />
            {error && <Aviso tono="error" titulo={error.message} />}
            {!tarifas && !error && <Esqueleto className="h-32" />}
            {tarifas && (
              <EditorTarifas key={cancha.id} cancha={cancha} otras={disponibles.filter((otra) => otra.id !== cancha.id)} inicial={tarifas} />
            )}
          </>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
