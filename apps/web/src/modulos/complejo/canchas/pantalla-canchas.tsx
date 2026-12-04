"use client";

import { useState } from "react";
import { LandPlot, Plus, RotateCcw } from "lucide-react";
import type { Cancha, Posicion } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useCanchas, useGuardarPlano } from "./api";
import { FormularioCancha } from "./formulario-cancha";
import { Plano } from "./plano";
import { TarjetaCancha } from "./tarjeta-cancha";

/** El plano se edita en memoria y se guarda de una vez con "Guardar plano". */
function SeccionPlano({ canchas }: { canchas: Cancha[] }) {
  const guardar = useGuardarPlano();
  const [movidas, setMovidas] = useState<Record<string, Posicion>>({});
  const enPlano = canchas.filter((cancha) => cancha.estado !== "inactiva").map((cancha) => ({ ...cancha, plano: movidas[cancha.id] ?? cancha.plano }));
  const hayCambios = Object.keys(movidas).length > 0;

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Plano del complejo"
        descripcion="Ubica cada cancha como está en tu terreno. Este plano será el mapa en vivo de las reservas."
        acciones={
          <div className="flex shrink-0 gap-2">
            {hayCambios && (
              <Boton variante="fantasma" tamano="sm" onClick={() => setMovidas({})}>
                <RotateCcw />
                Deshacer
              </Boton>
            )}
            <Boton
              tamano="sm"
              disabled={!hayCambios}
              cargando={guardar.isPending}
              onClick={() =>
                guardar.mutate(
                  Object.entries(movidas).map(([id, posicion]) => ({ id, ...posicion })),
                  { onSuccess: () => setMovidas({}) },
                )
              }
            >
              Guardar plano
            </Boton>
          </div>
        }
      />
      <CuerpoTarjeta className="space-y-3">
        {guardar.error && <Aviso tono="error" titulo={guardar.error.message} />}
        {guardar.isSuccess && !hayCambios && <Aviso tono="exito" titulo="Plano guardado" />}
        {/* En celular el plano conserva un tamaño cómodo y se desliza de lado. */}
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <Plano
            canchas={enPlano}
            className="min-w-[36rem]"
            alMover={(id, posicion) => setMovidas((actuales) => ({ ...actuales, [id]: posicion }))}
          />
        </div>
        <p className="text-xs text-texto-suave">
          Arrastra cada cancha a su lugar. Con el teclado: Tab para elegir una cancha, flechas para moverla (con Mayús, más rápido) y R para girarla.
        </p>
      </CuerpoTarjeta>
    </Tarjeta>
  );
}

/** "Canchas y plano" (RF-CFG-02 y RF-CFG-03). */
export function PantallaCanchas() {
  const { data, error } = useCanchas();
  const [creando, setCreando] = useState(false);

  if (error) return <Aviso tono="error" titulo={error.message} />;

  if (!data) {
    return (
      <div className="space-y-5" aria-busy="true">
        <Esqueleto className="h-80" />
        <Esqueleto className="h-48" />
      </div>
    );
  }

  const { canchas, maximo } = data;
  const enUso = canchas.filter((cancha) => cancha.estado !== "inactiva").length;
  const lleno = enUso >= maximo;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-texto-suave">
          Usas <span className="font-semibold text-texto">{enUso}</span> de {maximo} canchas de tu plan.
          {lleno && " Para agregar otra, desactiva una o mejora tu plan."}
        </p>
        <Dialogo
          titulo="Nueva cancha"
          descripcion="Aparecerá en el plano; luego la arrastras a su lugar."
          ancho="lg"
          abierto={creando}
          alCambiarAbierto={setCreando}
          disparador={
            <Boton disabled={lleno}>
              <Plus />
              Nueva cancha
            </Boton>
          }
        >
          <FormularioCancha alTerminar={() => setCreando(false)} />
        </Dialogo>
      </div>

      {canchas.length === 0 ? (
        <Tarjeta>
          <EstadoVacio icono={LandPlot} titulo="Aún no tienes canchas" descripcion="Crea tu primera cancha. Luego podrás ubicarla en el plano de tu complejo." />
        </Tarjeta>
      ) : (
        <>
          <SeccionPlano canchas={canchas} />
          <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" aria-label="Canchas del complejo">
            {canchas.map((cancha) => (
              <li key={cancha.id} className="flex">
                <TarjetaCancha cancha={cancha} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
