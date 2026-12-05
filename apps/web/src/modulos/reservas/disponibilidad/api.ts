"use client";

import { useCallback } from "react";
import { esquemaDisponibilidad, type AvisoEnVivo } from "@pichangaflow/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";
import { useEnVivo } from "@/lib/en-vivo";

/** Turnos de un día con su estado, y se recargan solos cuando alguien separa, paga o cancela. */
export function useDisponibilidad(fecha: string) {
  const cliente = useQueryClient();

  const alAvisar = useCallback(
    (aviso: AvisoEnVivo) => {
      if (aviso.tipo === "disponibilidad" && (!aviso.fecha || aviso.fecha === fecha)) void cliente.invalidateQueries({ queryKey: ["disponibilidad", fecha] });
    },
    [cliente, fecha],
  );
  const alReconectar = useCallback(() => void cliente.invalidateQueries({ queryKey: ["disponibilidad"] }), [cliente]);

  useEnVivo(alAvisar, alReconectar);

  return useQuery({
    queryKey: ["disponibilidad", fecha],
    queryFn: () => pedirApi(`/api/publico/disponibilidad?fecha=${fecha}`, { esquema: esquemaDisponibilidad }),
    placeholderData: (anterior) => anterior,
  });
}
