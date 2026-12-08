"use client";

import { esquemaAgenda, esquemaPagosPorVerificar, esquemaReserva, type AvisoEnVivo } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";
import { useRecargarConAvisos } from "@/lib/en-vivo";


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
export function useAgenda(fecha: string, buscar = "") {
  useRecargarConAvisos(CLAVES_AGENDA, esAvisoDeReservas);
  const texto = buscar.trim();
  return useQuery({
    queryKey: ["agenda", fecha, texto],
    queryFn: () => pedirApi(`/api/agenda?${new URLSearchParams(texto ? { fecha, buscar: texto } : { fecha })}`, { esquema: esquemaAgenda }),
    placeholderData: (anterior) => anterior,
  });
}

/** Marca que el cliente no llegó (15 minutos después del inicio). */
export function useMarcarInasistencia() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => pedirApi(`/api/reservas/${id}/inasistencia`, { metodo: "POST", esquema: esquemaReserva }),
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVES_AGENDA }),
  });
}
