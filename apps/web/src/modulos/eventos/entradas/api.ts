"use client";

import { esquemaAforo, esquemaEntrada, esquemaEntradas, type AnulacionEntrada, type AvisoEnVivo, type NuevasEntradas } from "@pichangaflow/shared";
import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";
import { useRecargarConAvisos } from "@/lib/en-vivo";

const AFORO = "evento-aforo";
const ENTRADAS = "evento-entradas";
const CLAVES = [AFORO, ENTRADAS] as const;

function useRecargar() {
  const cliente = useQueryClient();
  return () => CLAVES.forEach((clave) => void cliente.invalidateQueries({ queryKey: [clave] }));
}

/** Generadas, usadas, anuladas y disponibles por tipo, al día con cada entrada que entra o se anula (FR-018). */
export function useAforo(eventoId: string) {
  const leImporta = useCallback((aviso: AvisoEnVivo) => aviso.tipo === "aforo" && aviso.eventoId === eventoId, [eventoId]);
  useRecargarConAvisos(CLAVES, leImporta);
  return useQuery({ queryKey: [AFORO, eventoId], queryFn: () => pedirApi(`/api/eventos/${eventoId}/aforo`, { esquema: esquemaAforo }) });
}

/** Las entradas con su código, para descargar o buscar una al anularla. */
export function useEntradas(eventoId: string, habilitado = true) {
  return useQuery({ queryKey: [ENTRADAS, eventoId], queryFn: () => pedirApi(`/api/eventos/${eventoId}/entradas`, { esquema: esquemaEntradas }), enabled: habilitado });
}

export function useGenerarEntradas(eventoId: string) {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (pedido: NuevasEntradas) => pedirApi(`/api/eventos/${eventoId}/entradas`, { metodo: "POST", cuerpo: pedido, esquema: esquemaAforo }), onSuccess: recargar });
}

export function useAnularEntrada() {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: ({ id, ...anulacion }: AnulacionEntrada & { id: string }) => pedirApi(`/api/entradas/${id}/anular`, { metodo: "POST", cuerpo: anulacion, esquema: esquemaEntrada }),
    onSuccess: recargar,
  });
}
