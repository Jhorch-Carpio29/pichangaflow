"use client";

import {
  esquemaPagoSuscripcion,
  esquemaPaginaAuditoriaGlobal,
  esquemaPanelGlobal,
  esquemaPlan,
  esquemaSuscripcion,
  type DatosPlan,
  type FiltrosAuditoriaGlobal,
  type NuevoPagoSuscripcion,
} from "@pichangaflow/shared";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { pedirApi } from "@/lib/api";

export function usePanelGlobal() {
  return useQuery({ queryKey: ["panel-global"], queryFn: () => pedirApi("/api/plataforma/panel", { esquema: esquemaPanelGlobal }), refetchInterval: 60_000 });
}

export function useAuditoriaGlobal(filtros: Omit<FiltrosAuditoriaGlobal, "antesDe">) {
  return useInfiniteQuery({
    queryKey: ["auditoria-global", filtros],
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) => {
      const parametros = new URLSearchParams(Object.entries({ ...filtros, antesDe: pageParam }).filter((par): par is [string, string | number] => par[1] !== undefined).map(([clave, valor]) => [clave, String(valor)]));
      return pedirApi(`/api/plataforma/auditoria?${parametros}`, { esquema: esquemaPaginaAuditoriaGlobal });
    },
    getNextPageParam: (pagina) => pagina.siguiente ?? undefined,
    placeholderData: keepPreviousData,
  });
}

export function usePlanesCompletos() {
  return useQuery({ queryKey: ["planes"], queryFn: () => pedirApi("/api/planes", { esquema: z.array(esquemaPlan) }) });
}

export function useGuardarPlan() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id?: string; datos: DatosPlan }) => pedirApi(id ? `/api/planes/${id}` : "/api/planes", { metodo: id ? "PUT" : "POST", cuerpo: datos, esquema: esquemaPlan }),
    onSuccess: () => Promise.all([cliente.invalidateQueries({ queryKey: ["planes"] }), cliente.invalidateQueries({ queryKey: ["suscripciones"] })]),
  });
}

export function useSuscripciones() {
  return useQuery({ queryKey: ["suscripciones"], queryFn: () => pedirApi("/api/plataforma/suscripciones", { esquema: z.array(esquemaSuscripcion) }) });
}

export function usePagos(empresaId: string, activo: boolean) {
  return useQuery({
    queryKey: ["suscripciones", empresaId, "pagos"],
    queryFn: () => pedirApi(`/api/plataforma/suscripciones/${empresaId}/pagos`, { esquema: z.array(esquemaPagoSuscripcion) }),
    enabled: activo,
  });
}

export function useRegistrarPago(empresaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (pago: NuevoPagoSuscripcion) => pedirApi(`/api/plataforma/suscripciones/${empresaId}/pagos`, { metodo: "POST", cuerpo: pago, esquema: esquemaPagoSuscripcion }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["suscripciones"] }),
  });
}
