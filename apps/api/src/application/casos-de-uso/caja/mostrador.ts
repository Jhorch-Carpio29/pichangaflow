import type { ClienteMostrador, NuevoClienteMostrador, Reserva, ReservaMostrador } from "@pichangaflow/shared";
import { calcularVuelto } from "../../../domain/caja/caja";
import { ErrorDeNegocio } from "../../../domain/errores";
import { elegirTurnosSeguidos, rangoSeparable } from "../../../domain/reservas/reglas";
import type { Dependencias } from "../../dependencias";
import { avisarCambio, vistaDeReserva, type ContextoReserva } from "../reservas/comun";
import { contarActividad } from "../plataforma/panel";
import { turnosDeLaCancha } from "../reservas/separar";

type Deps = Pick<
  Dependencias,
  "mostradorDe" | "reservasDe" | "horarioDe" | "canchasDe" | "calendarioDe" | "feriados" | "complejoDe" | "cachePublica" | "politicasDe" | "cacheDisponibilidad" | "sala" | "plataforma"
>;

/** El cliente de mostrador con ese DNI, o `null` para registrarlo. */
export function buscarClienteMostrador(dni: string, contexto: ContextoReserva, deps: Pick<Deps, "mostradorDe">): Promise<ClienteMostrador | null> {
  return deps.mostradorDe(contexto.empresa).clientePorDni(dni);
}

/** Registra a quien reserva en caja sin cuenta en línea. Un DNI, un cliente. */
export function registrarClienteMostrador(datos: NuevoClienteMostrador, contexto: ContextoReserva, deps: Pick<Deps, "mostradorDe">): Promise<ClienteMostrador> {
  return deps.mostradorDe(contexto.empresa).crearCliente({ dni: datos.dni, nombre: datos.nombre, celular: datos.celular, correo: datos.correo ?? null });
}

/**
 * Reserva y cobra en caja (FR-007): nace pagada, con su movimiento en el turno de quien cobra.
 * No aplican la anticipación mínima ni el tope de separaciones del cliente en línea; la máxima, sí. Repetir el
 * pedido con el mismo `id` devuelve la misma reserva sin cobrar otra vez.
 */
export async function reservarEnMostrador(pedido: ReservaMostrador, contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<Reserva> {
  const { empresa, usuario } = contexto;

  // Un reintento del navegador: el turno ya figura ocupado por esta misma reserva.
  const yaHecha = await deps.reservasDe(empresa).buscar(pedido.id);
  if (yaHecha) return vistaDeReserva(yaHecha, contexto, deps);

  const cliente = await deps.mostradorDe(empresa).clientePorId(pedido.clienteId);
  if (!cliente) throw new ErrorDeNegocio("recurso_no_encontrado", "No encontramos a ese cliente. Búscalo otra vez por su DNI.");

  const politicas = await deps.politicasDe(empresa).obtener();
  if (new Date(pedido.inicio) > rangoSeparable(ahora, politicas).hasta) {
    throw new ErrorDeNegocio("datos_invalidos", `Solo se puede reservar hasta ${politicas.anticipacionMaxDias} días antes.`);
  }

  const elegidos = elegirTurnosSeguidos(await turnosDeLaCancha(pedido.canchaId, new Date(pedido.inicio), contexto, deps), pedido.inicio, pedido.turnos);
  if (new Date(elegidos.fin) <= ahora) throw new ErrorDeNegocio("datos_invalidos", "Ese turno ya terminó. Elige otro horario.");
  calcularVuelto(elegidos.monto, pedido.medio, pedido.recibido);

  const { reserva, nueva } = await deps.reservasDe(empresa).reservarEnMostrador({
    id: pedido.id,
    canchaId: pedido.canchaId,
    inicio: new Date(elegidos.inicio),
    fin: new Date(elegidos.fin),
    turnos: pedido.turnos,
    monto: elegidos.monto,
    cliente: { clienteMostradorId: cliente.id, dni: cliente.dni, nombre: cliente.nombre, correo: cliente.correo, celular: cliente.celular },
    cobro: { usuarioId: usuario.id, medio: pedido.medio, numeroOperacion: pedido.medio === "efectivo" ? null : (pedido.operacion ?? null) },
  });

  if (nueva) {
    await avisarCambio(empresa.id, reserva, deps);
    await deps.sala.avisar(empresa.id, { tipo: "caja" });
    await contarActividad(empresa, { reservas: 1 }, deps, ahora);
  }
  return vistaDeReserva(reserva, contexto, deps);
}
