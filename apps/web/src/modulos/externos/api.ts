"use client";

import { esquemaClimaDelDia, esquemaContribuyente, esquemaPersonaConsultada, esRucValido } from "@pichangaflow/shared";
import { useQuery } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";

/** Lo consultado no cambia: no se vuelve a pedir en la misma visita ni se reintenta si no lo encuentran. */
const UNA_VEZ = { staleTime: Infinity, gcTime: 30 * 60 * 1000, retry: false } as const;

/** Nombre desde el DNI (RF-EXT-01). Solo consulta con 8 dígitos y si `activo`; `completo` pide la ficha del personal. */
export function useConsultaDni(numero: string, activo = true, completo = false) {
  return useQuery({
    queryKey: ["consulta-dni", numero, completo],
    queryFn: () => pedirApi(`/api/consultas/dni/${numero}${completo ? "?completo=si" : ""}`, { esquema: esquemaPersonaConsultada }),
    enabled: activo && /^[0-9]{8}$/.test(numero),
    ...UNA_VEZ,
  });
}

/** Razón social desde el RUC (RF-EXT-02). Solo consulta si el dígito verificador es correcto. */
export function useConsultaRuc(numero: string, activo = true) {
  return useQuery({
    queryKey: ["consulta-ruc", numero],
    queryFn: () => pedirApi(`/api/consultas/ruc/${numero}`, { esquema: esquemaContribuyente }),
    enabled: activo && esRucValido(numero),
    ...UNA_VEZ,
  });
}

/** Pronóstico por hora del día (RF-EXT-04). Se pide solo cuando hace falta (cancha al aire libre). */
export function useClima(fecha: string, activo: boolean) {
  return useQuery({
    queryKey: ["clima", fecha],
    queryFn: () => pedirApi(`/api/publico/clima?fecha=${fecha}`, { esquema: esquemaClimaDelDia }),
    enabled: activo,
    staleTime: 15 * 60 * 1000,
    retry: false,
  });
}
