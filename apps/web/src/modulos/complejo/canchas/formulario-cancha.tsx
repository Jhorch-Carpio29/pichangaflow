"use client";

import { useState, type FormEvent } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { DEPORTES, esquemaDatosCancha, LIMITES_IMAGEN, SUPERFICIES, type Cancha } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Casilla } from "@/components/ui/casilla";
import { Selector } from "@/components/ui/selector";
import { BotonImagen } from "../boton-imagen";
import { useCrearCancha, useEditarCancha, useQuitarFotoCancha, useSubirFotoCancha } from "./api";

const opciones = (nombres: Record<string, string>) => Object.entries(nombres).map(([valor, nombre]) => ({ valor, nombre }));

type Errores = Record<string, string | undefined>;

type FormularioCanchaProps = {
  /** Sin cancha, el formulario crea una nueva. */
  cancha?: Cancha;
  alTerminar: () => void;
};

export function FormularioCancha({ cancha, alTerminar }: FormularioCanchaProps) {
  const crear = useCrearCancha();
  const editar = useEditarCancha(cancha?.id ?? "");
  const guardar = cancha ? editar : crear;
  const [deporte, setDeporte] = useState<string>(cancha?.deporte ?? "futbol");
  const [superficie, setSuperficie] = useState<string>(cancha?.superficie ?? "grass_sintetico");
  const [techada, setTechada] = useState(cancha?.techada ?? false);
  const [errores, setErrores] = useState<Errores>({});

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    const datos = Object.fromEntries(new FormData(evento.currentTarget));
    const resultado = esquemaDatosCancha.safeParse({ ...datos, deporte, superficie, techada });

    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [String(path[0]), message])));
      return;
    }

    setErrores({});
    if (cancha) editar.mutate(resultado.data, { onSuccess: alTerminar });
    else crear.mutate(resultado.data, { onSuccess: alTerminar });
  }

  return (
    <div className="space-y-6">
      <form onSubmit={enviar} noValidate className="space-y-4">
        {guardar.error && <Aviso tono="error" titulo={guardar.error.message} />}
        <Campo etiqueta="Nombre" name="nombre" defaultValue={cancha?.nombre} placeholder="Por ejemplo: Cancha 1" maxLength={40} error={errores.nombre} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Selector etiqueta="Deporte" valor={deporte} alCambiar={setDeporte} opciones={opciones(DEPORTES)} />
          <Selector etiqueta="Superficie" valor={superficie} alCambiar={setSuperficie} opciones={opciones(SUPERFICIES)} />
        </div>
        <div className="grid items-end gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="Capacidad (jugadores)"
            name="capacidad"
            type="number"
            inputMode="numeric"
            min={2}
            max={60}
            defaultValue={cancha?.capacidad ?? 14}
            error={errores.capacidad}
            required
          />
          <div className="pb-2.5">
            <Casilla checked={techada} onChange={(evento) => setTechada(evento.currentTarget.checked)}>
              Es techada
            </Casilla>
          </div>
        </div>
        <div className="flex justify-end">
          <Boton type="submit" cargando={guardar.isPending}>
            {cancha ? "Guardar cambios" : "Crear cancha"}
          </Boton>
        </div>
      </form>

      {cancha && <FotosDeCancha cancha={cancha} />}
    </div>
  );
}

function FotosDeCancha({ cancha }: { cancha: Cancha }) {
  const subir = useSubirFotoCancha(cancha.id);
  const quitar = useQuitarFotoCancha(cancha.id);
  const error = subir.error ?? quitar.error;
  const lleno = cancha.fotos.length >= LIMITES_IMAGEN.fotosCancha;

  return (
    <section className="space-y-3 border-t border-borde pt-5" aria-labelledby={`fotos-${cancha.id}`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 id={`fotos-${cancha.id}`} className="text-sm font-semibold text-texto">
            Fotos de la cancha
          </h3>
          <p className="text-xs text-texto-suave">
            {cancha.fotos.length} de {LIMITES_IMAGEN.fotosCancha}
          </p>
        </div>
        <BotonImagen alElegir={(archivo) => subir.mutate(archivo)} cargando={subir.isPending} disabled={lleno}>
          {!subir.isPending && <ImagePlus />}
          Agregar foto
        </BotonImagen>
      </div>
      {error && <Aviso tono="error" titulo={error.message} />}
      {cancha.fotos.length > 0 && (
        <ul className="grid grid-cols-2 gap-2">
          {cancha.fotos.map((foto, indice) => (
            <li key={foto.id} className="relative overflow-hidden rounded-control border border-borde">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={foto.url} alt={`Foto ${indice + 1} de ${cancha.nombre}`} loading="lazy" className="aspect-video w-full object-cover" />
              <Boton
                variante="secundario"
                tamano="sm"
                className="absolute top-1.5 right-1.5 px-2"
                aria-label={`Quitar la foto ${indice + 1}`}
                cargando={quitar.isPending && quitar.variables === foto.id}
                onClick={() => quitar.mutate(foto.id)}
              >
                <Trash2 />
              </Boton>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
