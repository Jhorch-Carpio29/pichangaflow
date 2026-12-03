"use client";

import { ArrowLeft, ArrowRight, ImagePlus, Images, Trash2 } from "lucide-react";
import { LIMITES_IMAGEN, type FotoPublica } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { BotonImagen } from "../boton-imagen";
import { useOrdenarFotos, useQuitarFoto, useSubirFoto } from "./api";

const MAXIMO = LIMITES_IMAGEN.fotosComplejo;

/** Mueve un elemento una posición, sin cambiar la lista original. */
function mover(ids: string[], indice: number, paso: -1 | 1) {
  const copia = [...ids];
  const [elegido] = copia.splice(indice, 1);
  copia.splice(indice + paso, 0, elegido as string);
  return copia;
}

export function SeccionFotos({ fotos }: { fotos: FotoPublica[] }) {
  const subir = useSubirFoto();
  const quitar = useQuitarFoto();
  const ordenar = useOrdenarFotos();
  const error = subir.error ?? quitar.error ?? ordenar.error;
  const ids = fotos.map((foto) => foto.id);
  const ocupado = ordenar.isPending || quitar.isPending;

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Fotos"
        descripcion={`${fotos.length} de ${MAXIMO}. La primera es la portada de tu página.`}
        acciones={
          <BotonImagen variante="principal" alElegir={(archivo) => subir.mutate(archivo)} cargando={subir.isPending} disabled={fotos.length >= MAXIMO}>
            {!subir.isPending && <ImagePlus />}
            Agregar foto
          </BotonImagen>
        }
      />
      <CuerpoTarjeta className="space-y-4">
        {error && <Aviso tono="error" titulo={error.message} />}

        {fotos.length === 0 ? (
          <EstadoVacio
            icono={Images}
            titulo="Aún no hay fotos"
            descripcion="Sube fotos de tus canchas y de tus instalaciones. Las reducimos para que carguen rápido."
          />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {fotos.map((foto, indice) => (
              <li key={foto.id} className="group overflow-hidden rounded-control border border-borde bg-superficie-suave">
                <div className="relative aspect-video">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={foto.url} alt={`Foto ${indice + 1} del complejo`} loading="lazy" className="size-full object-cover" />
                  {indice === 0 && <span className="absolute top-2 left-2 rounded-full bg-marca px-2 py-0.5 text-xs font-medium text-white">Portada</span>}
                </div>
                <div className="flex items-center justify-between gap-1 p-1.5">
                  <div className="flex gap-1">
                    <Boton
                      variante="fantasma"
                      tamano="sm"
                      className="px-2"
                      aria-label={`Mover la foto ${indice + 1} antes`}
                      disabled={indice === 0 || ocupado}
                      onClick={() => ordenar.mutate(mover(ids, indice, -1))}
                    >
                      <ArrowLeft />
                    </Boton>
                    <Boton
                      variante="fantasma"
                      tamano="sm"
                      className="px-2"
                      aria-label={`Mover la foto ${indice + 1} después`}
                      disabled={indice === fotos.length - 1 || ocupado}
                      onClick={() => ordenar.mutate(mover(ids, indice, 1))}
                    >
                      <ArrowRight />
                    </Boton>
                  </div>
                  <Boton
                    variante="fantasma"
                    tamano="sm"
                    className="px-2 text-error hover:bg-error-suave hover:text-error"
                    aria-label={`Quitar la foto ${indice + 1}`}
                    disabled={ocupado}
                    onClick={() => quitar.mutate(foto.id)}
                  >
                    <Trash2 />
                  </Boton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
