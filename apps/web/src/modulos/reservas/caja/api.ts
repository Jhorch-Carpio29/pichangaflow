"use client";

import { useCallback } from "react";
import { esquemaAgenda, esquemaPagosPorVerificar, esquemaReserva, type AvisoEnVivo } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";
import { useEnVivo } from "../en-vivo";


/** Recarga lo que se pide cuando llega un aviso que le importa, y todo al reconectar. */
function useRecargarConAvisos(claves: readonly string[], leImporta: (aviso: AvisoEnVivo) => boolean) {
  const cliente = useQueryClient();
  const recargar = useCallback(() => claves.forEach((clave) => void cliente.invalidateQueries({ queryKey: [clave] })), [cliente, claves]);
  const alAvisar = useCallback((aviso: AvisoEnVivo) => leImporta(aviso) && recargar(), [leImporta, recargar]);
  useEnVivo(alAvisar, recargar);
}

const CLAVES_PAGOS = ["pagos-por-verificar"] as const;
const esAvisoDePagos = (aviso: AvisoEnVivo) => aviso.tipo === "pagos";

/** La lista de pagos por verificar: llega en vivo y se refresca cada minuto para contar el tiempo. */
export function usePagosPorVerificar() {
  useRecargarConAvisos(CLAVES_PAGOS, esAvisoDePagos);
  return useQuery({
    queryKey: CLAVES_PAGOS,
    queryFn: () => pedirApi("/api/pagos/por-verificar", { esquema: esquemaPagosPorVerificar }),
    refetchInterval: 60_000,
  });
}

export function useDecidirPago() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motivo }: { id: string; motivo?: string }) =>
      motivo === undefined
        ? pedirApi(`/api/pagos/${id}/confirmar`, { metodo: "POST", esquema: esquemaReserva })
        : pedirApi(`/api/pagos/${id}/rechazar`, { metodo: "POST", cuerpo: { motivo }, esquema: esquemaReserva }),
    // Si otro cajero ya lo decidió, la lista también debe ponerse al día.
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVES_PAGOS }),
  });
}

const CLAVES_AGENDA = ["agenda"] as const;
const esAvisoDeReservas = (aviso: AvisoEnVivo) => aviso.tipo === "reserva" || aviso.tipo === "disponibilidad";

/** Las reservas activas de un día, al día con cada cambio. */
export function useAgenda(fecha: string) {
  useRecargarConAvisos(CLAVES_AGENDA, esAvisoDeReservas);
  return useQuery({
    queryKey: ["agenda", fecha],
    queryFn: () => pedirApi(`/api/agenda?fecha=${fecha}`, { esquema: esquemaAgenda }),
    placeholderData: (anterior) => anterior,
  });
}
