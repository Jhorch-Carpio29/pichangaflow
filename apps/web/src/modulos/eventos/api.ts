"use client";

import {
  esquemaChoque,
  esquemaCobroEvento,
  esquemaDetalleEvento,
  esquemaEventoCancelado,
  esquemaEvento,
  esquemaEventos,
  esquemaTarifasEventos,
  type AjusteTotal,
  type CancelacionEvento,
  type ConsultaChoques,
  type PagoEventoNuevo,
  type AvisoEnVivo,
  type EstadoEvento,
  type NuevoEvento,
  type RechazoEvento,
  type SolicitudEvento,
} from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { pedirApi } from "@/lib/api";
import { useRecargarConAvisos } from "@/lib/en-vivo";

const EVENTOS = "eventos";
const DETALLE = "evento";
const TARIFAS = "eventos-tarifas";
const MIS_EVENTOS = "mis-eventos";

const CLAVES_EVENTOS = [EVENTOS, DETALLE] as const;
const esAvisoDeEventos = (aviso: AvisoEnVivo) => aviso.tipo === "eventos";

function useRecargar(...claves: string[]) {
  const cliente = useQueryClient();
  return () => [...CLAVES_EVENTOS, ...claves].forEach((clave) => void cliente.invalidateQueries({ queryKey: [clave] }));
}

/** Tarifas por día de las canchas y del complejo: públicas, las usa quien arma su pedido. */
export function useTarifasEventos() {
  return useQuery({ queryKey: [TARIFAS], queryFn: () => pedirApi("/api/publico/eventos/tarifas", { esquema: esquemaTarifasEventos }) });
}

export function useFijarTarifaCancha() {
  const recargar = useRecargar(TARIFAS);
  return useMutation({
    mutationFn: ({ id, tarifaDia }: { id: string; tarifaDia: number | null }) => pedirApi(`/api/canchas/${id}/tarifa-dia`, { metodo: "PUT", cuerpo: { tarifaDia } }),
    onSuccess: recargar,
  });
}

export function useFijarTarifaComplejo() {
  const recargar = useRecargar(TARIFAS);
  return useMutation({
    mutationFn: (tarifaDia: number | null) => pedirApi("/api/eventos/tarifa-complejo", { metodo: "PUT", cuerpo: { tarifaDia } }),
    onSuccess: recargar,
  });
}

export function useSolicitarEvento() {
  return useMutation({ mutationFn: (solicitud: SolicitudEvento) => pedirApi("/api/eventos/solicitudes", { metodo: "POST", cuerpo: solicitud, esquema: esquemaEvento }) });
}

export function useRegistrarEvento() {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: (evento: NuevoEvento) => pedirApi("/api/eventos", { metodo: "POST", cuerpo: evento, esquema: esquemaEvento }),
    onSuccess: recargar,
  });
}

/** Eventos por estado y mes, al día con lo que cambie en otras pantallas (en vivo). */
export function useEventos(filtro: { estado?: EstadoEvento; mes?: string }) {
  useRecargarConAvisos(CLAVES_EVENTOS, esAvisoDeEventos);
  const consulta = new URLSearchParams(Object.entries(filtro).filter((par): par is [string, string] => Boolean(par[1]))).toString();
  return useQuery({
    queryKey: [EVENTOS, filtro.estado ?? "", filtro.mes ?? ""],
    queryFn: () => pedirApi(`/api/eventos${consulta ? `?${consulta}` : ""}`, { esquema: esquemaEventos }),
    placeholderData: (anteriores) => anteriores,
  });
}

export function useDetalleEvento(id: string | null) {
  useRecargarConAvisos(CLAVES_EVENTOS, esAvisoDeEventos);
  return useQuery({ queryKey: [DETALLE, id], queryFn: () => pedirApi(`/api/eventos/${id}`, { esquema: esquemaDetalleEvento }), enabled: Boolean(id) });
}

export function useAjustarTotal(id: string) {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: (ajuste: AjusteTotal) => pedirApi(`/api/eventos/${id}/total`, { metodo: "PUT", cuerpo: ajuste, esquema: esquemaEvento }),
    onSuccess: recargar,
  });
}

/** Aprobar aparta los días: la disponibilidad se recarga sola por el aviso en vivo. */
export function useAprobarEvento(id: string) {
  const recargar = useRecargar();
  return useMutation({ mutationFn: () => pedirApi(`/api/eventos/${id}/aprobar`, { metodo: "POST", esquema: esquemaEvento }), onSuccess: recargar });
}

export function useRechazarEvento(id: string) {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (rechazo: RechazoEvento) => pedirApi(`/api/eventos/${id}/rechazar`, { metodo: "POST", cuerpo: rechazo, esquema: esquemaEvento }), onSuccess: recargar });
}

/** Cobra el adelanto o el saldo en el turno de quien cobra: el evento y la caja se ponen al día. */
export function useCobrarEvento(id: string) {
  const recargar = useRecargar("caja-turno", "caja-movimientos");
  return useMutation({
    mutationFn: (pago: PagoEventoNuevo) => pedirApi(`/api/eventos/${id}/pagos`, { metodo: "POST", cuerpo: pago, esquema: esquemaCobroEvento }),
    onSuccess: recargar,
  });
}

export function useCancelarEvento(id: string) {
  const recargar = useRecargar("caja-devoluciones");
  return useMutation({
    mutationFn: (cancelacion: CancelacionEvento) => pedirApi(`/api/eventos/${id}/cancelar`, { metodo: "POST", cuerpo: cancelacion, esquema: esquemaEventoCancelado }),
    onSuccess: recargar,
  });
}

/** Los eventos del cliente, al día con cada cambio (en vivo). */
export function useMisEventos(habilitado = true) {
  useRecargarConAvisos([MIS_EVENTOS], esAvisoDeEventos);
  return useQuery({ queryKey: [MIS_EVENTOS], queryFn: () => pedirApi("/api/mis-eventos", { esquema: esquemaEventos }), enabled: habilitado });
}

/** Lo que ya ocupa esos días y espacios: se revisa mientras se arma el pedido, antes de enviarlo. */
export function useChoquesPrevios(consulta: ConsultaChoques | null) {
  useRecargarConAvisos(["eventos-choques"], (aviso) => aviso.tipo === "eventos" || aviso.tipo === "disponibilidad" || aviso.tipo === "reserva");
  return useQuery({
    queryKey: ["eventos-choques", consulta],
    queryFn: () => pedirApi("/api/eventos/choques", { metodo: "POST", cuerpo: consulta, esquema: z.array(esquemaChoque) }),
    enabled: consulta !== null,
    placeholderData: (anterior) => anterior,
  });
}
