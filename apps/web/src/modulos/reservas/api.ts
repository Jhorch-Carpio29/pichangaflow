"use client";

import { useCallback } from "react";
import { esquemaReserva, type AvisoEnVivo, type NuevaReserva } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";
import { useEnVivo } from "@/lib/en-vivo";

const claveReserva = (id: string) => ["reserva", id];

export function useSepararReserva() {
  return useMutation({
    mutationFn: (pedido: NuevaReserva) => pedirApi("/api/reservas", { metodo: "POST", cuerpo: pedido, esquema: esquemaReserva }),
  });
}

/** Una reserva, que se recarga sola cuando el cajero la confirma o cuando vence. */
export function useReserva(id: string) {
  const cliente = useQueryClient();

  const alAvisar = useCallback(
    (aviso: AvisoEnVivo) => {
      if (aviso.tipo === "reserva" && aviso.reservaId === id) void cliente.invalidateQueries({ queryKey: claveReserva(id) });
    },
    [cliente, id],
  );
  const alReconectar = useCallback(() => void cliente.invalidateQueries({ queryKey: claveReserva(id) }), [cliente, id]);

  useEnVivo(alAvisar, alReconectar);

  return useQuery({ queryKey: claveReserva(id), queryFn: () => pedirApi(`/api/reservas/${id}`, { esquema: esquemaReserva }) });
}

type DatosCaptura = { archivo: Blob; medio: "yape" | "plin"; operacion: string };

export function useSubirCaptura(id: string) {
  const cliente = useQueryClient();

  return useMutation({
    mutationFn: ({ archivo, medio, operacion }: DatosCaptura) => {
      const parametros = new URLSearchParams({ medio });
      if (operacion.trim()) parametros.set("operacion", operacion.trim());
      return pedirApi(`/api/reservas/${id}/captura?${parametros}`, { metodo: "PUT", archivo, esquema: esquemaReserva });
    },
    onSuccess: (reserva) => cliente.setQueryData(claveReserva(id), reserva),
  });
}
