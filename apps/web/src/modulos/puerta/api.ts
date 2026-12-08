"use client";

import { esquemaPuerta, esquemaResultadoIngreso, type AvisoEnVivo, type ValidacionEntrada } from "@pichangaflow/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";
import { useRecargarConAvisos } from "@/lib/en-vivo";

const PUERTA = ["puerta"] as const;
const leImporta = (aviso: AvisoEnVivo) => aviso.tipo === "aforo" || aviso.tipo === "eventos";

/** El concierto de hoy con su aforo, al día con cada entrada que pasa por cualquier puerta. */
export function usePuerta() {
  useRecargarConAvisos(PUERTA, leImporta);
  return useQuery({ queryKey: PUERTA, queryFn: () => pedirApi("/api/puerta", { esquema: esquemaPuerta }) });
}

export function useValidarEntrada() {
  return useMutation({ mutationFn: (datos: ValidacionEntrada) => pedirApi("/api/puerta/validar", { metodo: "POST", cuerpo: datos, esquema: esquemaResultadoIngreso }) });
}
