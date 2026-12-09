"use client";

import { esquemaPaginaAvisos, esquemaSinLeer, leToca, type AvisoEnVivo } from "@pichangaflow/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { pedirApi } from "@/lib/api";
import { useEnVivo } from "@/lib/en-vivo";
import { useSesion } from "@/modulos/acceso/api";

const SIN_LEER = "avisos-sin-leer";
const LISTA = "avisos";

/** El contador de la campana. Solo recarga cuando el aviso en vivo es para esta persona o su rol (FR-004). */
export function useSinLeer() {
  const cliente = useQueryClient();
  const { data: sesion } = useSesion();
  const recargar = useCallback(() => {
    void cliente.invalidateQueries({ queryKey: [SIN_LEER] });
    void cliente.invalidateQueries({ queryKey: [LISTA] });
  }, [cliente]);
  const alAvisar = useCallback(
    (aviso: AvisoEnVivo) => {
      if (aviso.tipo === "avisos" && sesion && leToca(aviso.para, sesion.id, sesion.rol)) recargar();
    },
    [sesion, recargar],
  );
  useEnVivo(alAvisar, recargar);
  return useQuery({ queryKey: [SIN_LEER], queryFn: () => pedirApi("/api/avisos/sin-leer", { esquema: esquemaSinLeer }), enabled: Boolean(sesion) });
}

/** La lista se pide al abrir la campana, de 20 en 20 con "Ver más". */
export function useAvisos(abierta: boolean) {
  return useInfiniteQuery({
    queryKey: [LISTA],
    queryFn: ({ pageParam }) => pedirApi(`/api/avisos${pageParam ? `?antesDe=${pageParam}` : ""}`, { esquema: esquemaPaginaAvisos }),
    initialPageParam: 0,
    getNextPageParam: (pagina) => (pagina.hayMas ? pagina.avisos.at(-1)?.id : undefined),
    enabled: abierta,
  });
}

function useTrasLeer() {
  const cliente = useQueryClient();
  return () => {
    void cliente.invalidateQueries({ queryKey: [SIN_LEER] });
    void cliente.invalidateQueries({ queryKey: [LISTA] });
  };
}

export function useMarcarLeido() {
  const trasLeer = useTrasLeer();
  return useMutation({ mutationFn: (id: number) => pedirApi(`/api/avisos/${id}/leido`, { metodo: "POST" }), onSuccess: trasLeer });
}

export function useMarcarTodo() {
  const trasLeer = useTrasLeer();
  return useMutation({ mutationFn: () => pedirApi("/api/avisos/leidos", { metodo: "POST" }), onSuccess: trasLeer });
}
