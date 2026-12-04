"use client";

import { esquemaBloqueo, esquemaCalendario, type NuevoBloqueo } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { pedirApi } from "@/lib/api";

/** Feriados, cierres y bloqueos cambian los turnos: se recargan juntos. */
function useRecargar() {
  const cliente = useQueryClient();
  return () => Promise.all([["calendario"], ["bloqueos"], ["turnos"]].map((queryKey) => cliente.invalidateQueries({ queryKey })));
}

export function useCalendario(anio: number) {
  return useQuery({ queryKey: ["calendario", anio], queryFn: () => pedirApi(`/api/calendario?anio=${anio}`, { esquema: esquemaCalendario }) });
}

export function useCambiarFeriado() {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: ({ fecha, abre }: { fecha: string; abre: boolean }) => pedirApi(`/api/feriados/${fecha}`, { metodo: "PUT", cuerpo: { abre } }),
    onSuccess: recargar,
  });
}

export function useAgregarCierre() {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (cierre: { fecha: string; motivo: string }) => pedirApi("/api/cierres", { metodo: "POST", cuerpo: cierre }), onSuccess: recargar });
}

export function useQuitarCierre() {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (fecha: string) => pedirApi(`/api/cierres/${fecha}`, { metodo: "DELETE" }), onSuccess: recargar });
}

export function useBloqueos(desde: string, hasta: string) {
  return useQuery({
    queryKey: ["bloqueos", desde, hasta],
    queryFn: () =>
      pedirApi(`/api/bloqueos?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`, { esquema: z.array(esquemaBloqueo) }),
  });
}

export function useCrearBloqueo() {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (bloqueo: NuevoBloqueo) => pedirApi("/api/bloqueos", { metodo: "POST", cuerpo: bloqueo }), onSuccess: recargar });
}

export function useQuitarBloqueo() {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (id: string) => pedirApi(`/api/bloqueos/${id}`, { metodo: "DELETE" }), onSuccess: recargar });
}
