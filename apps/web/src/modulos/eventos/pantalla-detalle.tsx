"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, X } from "lucide-react";
import { formatearSoles } from "@pichangaflow/shared";
import { AreaTexto } from "@/components/ui/area-texto";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useAprobarEvento, useDetalleEvento, useRechazarEvento } from "./api";
import { Choques, TarjetaEvento } from "./lista-eventos";

const formatoPlazo = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

function Rechazar({ id }: { id: string }) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const rechazar = useRechazarEvento(id);

  return (
    <Dialogo
      titulo="Rechazar solicitud"
      descripcion="El cliente recibirá el motivo por correo."
      abierto={abierto}
      alCambiarAbierto={(valor) => (setAbierto(valor), rechazar.reset())}
      disparador={
        <Boton variante="secundario">
          <X />
          Rechazar
        </Boton>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          rechazar.mutate({ motivo }, { onSuccess: () => setAbierto(false) });
        }}
      >
        <AreaTexto etiqueta="Motivo" name="motivo" rows={3} value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} />
        {rechazar.error && <Aviso tono="error" titulo={rechazar.error.message} />}
        <Boton type="submit" variante="peligro" className="w-full" cargando={rechazar.isPending}>
          Rechazar solicitud
        </Boton>
      </form>
    </Dialogo>
  );
}

/** Un evento con sus choques: se aprueba solo cuando no queda ninguno (RF-EVE-05, RF-EVE-06). */
export function PantallaDetalleEvento({ id }: { id: string }) {
  const { data, error } = useDetalleEvento(id);
  const aprobar = useAprobarEvento(id);
  const evento = data?.evento;

  return (
    <div className="space-y-5">
      <Boton comoHijo variante="fantasma" tamano="sm">
        <Link href="/panel/eventos/solicitudes">
          <ArrowLeft />
          Solicitudes
        </Link>
      </Boton>
      {error && <Aviso tono="error" titulo={error.message} />}
      {!data && !error && <Esqueleto className="h-48" />}
      {data && evento && (
        <Tarjeta>
          <EncabezadoTarjeta titulo="Evento" descripcion={evento.estado === "solicitado" ? "Revisa los choques antes de aprobar: los días quedarán apartados para el cliente." : undefined} />
          <CuerpoTarjeta className="space-y-4">
            <ul>
              <TarjetaEvento evento={evento} conDetalle={false} />
            </ul>
            {evento.estado === "solicitado" && (
              <>
                {data.choques.length > 0 ? (
                  <Choques id={id} />
                ) : (
                  <Aviso tono="exito" titulo="Sin choques: los días están libres." />
                )}
                {data.choques.length > 0 && <p className="text-sm text-texto-suave">Reprograma o cancela esas reservas desde la agenda; esta lista se actualiza sola.</p>}
                {aprobar.error && <Aviso tono="error" titulo={aprobar.error.message} />}
                <div className="flex flex-wrap justify-end gap-2 border-t border-borde pt-4">
                  <Rechazar id={id} />
                  <Boton disabled={data.choques.length > 0} cargando={aprobar.isPending} onClick={() => aprobar.mutate()}>
                    <Check />
                    Aprobar evento
                  </Boton>
                </div>
              </>
            )}
            {evento.estado === "aprobado" && evento.adelanto !== null && (
              <Aviso tono="info" titulo={`Adelanto de ${formatearSoles(evento.adelanto)}`}>
                {evento.venceEn ? `Vence el ${formatoPlazo.format(new Date(evento.venceEn))}; si no se paga, los días se liberan.` : null}
              </Aviso>
            )}
            {evento.motivo && <Aviso tono="aviso" titulo="Motivo">{evento.motivo}</Aviso>}
          </CuerpoTarjeta>
        </Tarjeta>
      )}
    </div>
  );
}
