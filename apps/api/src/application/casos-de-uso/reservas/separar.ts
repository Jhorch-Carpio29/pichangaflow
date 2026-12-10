import type { NuevaReserva, Reserva, Turno } from "@pichangaflow/shared";
import { hoyEnLima, sumarDias } from "../../../domain/complejo/turnos";
import { ErrorDeNegocio } from "../../../domain/errores";
import { elegirTurnosSeguidos, validarAnticipacion, validarLimiteSeparaciones, venceEn } from "../../../domain/reservas/reglas";
import { registrarComplejo } from "../cuenta/cuenta";
import type { Dependencias } from "../../dependencias";
import { consultarTurnos } from "../complejo/horario";
import { contarActividad } from "../plataforma/panel";
import { avisarCambio, claveCandado, iniciosDeTurnos, vistaDeReserva, type ContextoReserva } from "./comun";

type Deps = Pick<
  Dependencias,
  "horarioDe" | "canchasDe" | "calendarioDe" | "feriados" | "complejoDe" | "cachePublica" | "reservasDe" | "politicasDe" | "candado" | "cacheDisponibilidad" | "sala" | "cuenta" | "plataforma"
>;

type DepsTurnos = Pick<Deps, "horarioDe" | "canchasDe" | "calendarioDe" | "feriados" | "complejoDe" | "cachePublica" | "reservasDe">;

/**
 * Los turnos de la cancha que pueden contener `inicio`: los del día de Lima y los del día anterior,
 * porque un horario que cruza la medianoche pertenece a la jornada del día anterior.
 */
export async function turnosDeLaCancha(canchaId: string, inicio: Date, contexto: ContextoReserva, deps: DepsTurnos): Promise<Turno[]> {
  const fecha = hoyEnLima(inicio);
  const [anterior, mismo] = await Promise.all([
    consultarTurnos(sumarDias(fecha, -1), canchaId, contexto.empresa, deps),
    consultarTurnos(fecha, canchaId, contexto.empresa, deps),
  ]);
  const vistos = new Set<string>();
  return [...anterior.turnos, ...mismo.turnos].filter((turno) => !vistos.has(turno.inicio) && vistos.add(turno.inicio));
}

/**
 * Separa uno o varios turnos seguidos (RF-RES-04, RF-RES-07). Revisa en orden: correo confirmado,
 * medios de pago activos, anticipación, límite de separaciones y que los turnos estén libres.
 * Luego toma el candado de Redis de cada turno y guarda la reserva; la base es la verdad final.
 */
export async function separarTurnos(pedido: NuevaReserva, contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<Reserva> {
  const { empresa, usuario } = contexto;

  if (!usuario.correoConfirmado) {
    throw new ErrorDeNegocio("sin_permiso", "Confirma tu correo para reservar. Te enviamos el enlace al registrarte.");
  }

  const [politicas, medios] = await Promise.all([deps.politicasDe(empresa).obtener(), deps.politicasDe(empresa).mediosDePago()]);

  if (!medios.some((medio) => medio.activo && (medio.tipo === "yape" || medio.tipo === "plin"))) {
    throw new ErrorDeNegocio("accion_no_permitida", "Este complejo aún no recibe reservas en línea. Escríbele por WhatsApp.");
  }

  const inicioPedido = new Date(pedido.inicio);
  validarAnticipacion(inicioPedido, ahora, politicas);
  validarLimiteSeparaciones(await deps.reservasDe(empresa).separadasVigentesDe(usuario.id));

  const elegidos = elegirTurnosSeguidos(await turnosDeLaCancha(pedido.canchaId, inicioPedido, contexto, deps), pedido.inicio, pedido.turnos);
  const inicio = new Date(elegidos.inicio);
  const fin = new Date(elegidos.fin);
  const segundos = politicas.separacionMin * 60;

  // Primer candado: Redis frena al segundo cliente en milisegundos.
  const tomados: string[] = [];
  for (const turno of iniciosDeTurnos(inicio, fin, pedido.turnos)) {
    const clave = claveCandado(empresa.id, pedido.canchaId, turno);
    if (!(await deps.candado.tomar(clave, usuario.id, segundos))) {
      for (const tomado of tomados) await deps.candado.soltar(tomado, usuario.id);
      throw new ErrorDeNegocio("turno_ocupado", "Alguien está separando ese horario en este momento. Elige otro turno.");
    }
    tomados.push(clave);
  }

  try {
    // Segundo candado: la restricción EXCLUDE de la base.
    const reserva = await deps.reservasDe(empresa).separar({
      canchaId: pedido.canchaId,
      inicio,
      fin,
      turnos: pedido.turnos,
      monto: elegidos.monto,
      venceEn: venceEn(ahora, politicas.separacionMin),
      cliente: { usuarioId: usuario.id, nombre: usuario.nombre, correo: usuario.correo, celular: usuario.celular ?? null },
    });

    await avisarCambio(empresa.id, reserva, deps);
    await registrarComplejo(usuario.id, empresa, deps, ahora);
    await contarActividad(empresa, { reservas: 1 }, deps, ahora);
    return vistaDeReserva(reserva, contexto, deps);
  } catch (error) {
    for (const tomado of tomados) await deps.candado.soltar(tomado, usuario.id);
    throw error;
  }
}
