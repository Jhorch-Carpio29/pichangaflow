import { LIMITES_RESERVA, type Reserva } from "@pichangaflow/shared";
import { claveDeArchivo, validarImagen } from "../../../domain/complejo/imagenes";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import type { ArchivoGuardado } from "../../puertos/complejo";
import { notificar } from "../avisos/avisos";
import { avisarCambio, datosDeAviso, exigirReservaVisible, NO_ENCONTRADA, soltarCandados, vistaDeReserva, type ContextoReserva } from "./comun";

type Deps = Pick<Dependencias, "reservasDe" | "canchasDe" | "politicasDe" | "archivos" | "candado" | "cacheDisponibilidad" | "sala" | "avisosDe">;

export function obtenerReserva(id: string, contexto: ContextoReserva, deps: Deps): Promise<Reserva> {
  return exigirReservaVisible(id, contexto, deps).then((reserva) => vistaDeReserva(reserva, contexto, deps));
}

/**
 * El cliente sube la captura de su pago (RF-PAG-02). La reserva pasa a "por verificar" solo si
 * sigue separada y a tiempo; si no, la captura se borra y se avisa con claridad. La captura se
 * guarda en una carpeta privada de R2 que nadie ve sin sesión.
 */
export async function subirCaptura(
  id: string,
  bytes: Uint8Array,
  datos: { medio: "yape" | "plin"; operacion?: string | null },
  contexto: ContextoReserva,
  deps: Deps,
): Promise<Reserva> {
  const reserva = await exigirReservaVisible(id, contexto, deps);
  if (reserva.cliente.usuarioId !== contexto.usuario.id) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADA);

  const medio = (await deps.politicasDe(contexto.empresa).mediosDePago()).find((actual) => actual.tipo === datos.medio && actual.activo);
  if (!medio) throw new ErrorDeNegocio("datos_invalidos", "Ese medio de pago no está activo en este complejo.");

  const { tipo, extension } = validarImagen(bytes, LIMITES_RESERVA.pesoCaptura);
  const clave = claveDeArchivo(contexto.empresa.id, "capturas", crypto.randomUUID(), extension);
  await deps.archivos.guardar(clave, bytes, tipo);

  const actualizada = await deps.reservasDe(contexto.empresa).registrarCaptura(
    id,
    { medio: datos.medio, monto: reserva.monto, capturaClave: clave, numeroOperacion: datos.operacion ?? null },
    contexto.usuario.id,
  );

  if (!actualizada) {
    await deps.archivos.borrar(clave);
    throw new ErrorDeNegocio("accion_no_permitida", "El tiempo para pagar esta reserva ya terminó. Puedes separar el turno otra vez si sigue libre.");
  }

  // El turno ya lo protege la base: el candado de Redis se suelta.
  await soltarCandados(reserva, contexto.empresa.id, deps);
  await avisarCambio(contexto.empresa.id, actualizada, deps, { pagos: true });
  await notificar(contexto.empresa, { rol: "caja" }, "pago.por_verificar", await datosDeAviso(actualizada, contexto.empresa, deps), deps);
  return vistaDeReserva(actualizada, contexto, deps);
}

/** La captura solo la ven el dueño de la reserva, el cajero y el admin (RNF-SEG-09). */
export async function verCaptura(id: string, contexto: ContextoReserva, deps: Deps): Promise<ArchivoGuardado> {
  const reserva = await exigirReservaVisible(id, contexto, deps);
  const archivo = reserva.pago?.capturaClave ? await deps.archivos.leer(reserva.pago.capturaClave) : null;

  if (!archivo) throw new ErrorDeNegocio("recurso_no_encontrado", "Esta reserva no tiene captura.");
  return archivo;
}
