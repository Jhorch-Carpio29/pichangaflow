"use client";

import { useState, type ComponentProps } from "react";
import { Pencil, Power, Wrench } from "lucide-react";
import { DEPORTES, ESTADOS_CANCHA, SUPERFICIES, type Cancha, type EstadoCancha } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { CerrarDialogo, Dialogo } from "@/components/ui/dialogo";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Tarjeta } from "@/components/ui/tarjeta";
import { cn } from "@/lib/cn";
import { useCambiarEstadoCancha } from "./api";
import { FormularioCancha } from "./formulario-cancha";

const TONO: Record<EstadoCancha, ComponentProps<typeof Etiqueta>["tono"]> = { activa: "exito", mantenimiento: "aviso", inactiva: "neutro" };

function Detalles({ cancha }: { cancha: Cancha }) {
  const partes = [DEPORTES[cancha.deporte], SUPERFICIES[cancha.superficie], cancha.techada ? "Techada" : "Al aire libre", `${cancha.capacidad} jugadores`];
  return <p className="text-sm text-texto-suave">{partes.join(" · ")}</p>;
}

function AccionesDeEstado({ cancha }: { cancha: Cancha }) {
  const cambiar = useCambiarEstadoCancha(cancha.id);

  return (
    <>
      {cancha.estado === "activa" && (
        <Boton variante="fantasma" tamano="sm" cargando={cambiar.isPending} onClick={() => cambiar.mutate("mantenimiento")}>
          {!cambiar.isPending && <Wrench />}
          Mantenimiento
        </Boton>
      )}
      {cancha.estado !== "activa" && (
        <Boton variante="fantasma" tamano="sm" cargando={cambiar.isPending} onClick={() => cambiar.mutate("activa")}>
          {!cambiar.isPending && <Power />}
          {cancha.estado === "inactiva" ? "Reactivar" : "Activar"}
        </Boton>
      )}
      {cancha.estado !== "inactiva" && (
        <Dialogo
          titulo={`Desactivar ${cancha.nombre}`}
          descripcion="Dejará de verse en tu página y en el plano, y liberará un cupo de tu plan. Podrás reactivarla cuando quieras."
          disparador={
            <Boton variante="fantasma" tamano="sm" className="text-error hover:bg-error-suave hover:text-error">
              Desactivar
            </Boton>
          }
        >
          <div className="flex justify-end gap-2">
            <CerrarDialogo asChild>
              <Boton variante="secundario">Cancelar</Boton>
            </CerrarDialogo>
            <CerrarDialogo asChild>
              <Boton variante="peligro" onClick={() => cambiar.mutate("inactiva")}>
                Desactivar
              </Boton>
            </CerrarDialogo>
          </div>
        </Dialogo>
      )}
      {cambiar.error && <Aviso tono="error" titulo={cambiar.error.message} className="w-full" />}
    </>
  );
}

export function TarjetaCancha({ cancha }: { cancha: Cancha }) {
  const [editando, setEditando] = useState(false);
  const portada = cancha.fotos[0];

  return (
    <Tarjeta className={cn("flex w-full flex-col overflow-hidden", cancha.estado === "inactiva" && "opacity-75")}>
      <div className="relative aspect-[5/2] bg-marca-suave">
        {portada ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={portada.url} alt={`Foto de ${cancha.nombre}`} loading="lazy" className="size-full object-cover" />
        ) : (
          <svg viewBox="0 0 200 80" className="size-full" aria-hidden="true">
            <rect x="55" y="12" width="90" height="56" rx="4" fill={cancha.estado === "activa" ? "var(--marca)" : "#8a9690"} opacity="0.9" />
            <g fill="none" stroke="white" strokeOpacity="0.7" strokeWidth="1.4">
              <rect x="60" y="17" width="80" height="46" rx="2" />
              <line x1="100" y1="17" x2="100" y2="63" />
              <circle cx="100" cy="40" r="7" />
            </g>
          </svg>
        )}
        <Etiqueta tono={TONO[cancha.estado]} className="absolute top-2 left-2 shadow-tarjeta">
          {ESTADOS_CANCHA[cancha.estado]}
        </Etiqueta>
      </div>

      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="truncate text-base font-semibold text-texto">{cancha.nombre}</h3>
        <Detalles cancha={cancha} />
      </div>

      <div className="flex flex-wrap items-center gap-x-1 gap-y-2 border-t border-borde p-2">
        <Dialogo
          titulo={`Editar ${cancha.nombre}`}
          ancho="lg"
          abierto={editando}
          alCambiarAbierto={setEditando}
          disparador={
            <Boton variante="fantasma" tamano="sm">
              <Pencil />
              Editar
            </Boton>
          }
        >
          <FormularioCancha cancha={cancha} alTerminar={() => setEditando(false)} />
        </Dialogo>
        <AccionesDeEstado cancha={cancha} />
      </div>
    </Tarjeta>
  );
}
