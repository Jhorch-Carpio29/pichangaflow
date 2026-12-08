"use client";

import { Inbox } from "lucide-react";
import { Aviso } from "@/components/ui/aviso";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useEventos } from "./api";
import { TarjetaEvento } from "./lista-eventos";

/** Solicitudes de clientes por revisar, con sus choques a la vista (RF-EVE-05). */
export function PantallaSolicitudes() {
  const { data: solicitudes, error } = useEventos({ estado: "solicitado" });

  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Por revisar" descripcion="Pedidos de clientes que esperan tu revisión. Se actualizan en vivo." />
      <CuerpoTarjeta>
        {error && <Aviso tono="error" titulo={error.message} />}
        {!solicitudes && !error && <Esqueleto className="h-32" />}
        {solicitudes && solicitudes.length === 0 && <EstadoVacio icono={Inbox} titulo="Sin solicitudes" descripcion="Cuando un cliente pida un evento, aparecerá aquí." />}
        {solicitudes && solicitudes.length > 0 && (
          <ul className="space-y-3">
            {solicitudes.map((evento) => (
              <TarjetaEvento key={evento.id} evento={evento} conChoques />
            ))}
          </ul>
        )}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
