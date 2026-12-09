import { LIMITES_CHATBOT, type InicioChat, type PedidoChat } from "@pichangaflow/shared";
import {
  contextoEnTexto,
  EJEMPLOS_CHAT,
  fechasMencionadas,
  instrucciones,
  mensajeDeLimite,
  mensajesParaIA,
} from "../../../domain/chatbot/chatbot";
import { hoyEnLima } from "../../../domain/complejo/turnos";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import { obtenerVistaPublica } from "../complejo/publico";
import { consultarDisponibilidad } from "../reservas/disponibilidad";

type Deps = Pick<
  Dependencias,
  | "asistente"
  | "conocimientoDe"
  | "usoChatbot"
  | "horarioDe"
  | "canchasDe"
  | "calendarioDe"
  | "feriados"
  | "complejoDe"
  | "cachePublica"
  | "reservasDe"
  | "politicasDe"
  | "cacheDisponibilidad"
  | "leerJunto"
>;

/** Cuando se llega al límite: el mensaje y el WhatsApp, sin llamar a la IA. */
export class LimiteDelChatbot extends ErrorDeNegocio {
  constructor(
    mensaje: string,
    readonly whatsapp: string | null,
  ) {
    super("limite_chatbot", mensaje);
  }
}

/** Saludo del chat: nombre, contacto, ejemplos y mensajes que le quedan hoy a la persona. */
export async function iniciarChat(empresa: Empresa, quien: string, deps: Deps, ahora = new Date()): Promise<InicioChat> {
  const [complejo, usados] = await Promise.all([obtenerVistaPublica(empresa, deps), deps.usoChatbot.usados(empresa.id, quien, hoyEnLima(ahora))]);
  return {
    nombre: complejo.nombre,
    whatsapp: complejo.whatsapp,
    telefono: complejo.telefono,
    ejemplos: EJEMPLOS_CHAT,
    restantes: Math.max(0, LIMITES_CHATBOT.porPersona - usados),
  };
}

/**
 * Responde una pregunta sobre el complejo (RF-IA-01 a 04). Primero cuenta el mensaje: al pasar el
 * límite no se lee nada ni se llama a la IA. El contexto lleva solo datos públicos de esta empresa
 * y la disponibilidad real de los días que menciona la pregunta. Devuelve el texto por partes.
 */
export async function responderPregunta(pedido: PedidoChat, empresa: Empresa, quien: string, deps: Deps, ahora = new Date()): Promise<ReadableStream<string>> {
  const hoy = hoyEnLima(ahora);
  const resultado = await deps.usoChatbot.contar(empresa.id, quien, hoy, LIMITES_CHATBOT);

  const complejo = await obtenerVistaPublica(empresa, deps);
  if (resultado !== "ok") throw new LimiteDelChatbot(mensajeDeLimite(resultado), complejo.whatsapp);

  const pregunta = pedido.mensajes.at(-1)?.texto ?? "";
  const [tarifas, politicas, fichas, dias] = await Promise.all([
    deps.horarioDe(empresa).todasLasTarifas(),
    deps.politicasDe(empresa).obtener(),
    deps.conocimientoDe(empresa).listar(),
    Promise.all(fechasMencionadas(pregunta, hoy).map((fecha) => consultarDisponibilidad(fecha, empresa, deps, ahora).catch(() => null))),
  ]);

  const datos = contextoEnTexto({ complejo, tarifas, politicas, fichas, dias: dias.filter((dia) => dia !== null) });
  const mensajes = mensajesParaIA(instrucciones(complejo.nombre, hoy, datos), pedido.mensajes);

  try {
    return await deps.asistente.responder(mensajes);
  } catch (error) {
    console.error("El asistente no respondió", error);
    throw new ErrorDeNegocio("asistente_no_disponible", "El asistente no está disponible ahora. Escríbenos por WhatsApp o inténtalo en un momento.");
  }
}
