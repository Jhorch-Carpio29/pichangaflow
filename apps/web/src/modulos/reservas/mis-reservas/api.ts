"use client";

import { useCallback } from "react";
import { esquemaCancelacion, esquemaMisReservas, esquemaReserva, type AvisoEnVivo, type Reprogramacion } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";
import { useEnVivo } from "@/lib/en-vivo";

const CLAVE = ["mis-reservas"];
/** Cancelar o reprogramar se hace desde "Mis reservas" o desde la agenda del personal: las dos se ponen al día. */
const CAMBIAN = [CLAVE, ["agenda"]];

/** Mis reservas, al día cuando el cajero confirma un pago o una separación vence. */
export function useMisReservas() {
  const cliente = useQueryClient();
  const recargar = useCallback(() => void cliente.invalidateQueries({ queryKey: CLAVE }), [cliente]);
  const alAvisar = useCallback((aviso: AvisoEnVivo) => aviso.tipo === "reserva" && recargar(), [recargar]);
  useEnVivo(alAvisar, recargar);

  return useQuery({ queryKey: CLAVE, queryFn: () => pedirApi("/api/reservas/mias", { esquema: esquemaMisReservas }) });
}

export function useCancelarReserva() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => pedirApi(`/api/reservas/${id}/cancelar`, { metodo: "POST", esquema: esquemaCancelacion }),
    onSettled: () => CAMBIAN.forEach((queryKey) => void cliente.invalidateQueries({ queryKey })),
  });
}

export function useReprogramarReserva() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...pedido }: Reprogramacion & { id: string }) => pedirApi(`/api/reservas/${id}/reprogramar`, { metodo: "POST", cuerpo: pedido, esquema: esquemaReserva }),
    onSettled: () => CAMBIAN.forEach((queryKey) => void cliente.invalidateQueries({ queryKey })),
  });
}
