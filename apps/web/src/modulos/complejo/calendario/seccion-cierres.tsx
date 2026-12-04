"use client";

import { useState, type FormEvent } from "react";
import { CalendarX2, Trash2 } from "lucide-react";
import { esquemaCierre, type Cierre } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useAgregarCierre, useQuitarCierre } from "./api";
import { hoyEnLima, nombreDelDia } from "./fechas";

type Errores = Record<string, string | undefined>;

export function SeccionCierres({ anio, cierres }: { anio: number; cierres: Cierre[] }) {
  const agregar = useAgregarCierre();
  const quitar = useQuitarCierre();
  const [errores, setErrores] = useState<Errores>({});
  const [formulario, setFormulario] = useState(0);
  const error = agregar.error ?? quitar.error;

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const resultado = esquemaCierre.safeParse(Object.fromEntries(new FormData(evento.currentTarget)));

    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [String(path[0]), message])));
      return;
    }

    setErrores({});
    agregar.mutate(resultado.data, { onSuccess: () => setFormulario((actual) => actual + 1) });
  }

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Días cerrados" descripcion="Cierra el complejo un día completo por inventario, un evento privado u otro motivo." />
      <CuerpoTarjeta className="space-y-4">
        {error && <Aviso tono="error" titulo={error.message} />}

        <form key={formulario} onSubmit={enviar} noValidate className="grid gap-3 sm:grid-cols-[11rem_1fr_auto] sm:items-start">
          <Campo etiqueta="Fecha" name="fecha" type="date" min={hoyEnLima()} error={errores.fecha} required />
          <Campo etiqueta="Motivo" name="motivo" maxLength={120} placeholder="Por ejemplo: inventario anual" error={errores.motivo} required />
          <Boton type="submit" cargando={agregar.isPending} className="sm:mt-6.5">
            Cerrar ese día
          </Boton>
        </form>

        {cierres.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-texto-suave">
            <CalendarX2 className="size-4" aria-hidden="true" />
            No hay días cerrados en {anio}.
          </p>
        ) : (
          <ul className="divide-y divide-borde rounded-control border border-borde">
            {cierres.map((cierre) => (
              <li key={cierre.fecha} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-texto first-letter:uppercase">{nombreDelDia(cierre.fecha)}</p>
                  <p className="truncate text-xs text-texto-suave">{cierre.motivo}</p>
                </div>
                <Boton
                  variante="fantasma"
                  tamano="sm"
                  className="px-2 text-error hover:bg-error-suave hover:text-error"
                  aria-label={`Abrir otra vez el ${nombreDelDia(cierre.fecha)}`}
                  cargando={quitar.isPending && quitar.variables === cierre.fecha}
                  onClick={() => quitar.mutate(cierre.fecha)}
                >
                  <Trash2 />
                </Boton>
              </li>
            ))}
          </ul>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
