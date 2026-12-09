import { nombreDelConcierto, type Puerta, type ResultadoDeIngreso, type ValidacionEntrada } from "@pichangaflow/shared";
import { hoyEnLima } from "../../../domain/complejo/turnos";
import { normalizarCodigo } from "../../../domain/eventos/entradas";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import { verAforo } from "./entradas";
import type { ContextoEvento } from "./solicitudes";

/** En la puerta trabajan los gariteros; el admin también puede validar. */
const EN_PUERTA = ["garitero", "admin_empresa"];

const exigirPuerta = (contexto: ContextoEvento) => {
  if (!EN_PUERTA.includes(contexto.rol)) throw new ErrorDeNegocio("sin_permiso", "Solo la puerta valida entradas.");
};

/** El concierto confirmado de hoy con su aforo, o `null`: sin concierto no hay escáner (FR-021). */
export async function verPuerta(contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe" | "entradasDe">, ahora = new Date()): Promise<Puerta> {
  exigirPuerta(contexto);
  const hoy = hoyEnLima(ahora);
  const conciertos = (await deps.eventosDe(contexto.empresa).listar({ estado: "confirmado", desde: hoy })).filter((evento) => evento.tipo === "concierto");
  const vista = (evento: (typeof conciertos)[number]) => ({ id: evento.id, nombre: nombreDelConcierto(evento.cliente.nombre, evento.primerDia), primerDia: evento.primerDia, ultimoDia: evento.ultimoDia });
  const deHoy = conciertos.find((evento) => evento.primerDia <= hoy);
  if (!deHoy) {
    const [proximo] = conciertos;
    return { concierto: null, aforo: null, proximo: proximo ? vista(proximo) : null };
  }
  return { concierto: vista(deHoy), aforo: await verAforo(deHoy.id, contexto, deps), proximo: null };
}

/**
 * Valida la entrada escaneada o digitada: si puede entrar queda usada con quién y cuándo, una sola vez
 * aunque dos la validen a la vez (FR-019, FR-020). Si no, dice por qué. Cada intento queda registrado.
 */
export async function validarEntrada(datos: ValidacionEntrada, contexto: ContextoEvento, deps: Pick<Dependencias, "entradasDe" | "sala">, ahora = new Date()): Promise<ResultadoDeIngreso> {
  exigirPuerta(contexto);
  const { resultado, entrada } = await deps.entradasDe(contexto.empresa).validar(normalizarCodigo(datos.codigo), {
    gariteroId: contexto.usuario.id,
    hoy: hoyEnLima(ahora),
    eventoEnPuerta: datos.eventoId ?? null,
  });
  if (resultado === "valida" && entrada) await deps.sala.avisar(contexto.empresa.id, { tipo: "aforo", eventoId: entrada.eventoId });
  return {
    resultado,
    tipo: entrada?.tipo ?? null,
    evento: entrada ? nombreDelConcierto(entrada.concierto.clienteNombre, entrada.concierto.primerDia) : null,
    usadaEn: resultado === "usada" ? (entrada?.usadaEn?.toISOString() ?? null) : null,
  };
}
