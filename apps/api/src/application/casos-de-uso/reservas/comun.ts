import type { Reserva } from "@pichangaflow/shared";
import type { DatosAviso } from "../../../domain/avisos/avisos";
import type { Usuario } from "../../../domain/acceso/reglas";
import { urlDeArchivo } from "../../../domain/complejo/imagenes";
import { hoyEnLima } from "../../../domain/complejo/turnos";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import type { ReservaGuardada } from "../../puertos/reservas";

export const NO_ENCONTRADA = "No encontramos esa reserva.";

/** Quién pide y en qué empresa. */
export type ContextoReserva = { empresa: Empresa; usuario: Usuario; rol: string };

/** El cajero y el admin ven todas las reservas de su empresa; el cliente, solo las suyas. */
export function esPersonalDeCaja(rol: string): boolean {
  return rol === "admin_empresa" || rol === "cajero";
}

/** Clave del candado de Redis de un turno: con la empresa, para no cruzarse con otras. */
export function claveCandado(empresaId: string, canchaId: string, inicio: Date): string {
  return `candado:${empresaId}:${canchaId}:${inicio.toISOString()}`;
}

/** Los inicios de cada turno de la reserva, para tomar o soltar sus candados. */
export function iniciosDeTurnos(inicio: Date, fin: Date, turnos: number): Date[] {
  const paso = (fin.getTime() - inicio.getTime()) / turnos;
  return Array.from({ length: turnos }, (_, indice) => new Date(inicio.getTime() + indice * paso));
}

export async function soltarCandados(reserva: Pick<ReservaGuardada, "canchaId" | "inicio" | "fin" | "turnos" | "cliente">, empresaId: string, deps: Pick<Dependencias, "candado">) {
  // Las reservas de mostrador no toman candados de Redis: las protege la base.
  const duenio = reserva.cliente.usuarioId;
  if (!duenio) return;
  for (const inicio of iniciosDeTurnos(reserva.inicio, reserva.fin, reserva.turnos)) {
    await deps.candado.soltar(claveCandado(empresaId, reserva.canchaId, inicio), duenio);
  }
}

/**
 * Tras cada cambio de una reserva: se borra la disponibilidad guardada de ese día y se avisa
 * en vivo a las pantallas abiertas (sin datos personales).
 */
export async function avisarCambio(
  empresaId: string,
  reserva: Pick<ReservaGuardada, "id" | "inicio">,
  deps: Pick<Dependencias, "cacheDisponibilidad" | "sala">,
  { pagos = false }: { pagos?: boolean } = {},
) {
  const fecha = hoyEnLima(reserva.inicio);
  await deps.cacheDisponibilidad.olvidar(empresaId, [fecha]);
  await deps.sala.avisar(empresaId, { tipo: "disponibilidad", fecha });
  await deps.sala.avisar(empresaId, { tipo: "reserva", reservaId: reserva.id });
  if (pagos) await deps.sala.avisar(empresaId, { tipo: "pagos" });
}

/** Busca una reserva que la persona puede ver: la suya, o cualquiera si es cajero o admin. */
export async function exigirReservaVisible(id: string, contexto: ContextoReserva, deps: Pick<Dependencias, "reservasDe">): Promise<ReservaGuardada> {
  const reserva = await deps.reservasDe(contexto.empresa).buscar(id);
  const puedeVerla = reserva && (reserva.cliente.usuarioId === contexto.usuario.id || esPersonalDeCaja(contexto.rol));

  // A quien no puede verla le decimos que no existe: así no se descubren reservas ajenas.
  if (!puedeVerla) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADA);
  return reserva;
}

/**
 * La reserva lista para mostrar. Al dueño de una reserva separada le suma los medios de pago activos;
 * al cajero y al admin, los datos del cliente.
 */
export async function vistaDeReserva(
  reserva: ReservaGuardada,
  contexto: ContextoReserva,
  deps: Pick<Dependencias, "canchasDe" | "politicasDe">,
  /** Para listas: los nombres de las canchas ya leídos, así no se busca una por una. */
  nombresDeCanchas?: Map<string, string>,
): Promise<Reserva> {
  const esDueno = reserva.cliente.usuarioId === contexto.usuario.id;
  const [nombre, medios] = await Promise.all([
    nombresDeCanchas ? nombresDeCanchas.get(reserva.canchaId) : deps.canchasDe(contexto.empresa).buscar(reserva.canchaId).then((cancha) => cancha?.nombre),
    esDueno && reserva.estado === "separada" ? deps.politicasDe(contexto.empresa).mediosDePago() : Promise.resolve([]),
  ]);

  return {
    id: reserva.id,
    canchaId: reserva.canchaId,
    canchaNombre: nombre ?? "Cancha",
    inicio: reserva.inicio.toISOString(),
    fin: reserva.fin.toISOString(),
    turnos: reserva.turnos,
    monto: reserva.monto,
    estado: reserva.estado,
    venceEn: reserva.venceEn?.toISOString() ?? null,
    motivo: reserva.motivo,
    reprogramada: reserva.reprogramada,
    diferenciaPorCobrar: reserva.diferenciaPorCobrar,
    pago: reserva.pago
      ? { medio: reserva.pago.medio, numeroOperacion: reserva.pago.numeroOperacion, estado: reserva.pago.estado, tieneCaptura: Boolean(reserva.pago.capturaClave) }
      : null,
    mediosPago: medios.flatMap((medio) =>
      medio.activo && (medio.tipo === "yape" || medio.tipo === "plin") && medio.numero && medio.titular && medio.qrClave
        ? [{ tipo: medio.tipo, numero: medio.numero, titular: medio.titular, qrUrl: urlDeArchivo(medio.qrClave) as string }]
        : [],
    ),
    cliente: esPersonalDeCaja(contexto.rol) ? { nombre: reserva.cliente.nombre, correo: reserva.cliente.correo, celular: reserva.cliente.celular } : null,
    acciones: null,
  };
}

/** Los nombres de las canchas de la empresa, para armar listas de reservas. */
export async function nombresDeCanchas(contexto: ContextoReserva, deps: Pick<Dependencias, "canchasDe">): Promise<Map<string, string>> {
  return new Map((await deps.canchasDe(contexto.empresa).listar()).map((cancha) => [cancha.id, cancha.nombre]));
}

const formatoDia = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Lima" });
const formatoHora = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

/** Lo que necesita el texto de un aviso sobre una reserva. */
export async function datosDeAviso(reserva: ReservaGuardada, empresa: Empresa, deps: Pick<Dependencias, "canchasDe">): Promise<DatosAviso> {
  const cancha = (await deps.canchasDe(empresa).buscar(reserva.canchaId))?.nombre ?? "tu cancha";
  return { cancha, cuando: horarioEnTexto(reserva), cliente: reserva.cliente.nombre, reservaId: reserva.id, fecha: fechaEnLima(reserva.inicio), motivo: reserva.motivo };
}

const fechaEnLima = (fecha: Date) => hoyEnLima(fecha);

/** "sábado, 5 de diciembre de 19:00 a 20:00", en hora de Lima, para los correos. */
export function horarioEnTexto(reserva: Pick<ReservaGuardada, "inicio" | "fin">): string {
  return `${formatoDia.format(reserva.inicio)} de ${formatoHora.format(reserva.inicio)} a ${formatoHora.format(reserva.fin)}`;
}
