import type { Devolucion, DevolucionHecha, Reserva } from "@pichangaflow/shared";
import { ErrorDeNegocio } from "../../../domain/errores";
import { validarInasistencia } from "../../../domain/reservas/reglas";
import type { Dependencias } from "../../dependencias";
import type { DevolucionGuardada } from "../../puertos/reservas";
import { avisarCambio, exigirReservaVisible, nombresDeCanchas, vistaDeReserva, type ContextoReserva } from "../reservas/comun";
import { accionesDe } from "../reservas/mis-reservas";

type Deps = Pick<Dependencias, "reservasDe" | "canchasDe" | "politicasDe" | "usuarios" | "cacheDisponibilidad" | "sala">;

const ALGUIEN = "Alguien del personal";

async function aDevoluciones(guardadas: DevolucionGuardada[], contexto: ContextoReserva, deps: Deps): Promise<Devolucion[]> {
  const canchas = await nombresDeCanchas(contexto, deps);
  const personas = new Map<string, string>();
  for (const id of new Set(guardadas.flatMap((devolucion) => devolucion.hechaPor ?? []))) {
    personas.set(id, (await deps.usuarios.buscarPorId(id))?.nombre ?? ALGUIEN);
  }

  return guardadas.map((devolucion) => ({
    id: devolucion.id,
    monto: devolucion.monto,
    estado: devolucion.estado,
    motivo: devolucion.motivo,
    creadaEn: devolucion.creadaEn.toISOString(),
    medio: devolucion.medio,
    hechaPor: devolucion.hechaPor ? (personas.get(devolucion.hechaPor) ?? ALGUIEN) : null,
    hechaEn: devolucion.hechaEn?.toISOString() ?? null,
    reserva: {
      id: (devolucion.reservaId ?? devolucion.eventoId) as string,
      canchaNombre: devolucion.eventoId ? "Evento" : (canchas.get(devolucion.reserva.canchaId ?? "") ?? "Cancha"),
      inicio: devolucion.reserva.inicio.toISOString(),
      fin: devolucion.reserva.fin.toISOString(),
      clienteNombre: devolucion.reserva.clienteNombre,
      clienteCelular: devolucion.reserva.clienteCelular,
    },
  }));
}

/** Las devoluciones del complejo, las más antiguas primero (FR-012). */
export async function listarDevoluciones(estado: DevolucionGuardada["estado"] | undefined, contexto: ContextoReserva, deps: Deps): Promise<Devolucion[]> {
  return aDevoluciones(await deps.reservasDe(contexto.empresa).devoluciones(estado), contexto, deps);
}

/**
 * Marca una devolución como hecha con su medio, quién y cuándo (RF-PAG-07, FR-012). Si fue en efectivo,
 * sale del turno de caja de quien la hace; repetirla (doble clic) no la resta dos veces.
 */
export async function marcarDevolucionHecha(id: string, datos: DevolucionHecha, contexto: ContextoReserva, deps: Deps): Promise<Devolucion> {
  const hecha = await deps.reservasDe(contexto.empresa).marcarDevolucionHecha(id, {
    usuarioId: contexto.usuario.id,
    medio: datos.medio,
    numeroOperacion: datos.medio === "efectivo" ? null : (datos.operacion ?? null),
  });
  if (!hecha) throw new ErrorDeNegocio("recurso_no_encontrado", "No encontramos esa devolución.");

  await deps.sala.avisar(contexto.empresa.id, { tipo: "caja" });
  const [vista] = await aDevoluciones([hecha], contexto, deps);
  return vista as Devolucion;
}

/** Desde 15 minutos después del inicio de una reserva pagada, el personal marca que el cliente no llegó (FR-013). Sin devolución. */
export async function marcarInasistencia(id: string, contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<Reserva> {
  const reserva = await exigirReservaVisible(id, contexto, deps);
  validarInasistencia(reserva, ahora);

  const marcada = await deps.reservasDe(contexto.empresa).marcarInasistencia(id, contexto.usuario.id);
  if (!marcada) throw new ErrorDeNegocio("accion_no_permitida", "Esta reserva cambió hace un momento. Recarga la página.");

  await avisarCambio(contexto.empresa.id, marcada, deps);
  const politicas = await deps.politicasDe(contexto.empresa).obtener();
  return { ...(await vistaDeReserva(marcada, contexto, deps)), acciones: accionesDe(marcada, politicas, ahora, true) };
}
