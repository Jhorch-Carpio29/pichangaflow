import type { CierreTurno, DetalleTurno, MovimientoCaja, NuevoMovimiento, TurnoCaja } from "@pichangaflow/shared";
import type { Usuario } from "../../../domain/acceso/reglas";
import { calcularDiferencia, calcularEsperado, esTurnoLargo, SIN_TURNO, validarEgreso } from "../../../domain/caja/caja";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import type { MovimientoGuardado, TurnoGuardado } from "../../puertos/caja";

/** Quién maneja la caja y en qué empresa. */
export type ContextoCaja = { empresa: Empresa; usuario: Usuario; rol: string };

type Deps = Pick<Dependencias, "cajaDe" | "sala">;

const DIA = 24 * 60 * 60 * 1000;
const NO_ENCONTRADO = "No encontramos ese turno de caja.";

export function aMovimiento({ id, tipo, medio, monto, motivo, numeroOperacion, creadoEn }: MovimientoGuardado): MovimientoCaja {
  return { id, tipo, medio, monto, motivo, numeroOperacion, creadoEn: creadoEn.toISOString() };
}

/** Lo que muestra la pantalla: lo esperado (calculado si sigue abierto) y, si cerró, la diferencia. */
export function aTurnoCaja(turno: TurnoGuardado, ahora: Date): TurnoCaja {
  const esperado = turno.esperado ?? calcularEsperado(turno.inicial, [
    { medio: "efectivo", monto: turno.sumas.efectivo },
    { medio: "yape", monto: turno.sumas.yape },
    { medio: "plin", monto: turno.sumas.plin },
  ]);

  return {
    id: turno.id,
    usuarioNombre: turno.usuarioNombre,
    inicial: turno.inicial,
    estado: turno.estado,
    abiertoEn: turno.abiertoEn.toISOString(),
    cerradoEn: turno.cerradoEn?.toISOString() ?? null,
    esperado,
    contado: turno.contado,
    diferencia: turno.contado ? calcularDiferencia(turno.contado, esperado) : null,
    movimientos: turno.movimientos,
    largo: turno.estado === "abierto" && esTurnoLargo(turno.abiertoEn, ahora),
  };
}

const avisar = (contexto: ContextoCaja, deps: Deps) => deps.sala.avisar(contexto.empresa.id, { tipo: "caja" });

/** El turno abierto de quien pregunta, o `null` si no tiene. */
export async function turnoActual(contexto: ContextoCaja, deps: Deps, ahora = new Date()): Promise<TurnoCaja | null> {
  const abierto = await deps.cajaDe(contexto.empresa).turnoAbierto(contexto.usuario.id);
  return abierto ? aTurnoCaja(abierto.turno, ahora) : null;
}

/** Abre el turno con el efectivo inicial (RF-CAJ-01). Uno por persona. */
export async function abrirTurno(inicial: number, contexto: ContextoCaja, deps: Deps, ahora = new Date()): Promise<TurnoCaja> {
  const turno = await deps.cajaDe(contexto.empresa).abrir({ usuarioId: contexto.usuario.id, usuarioNombre: contexto.usuario.nombre, inicial });
  await avisar(contexto, deps);
  return aTurnoCaja(turno, ahora);
}

/** Anota un ingreso o egreso de efectivo con motivo (RF-CAJ-08). Un egreso no saca más de lo que hay. */
export async function registrarMovimiento({ tipo, monto, motivo }: NuevoMovimiento, contexto: ContextoCaja, deps: Deps): Promise<MovimientoCaja> {
  const movimiento = await deps.cajaDe(contexto.empresa).enTurnoAbierto(contexto.usuario.id, async ({ turno, movimientos }, operaciones) => {
    if (tipo === "egreso") validarEgreso(monto, calcularEsperado(turno.inicial, movimientos).efectivo);

    const guardado = await operaciones.agregarMovimiento({
      tipo,
      medio: "efectivo",
      monto: tipo === "egreso" ? -monto : monto,
      motivo,
      numeroOperacion: null,
      creadoPor: contexto.usuario.id,
    });
    await operaciones.auditar({ usuarioId: contexto.usuario.id, accion: `caja.${tipo}`, despues: { turnoId: turno.id, monto, motivo } });
    return guardado;
  });

  await avisar(contexto, deps);
  return aMovimiento(movimiento);
}

/** Los movimientos del turno abierto de quien pregunta. */
export async function movimientosDelTurno(contexto: ContextoCaja, deps: Deps): Promise<MovimientoCaja[]> {
  const abierto = await deps.cajaDe(contexto.empresa).turnoAbierto(contexto.usuario.id);
  if (!abierto) throw new ErrorDeNegocio("sin_turno_caja", SIN_TURNO);
  return abierto.movimientos.map(aMovimiento);
}

/**
 * Cierra el turno (RF-CAJ-07): lo esperado sale de sumar los movimientos, el cajero ingresa lo contado
 * y queda la diferencia. El turno queda bloqueado mientras se calcula: ningún cobro entra en medio.
 */
export async function cerrarTurno({ contado }: CierreTurno, contexto: ContextoCaja, deps: Deps, ahora = new Date()): Promise<TurnoCaja> {
  const cerrado = await deps.cajaDe(contexto.empresa).enTurnoAbierto(contexto.usuario.id, async ({ turno, movimientos }, operaciones) => {
    const esperado = calcularEsperado(turno.inicial, movimientos);
    await operaciones.cerrar({ esperado, contado });
    await operaciones.auditar({
      usuarioId: contexto.usuario.id,
      accion: "caja.cerrar",
      despues: { turnoId: turno.id, esperado, contado, diferencia: calcularDiferencia(contado, esperado) },
    });
    return { ...turno, estado: "cerrado" as const, cerradoEn: ahora, esperado, contado };
  });

  await avisar(contexto, deps);
  return aTurnoCaja(cerrado, ahora);
}

/** El admin ve los turnos de todos; el cajero, solo los suyos (FR-005). Por defecto, los últimos 7 días. */
export async function listarTurnos(rango: { desde?: Date; hasta?: Date }, contexto: ContextoCaja, deps: Deps, ahora = new Date()): Promise<TurnoCaja[]> {
  const hasta = rango.hasta ?? new Date(ahora.getTime() + DIA);
  const desde = rango.desde ?? new Date(hasta.getTime() - 8 * DIA);
  if (hasta.getTime() - desde.getTime() > 93 * DIA) throw new ErrorDeNegocio("datos_invalidos", "Elige un rango de hasta 3 meses.");

  const usuarioId = contexto.rol === "admin_empresa" ? undefined : contexto.usuario.id;
  const turnos = await deps.cajaDe(contexto.empresa).listar({ usuarioId, desde, hasta });
  return turnos.map((turno) => aTurnoCaja(turno, ahora));
}

export async function detalleTurno(id: string, contexto: ContextoCaja, deps: Deps, ahora = new Date()): Promise<DetalleTurno> {
  const detalle = await deps.cajaDe(contexto.empresa).detalle(id);
  // A un cajero los turnos ajenos le "no existen": así no se descubren.
  if (!detalle || (contexto.rol !== "admin_empresa" && detalle.turno.usuarioId !== contexto.usuario.id)) {
    throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);
  }
  return { turno: aTurnoCaja(detalle.turno, ahora), movimientos: detalle.movimientos.map(aMovimiento) };
}
