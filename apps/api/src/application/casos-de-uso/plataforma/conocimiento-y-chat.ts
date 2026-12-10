import { LIMITES_CHATBOT, type Ficha, type FichaGuardada, type InicioChat, type PedidoChat } from "@pichangaflow/shared";
import { EJEMPLOS_CHAT, mensajeDeLimite, mensajesParaIA } from "../../../domain/chatbot/chatbot";
import { hoyEnLima } from "../../../domain/complejo/turnos";
import { ErrorDeNegocio } from "../../../domain/errores";
import { contextoPlataforma, instruccionesPlataforma, MAXIMO_FICHAS_GLOBALES } from "../../../domain/plataforma/plataforma";
import type { Dependencias } from "../../dependencias";
import { LimiteDelChatbot } from "../chatbot/preguntar";
import { verPanelGlobal } from "./panel";
import { listarSuscripciones } from "./planes-y-suscripciones";

type Actor = { usuarioId: string; ip: string };
type DepsFichas = Pick<Dependencias, "conocimientoGlobal" | "auditoria">;

const NO_EXISTE = "Esa ficha ya no existe.";

/** Base de conocimiento general del chatbot (RF-AG-10): solo el Admin Global, con auditoría. */
export function listarFichasGlobales(deps: Pick<Dependencias, "conocimientoGlobal">): Promise<FichaGuardada[]> {
  return deps.conocimientoGlobal.listar();
}

export async function crearFichaGlobal(ficha: Ficha, actor: Actor, deps: DepsFichas): Promise<FichaGuardada> {
  if ((await deps.conocimientoGlobal.contar()) >= MAXIMO_FICHAS_GLOBALES) {
    throw new ErrorDeNegocio("limite_alcanzado", `Puedes tener como máximo ${MAXIMO_FICHAS_GLOBALES} fichas. Borra o junta alguna.`);
  }
  const guardada = await deps.conocimientoGlobal.crear(ficha);
  await deps.auditoria.registrar({ ...actor, accion: "conocimiento_global.crear", despues: guardada });
  return guardada;
}

export async function editarFichaGlobal(id: string, ficha: Ficha, actor: Actor, deps: DepsFichas): Promise<FichaGuardada> {
  const guardada = await deps.conocimientoGlobal.actualizar(id, ficha);
  if (!guardada) throw new ErrorDeNegocio("recurso_no_encontrado", NO_EXISTE);
  await deps.auditoria.registrar({ ...actor, accion: "conocimiento_global.editar", despues: guardada });
  return guardada;
}

export async function borrarFichaGlobal(id: string, actor: Actor, deps: DepsFichas): Promise<void> {
  if (!(await deps.conocimientoGlobal.borrar(id))) throw new ErrorDeNegocio("recurso_no_encontrado", NO_EXISTE);
  await deps.auditoria.registrar({ ...actor, accion: "conocimiento_global.borrar", antes: { id } });
}

type DepsChat = Pick<Dependencias, "asistente" | "usoChatbot" | "plataforma" | "conocimientoGlobal">;

/** Saludo del robot del panel global. */
export async function iniciarChatGlobal(usuarioId: string, deps: Pick<Dependencias, "usoChatbot">, ahora = new Date()): Promise<InicioChat> {
  const usados = await deps.usoChatbot.usadosGlobal(usuarioId, hoyEnLima(ahora));
  return { nombre: "PichangaFlow", rol: "admin_global", whatsapp: null, telefono: null, ejemplos: EJEMPLOS_CHAT.admin_global, restantes: Math.max(0, LIMITES_CHATBOT.porPersona - usados) };
}

/** Responde al Admin Global con la guía de su menú y las cifras del panel, sin datos de personas (RF-IA-05). */
export async function responderGlobal(pedido: PedidoChat, usuarioId: string, deps: DepsChat, ahora = new Date()): Promise<ReadableStream<string>> {
  const hoy = hoyEnLima(ahora);
  if (!(await deps.usoChatbot.contarGlobal(usuarioId, hoy, LIMITES_CHATBOT.porPersona))) throw new LimiteDelChatbot(mensajeDeLimite("persona"), null);

  const [panel, suscripciones, fichas] = await Promise.all([verPanelGlobal(deps, ahora), listarSuscripciones(deps, ahora), deps.conocimientoGlobal.listar()]);
  const mensajes = mensajesParaIA(instruccionesPlataforma(hoy, contextoPlataforma(panel, suscripciones, fichas)), pedido.mensajes);

  try {
    return await deps.asistente.responder(mensajes);
  } catch (error) {
    console.error("El asistente no respondió", error);
    throw new ErrorDeNegocio("asistente_no_disponible", "El asistente no está disponible ahora. Inténtalo en un momento.");
  }
}
