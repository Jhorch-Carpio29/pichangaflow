import { formatearSoles, type Evento, type RechazoEvento } from "@pichangaflow/shared";
import { marcaDe } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import { calcularAdelanto, exigirTotal, rangoDelEvento, validarDias, validarTransicionEvento, venceAdelanto } from "../../../domain/eventos/eventos";
import type { Dependencias, DireccionDe } from "../../dependencias";
import type { EventoGuardado } from "../../puertos/eventos";
import { notificar } from "../avisos/avisos";
import { aEvento, avisarDias, eventoEnTexto, exigirEvento, NO_ENCONTRADO, type ContextoEvento } from "./solicitudes";

type Deps = Pick<Dependencias, "eventosDe" | "politicasDe" | "sala" | "cacheDisponibilidad" | "correo" | "avisosDe">;

const exigirAdmin = (contexto: ContextoEvento) => {
  if (contexto.rol !== "admin_empresa") throw new ErrorDeNegocio("sin_permiso", "Solo el administrador puede aprobar o rechazar eventos.");
};

const formatoPlazo = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });
const formatoDia = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", timeZone: "UTC" });
const dias = (evento: EventoGuardado) => {
  const dia = (fecha: string) => formatoDia.format(new Date(`${fecha}T00:00:00Z`));
  return evento.primerDia === evento.ultimoDia ? `el ${dia(evento.primerDia)}` : `del ${dia(evento.primerDia)} al ${dia(evento.ultimoDia)}`;
};

/** Las canchas cuyos días aparta el evento: todas las activas si es el complejo completo. */
async function canchasDelEvento(evento: EventoGuardado, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe">) {
  if (!evento.complejoCompleto) return evento.canchas.map(({ id }) => id);
  return (await deps.eventosDe(contexto.empresa).canchasConTarifa()).filter(({ estado }) => estado !== "inactiva").map(({ id }) => id);
}

/**
 * Aprueba una solicitud sin choques: aparta sus días, fija el adelanto y su plazo, y avisa al cliente
 * (RF-EVE-05, RF-EVE-06). Si algo choca, no se aprueba y se dice cuántos choques hay.
 */
export async function aprobarEvento(id: string, contexto: ContextoEvento, direccionDe: DireccionDe, deps: Deps, ahora = new Date()): Promise<Evento> {
  exigirAdmin(contexto);
  const evento = await exigirEvento(id, contexto, deps);
  validarTransicionEvento(evento.estado, "aprobado");
  validarDias(evento.primerDia, ahora, true);
  exigirTotal(evento.total);

  const canchaIds = await canchasDelEvento(evento, contexto, deps);
  const { inicio, fin } = rangoDelEvento(evento.primerDia, evento.ultimoDia);
  const choques = await deps.eventosDe(contexto.empresa).choques({ canchaIds, inicio, fin, primerDia: evento.primerDia, ultimoDia: evento.ultimoDia, sinEvento: evento.id });
  if (choques.length > 0) {
    throw new ErrorDeNegocio("turno_ocupado", `Hay ${choques.length === 1 ? "1 choque" : `${choques.length} choques`} en esos días: reprograma o cancela antes de aprobar.`);
  }

  const politicas = await deps.politicasDe(contexto.empresa).obtener();
  const aprobado = await deps.eventosDe(contexto.empresa).aprobar(id, {
    usuarioId: contexto.usuario.id,
    adelanto: calcularAdelanto(evento.total, politicas.adelantoEventoPct),
    venceEn: venceAdelanto(ahora, politicas.plazoAdelantoDias),
    canchaIds,
    inicio,
    fin,
  });
  if (!aprobado) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);

  await deps.sala.avisar(contexto.empresa.id, { tipo: "eventos", eventoId: id });
  await avisarDias(contexto, aprobado, deps);
  await escribirAlCliente(
    aprobado,
    contexto,
    direccionDe,
    deps,
    `Tu evento fue aprobado`,
    `¡Buenas noticias, ${aprobado.cliente.nombre}! Aprobamos tu evento ${dias(aprobado)}. Total: ${formatearSoles(aprobado.total)}. Para confirmarlo, paga el adelanto de ${formatearSoles(aprobado.adelanto ?? 0)} hasta el ${aprobado.venceEn ? formatoPlazo.format(aprobado.venceEn) : "plazo indicado"}; si no, los días se liberan.`,
  );
  if (aprobado.cliente.usuarioId) await notificar(contexto.empresa, { usuarioId: aprobado.cliente.usuarioId }, "evento.aprobado", { evento: eventoEnTexto(aprobado) }, deps);
  return aEvento(aprobado);
}

/** Rechaza una solicitud con su motivo y se lo cuenta al cliente (RF-EVE-06). */
export async function rechazarEvento(id: string, datos: RechazoEvento, contexto: ContextoEvento, direccionDe: DireccionDe, deps: Deps): Promise<Evento> {
  exigirAdmin(contexto);
  const rechazado = await deps.eventosDe(contexto.empresa).rechazar(id, { motivo: datos.motivo, usuarioId: contexto.usuario.id });
  if (!rechazado) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);

  await deps.sala.avisar(contexto.empresa.id, { tipo: "eventos", eventoId: id });
  await escribirAlCliente(rechazado, contexto, direccionDe, deps, `No pudimos aceptar tu evento`, `Hola, ${rechazado.cliente.nombre}. No pudimos aceptar tu evento ${dias(rechazado)}: ${datos.motivo}.`);
  if (rechazado.cliente.usuarioId) {
    await notificar(contexto.empresa, { usuarioId: rechazado.cliente.usuarioId }, "evento.rechazado", { evento: eventoEnTexto(rechazado), motivo: datos.motivo }, deps);
  }
  return aEvento(rechazado);
}

/** Un correo que no sale no deshace la decisión: queda en el registro de errores. */
async function escribirAlCliente(evento: EventoGuardado, contexto: ContextoEvento, direccionDe: DireccionDe, deps: Pick<Dependencias, "correo">, asunto: string, texto: string) {
  if (!evento.cliente.correo) return;
  const direccion = direccionDe(contexto.empresa.subdominio);
  try {
    await deps.correo.enviar({
      para: evento.cliente.correo,
      asunto: `${asunto} en ${contexto.empresa.nombre}`,
      texto,
      enlace: `${direccion}/cuenta/eventos`,
      textoBoton: "Ver mis eventos",
      marca: marcaDe(contexto.empresa, direccion),
    });
  } catch (error) {
    console.error("No se pudo enviar el correo de la decisión del evento", error);
  }
}
