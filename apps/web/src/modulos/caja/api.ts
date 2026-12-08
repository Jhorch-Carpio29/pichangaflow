"use client";

import {
  esquemaDetalleTurno,
  esquemaDevolucion,
  esquemaDevoluciones,
  esquemaMovimientoCaja,
  esquemaMovimientosCaja,
  esquemaTurnoActual,
  esquemaTurnoCaja,
  esquemaTurnosCaja,
  esquemaVenta,
  type AvisoEnVivo,
  type CierreTurno,
  type DevolucionHecha,
  type NuevoMovimiento,
} from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { pedirApi } from "@/lib/api";
import { useRecargarConAvisos } from "@/lib/en-vivo";

const TURNO = "caja-turno";
const MOVIMIENTOS = "caja-movimientos";
const TURNOS = "caja-turnos";
const TURNO_DETALLE = "caja-turno-detalle";
const DEVOLUCIONES = "caja-devoluciones";
const VENTAS = "caja-ventas";

const CLAVES_CAJA = [TURNO, MOVIMIENTOS, TURNOS, TURNO_DETALLE, DEVOLUCIONES, VENTAS] as const;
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

/** Devoluciones pendientes: aparecen al instante cuando se cancela una reserva pagada a tiempo (FR-012). */
export function useDevolucionesPendientes() {
  useRecargarConAvisos(CLAVES_CAJA, esAvisoDeCaja);
  return useQuery({ queryKey: [DEVOLUCIONES], queryFn: () => pedirApi("/api/devoluciones?estado=pendiente", { esquema: esquemaDevoluciones }) });
}

export function useMarcarDevolucionHecha() {
  const alCambiar = useAlCambiarCaja();
  return useMutation({
    mutationFn: ({ id, ...datos }: DevolucionHecha & { id: string }) => pedirApi(`/api/devoluciones/${id}/hecha`, { metodo: "POST", cuerpo: datos, esquema: esquemaDevolucion }),
    onSettled: alCambiar,
  });
}

/** Las ventas de un turno, al día con cada venta o anulación. */
export function useVentasDelTurno(turnoId: string | null) {
  return useQuery({
    queryKey: [VENTAS, turnoId],
    queryFn: () => pedirApi(`/api/ventas?turno=${turnoId}`, { esquema: z.array(esquemaVenta) }),
    enabled: turnoId !== null,
  });
}

/** Solo el admin: la venta sale de lo esperado del turno y el stock vuelve (FR-020). */
export function useAnularVenta() {
  const alCambiar = useAlCambiarCaja();
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motivo }: { id: string; motivo: string }) => pedirApi(`/api/ventas/${id}/anular`, { metodo: "POST", cuerpo: { motivo }, esquema: esquemaVenta }),
    onSettled: () => {
      alCambiar();
      // El stock cambió: la tienda y el inventario de esta pantalla también.
      for (const clave of ["productos", "inventario", "inventario-historial"]) void cliente.invalidateQueries({ queryKey: [clave] });
    },
  });
}
