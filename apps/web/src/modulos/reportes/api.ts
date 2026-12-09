"use client";

import {
  esquemaPaginaAuditoria,
  esquemaPaginaClientes,
  esquemaRankings,
  esquemaReporteIngresos,
  esquemaReporteOcupacion,
  esquemaResumenDia,
  type AvisoEnVivo,
  type FiltrosAuditoria,
  type FiltrosClientes,
  type FiltrosReporte,
} from "@pichangaflow/shared";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { pedirApi } from "@/lib/api";
import { useEnVivo } from "@/lib/en-vivo";

const HOY = "reportes-hoy";
/** Lo que mueve el dashboard: reservas, pagos, caja, tienda, eventos y cochera. */
const MUEVEN_EL_DIA = new Set<AvisoEnVivo["tipo"]>(["reserva", "pagos", "caja", "stock", "eventos", "cochera", "disponibilidad"]);
/** En hora punta llegan muchos avisos: se recarga como mucho una vez por segundo. */
const ESPERA_RECARGA_MS = 1_000;

const consulta = (filtros: Record<string, string | number | undefined>) => {
  const parametros = new URLSearchParams();
  for (const [clave, valor] of Object.entries(filtros)) if (valor !== undefined && valor !== "") parametros.set(clave, String(valor));
  return parametros.toString();
};

/** El dashboard de hoy, al día con lo que hace el personal sin recargar (FR-002). */
export function useResumenDia() {
  const cliente = useQueryClient();
  const pendiente = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recargar = useCallback(() => void cliente.invalidateQueries({ queryKey: [HOY] }), [cliente]);
  const alAvisar = useCallback(
    (aviso: AvisoEnVivo) => {
      if (!MUEVEN_EL_DIA.has(aviso.tipo) || pendiente.current) return;
      pendiente.current = setTimeout(() => {
        pendiente.current = null;
        recargar();
      }, ESPERA_RECARGA_MS);
    },
    [recargar],
  );
  useEffect(() => () => clearTimeout(pendiente.current ?? undefined), []);
  useEnVivo(alAvisar, recargar);
  return useQuery({ queryKey: [HOY], queryFn: () => pedirApi("/api/reportes/hoy", { esquema: esquemaResumenDia }) });
}

export function useIngresos(filtros: FiltrosReporte) {
  return useQuery({ queryKey: ["reportes-ingresos", filtros], queryFn: () => pedirApi(`/api/reportes/ingresos?${consulta(filtros)}`, { esquema: esquemaReporteIngresos }), placeholderData: keepPreviousData });
}

export function useOcupacion(filtros: FiltrosReporte) {
  const { desde, hasta, canchaId } = filtros;
  return useQuery({
    queryKey: ["reportes-ocupacion", { desde, hasta, canchaId }],
    queryFn: () => pedirApi(`/api/reportes/ocupacion?${consulta({ desde, hasta, canchaId })}`, { esquema: esquemaReporteOcupacion }),
    placeholderData: keepPreviousData,
  });
}

export function useRankings(filtros: FiltrosReporte) {
  return useQuery({ queryKey: ["reportes-rankings", filtros], queryFn: () => pedirApi(`/api/reportes/rankings?${consulta(filtros)}`, { esquema: esquemaRankings }), placeholderData: keepPreviousData });
}

export function useClientes(filtros: FiltrosClientes) {
  return useQuery({ queryKey: ["reportes-clientes", filtros], queryFn: () => pedirApi(`/api/reportes/clientes?${consulta(filtros)}`, { esquema: esquemaPaginaClientes }), placeholderData: keepPreviousData });
}

/** La auditoría por páginas: "Ver más" pide las anteriores al último registro visto. */
export function useAuditoria(filtros: Omit<FiltrosAuditoria, "antesDe">) {
  return useInfiniteQuery({
    queryKey: ["auditoria", filtros],
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) => pedirApi(`/api/auditoria?${consulta({ ...filtros, antesDe: pageParam })}`, { esquema: esquemaPaginaAuditoria }),
    getNextPageParam: (pagina) => (pagina.hayMas ? pagina.filas.at(-1)?.id : undefined),
  });
}

export { consulta };
