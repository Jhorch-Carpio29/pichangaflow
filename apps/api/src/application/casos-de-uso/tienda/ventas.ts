import type { AnulacionVenta, NuevaVenta, Venta } from "@pichangaflow/shared";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import type { VentaGuardada } from "../../puertos/tienda";
import { notificar } from "../avisos/avisos";
import { contarActividad } from "../plataforma/panel";
import { avisarStock, type ContextoTienda } from "./productos";

type Deps = Pick<Dependencias, "tiendaDe" | "cajaDe" | "sala" | "avisosDe" | "plataforma">;

export function aVenta({ id, total, medio, recibido, estado, motivoAnulacion, lineas, creadaEn }: VentaGuardada): Venta {
  // En efectivo sin monto recibido se pagó exacto: vuelto cero.
  const vuelto = medio === "efectivo" ? (recibido ?? total) - total : null;
  return { id, total, medio, recibido, vuelto, estado, motivoAnulacion, lineas, creadaEn: creadaEn.toISOString() };
}

/**
 * Cobra el carrito dentro del turno de quien vende (FR-017, FR-018). Repetir el cobro con el mismo id
 * devuelve la misma venta. Las demás cajas e inventarios ven el stock nuevo en vivo.
 */
export async function vender({ id, lineas, medio, recibido, operacion }: NuevaVenta, contexto: ContextoTienda, deps: Deps): Promise<Venta> {
  const resultado = await deps.tiendaDe(contexto.empresa).vender({
    id,
    lineas,
    medio,
    recibido: medio === "efectivo" ? (recibido ?? null) : null,
    numeroOperacion: medio === "efectivo" ? null : operacion || null,
    usuarioId: contexto.usuario.id,
  });

  if (resultado.nueva) {
    await avisarStock(contexto, deps);
    await deps.sala.avisar(contexto.empresa.id, { tipo: "caja" });
    await contarActividad(contexto.empresa, { ventas: resultado.venta.total }, deps);
    for (const { nombre, stock } of resultado.bajoMinimo) await notificar(contexto.empresa, { rol: "admin" }, "stock.bajo", { producto: nombre, stock }, deps);
  }
  return aVenta(resultado.venta);
}

/** Las ventas de un turno: el admin ve cualquiera; el cajero, solo las de su turno. Sin turno, el abierto de quien pide. */
export async function ventasDelTurno(turnoId: string | undefined, contexto: ContextoTienda, deps: Deps): Promise<Venta[]> {
  const caja = deps.cajaDe(contexto.empresa);
  const turno = turnoId ? (await caja.detalle(turnoId))?.turno : (await caja.turnoAbierto(contexto.usuario.id))?.turno;

  if (!turno) {
    if (turnoId) throw new ErrorDeNegocio("recurso_no_encontrado", "No encontramos ese turno de caja.");
    return [];
  }
  if (contexto.rol !== "admin_empresa" && turno.usuarioId !== contexto.usuario.id) throw new ErrorDeNegocio("sin_permiso", "Solo ves las ventas de tu turno.");

  return (await deps.tiendaDe(contexto.empresa).ventasDelTurno(turno.id)).map(aVenta);
}

/**
 * Solo el admin anula una venta de un turno abierto, con motivo (FR-020): el stock vuelve, la venta sale
 * de lo esperado del turno y queda en la auditoría. Las cajas, el inventario y los cierres se ponen al día en vivo.
 */
export async function anularVenta(id: string, { motivo }: AnulacionVenta, contexto: ContextoTienda, deps: Deps): Promise<Venta> {
  if (contexto.rol !== "admin_empresa") throw new ErrorDeNegocio("sin_permiso", "Solo el administrador puede anular una venta.");

  const anulada = await deps.tiendaDe(contexto.empresa).anular(id, { motivo, usuarioId: contexto.usuario.id });
  if (!anulada) throw new ErrorDeNegocio("recurso_no_encontrado", "No encontramos esa venta.");

  await avisarStock(contexto, deps);
  await deps.sala.avisar(contexto.empresa.id, { tipo: "caja" });
  return aVenta(anulada);
}
