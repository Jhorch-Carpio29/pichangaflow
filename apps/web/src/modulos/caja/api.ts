"use client";

import {
  esquemaDetalleTurno,
  esquemaMovimientoCaja,
  esquemaMovimientosCaja,
  esquemaTurnoActual,
  esquemaTurnoCaja,
  esquemaTurnosCaja,
  type AvisoEnVivo,
  type CierreTurno,
  type NuevoMovimiento,
} from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";
import { useRecargarConAvisos } from "@/lib/en-vivo";

const TURNO = "caja-turno";
const MOVIMIENTOS = "caja-movimientos";
const TURNOS = "caja-turnos";
const TURNO_DETALLE = "caja-turno-detalle";

const CLAVES_CAJA = [TURNO, MOVIMIENTOS, TURNOS, TURNO_DETALLE] as const;
const esAvisoDeCaja = (aviso: AvisoEnVivo) => aviso.tipo === "caja";

/** Mi turno abierto (o `null`), al día con cada cobro o movimiento. */
export function useTurnoActual() {
  useRecargarConAvisos(CLAVES_CAJA, esAvisoDeCaja);
  return useQuery({ queryKey: [TURNO], queryFn: () => pedirApi("/api/caja/turno", { esquema: esquemaTurnoActual }), refetchInterval: 60_000 });
}

export function useMovimientosDelTurno(activo: boolean) {
  return useQuery({
    queryKey: [MOVIMIENTOS],
    queryFn: () => pedirApi("/api/caja/turno/movimientos", { esquema: esquemaMovimientosCaja }),
    enabled: activo,
  });
}

/** Cualquier cambio en la caja pone al día el turno, sus movimientos y los cierres. */
function useAlCambiarCaja() {
  const cliente = useQueryClient();
  return () => CLAVES_CAJA.forEach((clave) => void cliente.invalidateQueries({ queryKey: [clave] }));
}

export function useAbrirTurno() {
  const alCambiar = useAlCambiarCaja();
  return useMutation({
    mutationFn: (inicial: number) => pedirApi("/api/caja/turno", { metodo: "POST", cuerpo: { inicial }, esquema: esquemaTurnoCaja }),
    onSettled: alCambiar,
  });
}

export function useRegistrarMovimiento() {
  const alCambiar = useAlCambiarCaja();
  return useMutation({
    mutationFn: (movimiento: NuevoMovimiento) => pedirApi("/api/caja/turno/movimientos", { metodo: "POST", cuerpo: movimiento, esquema: esquemaMovimientoCaja }),
    onSettled: alCambiar,
  });
}

export function useCerrarTurno() {
  const alCambiar = useAlCambiarCaja();
  return useMutation({
    mutationFn: (cierre: CierreTurno) => pedirApi("/api/caja/turno/cerrar", { metodo: "POST", cuerpo: cierre, esquema: esquemaTurnoCaja }),
    onSettled: alCambiar,
  });
}

/** Turnos de un rango de días de Lima (`aaaa-mm-dd`): el admin ve todos; el cajero, los suyos. */
export function useTurnos(desde: string, hasta: string) {
  useRecargarConAvisos(CLAVES_CAJA, esAvisoDeCaja);
  const parametros = new URLSearchParams({ desde: `${desde}T00:00:00-05:00`, hasta: `${hasta}T23:59:59-05:00` });
  return useQuery({
    queryKey: [TURNOS, desde, hasta],
    queryFn: () => pedirApi(`/api/caja/turnos?${parametros}`, { esquema: esquemaTurnosCaja }),
    placeholderData: (anterior) => anterior,
  });
}

export function useDetalleTurno(id: string | null) {
  return useQuery({
    queryKey: [TURNO_DETALLE, id],
    queryFn: () => pedirApi(`/api/caja/turnos/${id}`, { esquema: esquemaDetalleTurno }),
    enabled: id !== null,
  });
}
