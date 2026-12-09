import { diasDelEvento, TIPOS_EVENTO, type AjusteTotal, type Choque, type ConsultaChoques, type DetalleEvento, type PagoEvento, type Evento, type EstadoEvento, type NuevoEvento, type SolicitudEvento, type TarifasEventos } from "@pichangaflow/shared";
import { sumarDias } from "../../../domain/complejo/turnos";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import { calcularAdelanto, calcularTotal, exigirTotal, rangoDelEvento, validarAforo, validarAjuste, validarDias, venceAdelanto } from "../../../domain/eventos/eventos";
import type { Dependencias } from "../../dependencias";
import type { ClienteDeEvento, EventoGuardado, NuevoEventoGuardado, PagoEventoGuardado } from "../../puertos/eventos";
import type { ContextoReserva } from "../reservas/comun";
import { notificar } from "../avisos/avisos";
import { registrarComplejo } from "../cuenta/cuenta";

export type ContextoEvento = ContextoReserva;

type Deps = Pick<Dependencias, "eventosDe" | "politicasDe" | "usuarios" | "mostradorDe" | "sala" | "cacheDisponibilidad" | "avisosDe" | "cuenta" | "candado">;

const formatoDia = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", timeZone: "UTC" });

/** "Campeonato del 5 al 7 de diciembre", para los avisos. */
export function eventoEnTexto(evento: Pick<EventoGuardado, "tipo" | "primerDia" | "ultimoDia">): string {
  const dia = (fecha: string) => formatoDia.format(new Date(`${fecha}T00:00:00Z`));
  const dias = evento.primerDia === evento.ultimoDia ? `el ${dia(evento.primerDia)}` : `del ${dia(evento.primerDia)} al ${dia(evento.ultimoDia)}`;
  return `${TIPOS_EVENTO[evento.tipo]} ${dias}`;
}

export const NO_ENCONTRADO = "No encontramos ese evento.";

const exigirAdmin = (contexto: ContextoEvento) => {
  if (contexto.rol !== "admin_empresa") throw new ErrorDeNegocio("sin_permiso", "Solo el administrador puede hacer esto.");
};

export function aEvento(guardado: EventoGuardado): Evento {
  const { cliente, venceEn, aprobadoEn: _aprobadoEn, creadoEn, ...resto } = guardado;
  return {
    ...resto,
    cliente: { nombre: cliente.nombre, correo: cliente.correo },
    dias: diasDelEvento(guardado.primerDia, guardado.ultimoDia),
    saldo: guardado.total - guardado.pagado,
    venceEn: venceEn?.toISOString() ?? null,
    creadoEn: creadoEn.toISOString(),
  };
}


const ALGUIEN = "Alguien del personal";

/** Los pagos con el nombre de quien cobró. */
export async function aPagos(guardados: PagoEventoGuardado[], deps: Pick<Dependencias, "usuarios">): Promise<PagoEvento[]> {
  const nombres = new Map<string, string>();
  for (const id of new Set(guardados.map(({ creadoPor }) => creadoPor))) nombres.set(id, (await deps.usuarios.buscarPorId(id))?.nombre ?? ALGUIEN);
  return guardados.map(({ id, monto, medio, creadoPor, creadoEn }) => ({ id, monto, medio, cobradoPor: nombres.get(creadoPor) ?? ALGUIEN, creadoEn: creadoEn.toISOString() }));
}

/** Tarifas por día de las canchas que se alquilan y la del complejo completo. Pública: la ve quien arma su pedido. */
export async function tarifasEventos(empresa: Empresa, deps: Pick<Dependencias, "eventosDe">): Promise<TarifasEventos> {
  const repositorio = deps.eventosDe(empresa);
  const [canchas, complejo] = await Promise.all([repositorio.canchasConTarifa(), repositorio.tarifaComplejo()]);
  return { canchas: canchas.filter(({ estado }) => estado !== "inactiva").map(({ id, nombre, tarifaDia }) => ({ id, nombre, tarifaDia })), complejo };
}

export async function fijarTarifaCancha(id: string, tarifaDia: number | null, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe">): Promise<void> {
  exigirAdmin(contexto);
  if (!(await deps.eventosDe(contexto.empresa).fijarTarifaCancha(id, tarifaDia, contexto.usuario.id))) {
    throw new ErrorDeNegocio("recurso_no_encontrado", "No encontramos esa cancha.");
  }
}

export async function fijarTarifaComplejo(tarifaDia: number | null, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe">): Promise<void> {
  exigirAdmin(contexto);
  await deps.eventosDe(contexto.empresa).fijarTarifaComplejo(tarifaDia, contexto.usuario.id);
}

/** Espacios pedidos con su tarifa y el total calculado (RF-EVE-04). */
async function espaciosYTotal(datos: SolicitudEvento, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe">) {
  const repositorio = deps.eventosDe(contexto.empresa);
  const todas = (await repositorio.canchasConTarifa()).filter(({ estado }) => estado !== "inactiva");
  const complejoCompleto = datos.canchas === "complejo";
  const elegidas = complejoCompleto
    ? []
    : [...new Set(datos.canchas as string[])].map((id) => {
        const cancha = todas.find((actual) => actual.id === id);
        if (!cancha) throw new ErrorDeNegocio("datos_invalidos", "Una de las canchas elegidas no existe.");
        return cancha;
      });
  const totalCalculado = calcularTotal({ primerDia: datos.primerDia, ultimoDia: datos.ultimoDia, complejoCompleto, tarifaComplejo: complejoCompleto ? await repositorio.tarifaComplejo() : null, canchas: elegidas });
  return {
    complejoCompleto,
    canchas: elegidas.map(({ id, tarifaDia }) => ({ id, tarifaDia })),
    /** Las canchas cuyos días se apartan: todas las del complejo si es completo. */
    canchaIds: complejoCompleto ? todas.map(({ id }) => id) : elegidas.map(({ id }) => id),
    totalCalculado,
  };
}

function datosComunes(datos: SolicitudEvento, cliente: ClienteDeEvento, creadoPor: string) {
  validarAforo(datos.tipo, datos.aforo);
  return {
    tipo: datos.tipo,
    cliente,
    contacto: datos.contacto,
    primerDia: datos.primerDia,
    ultimoDia: datos.ultimoDia,
    asistentes: datos.asistentes,
    aforo: datos.aforo ?? null,
    comentario: datos.comentario ?? null,
    creadoPor,
  };
}

/** Los días del evento cambiaron de dueño: la disponibilidad guardada se olvida y las pantallas se ponen al día. */
export async function avisarDias(contexto: ContextoEvento, evento: Pick<EventoGuardado, "primerDia" | "ultimoDia">, deps: Pick<Dependencias, "sala" | "cacheDisponibilidad">) {
  const fechas = Array.from({ length: diasDelEvento(evento.primerDia, evento.ultimoDia) }, (_, indice) => sumarDias(evento.primerDia, indice));
  await deps.cacheDisponibilidad.olvidar(contexto.empresa.id, fechas);
  for (const fecha of fechas) await deps.sala.avisar(contexto.empresa.id, { tipo: "disponibilidad", fecha });
}

/** El cliente con cuenta pide el alquiler: queda solicitado y no aparta días (RF-EVE-01, RF-EVE-02). */
export async function solicitarEvento(datos: SolicitudEvento, contexto: ContextoEvento, deps: Deps, ahora = new Date()): Promise<Evento> {
  if (contexto.rol !== "cliente") throw new ErrorDeNegocio("sin_permiso", "El personal registra los eventos desde el panel.");
  validarDias(datos.primerDia, ahora, false);
  const { complejoCompleto, canchas, totalCalculado } = await espaciosYTotal(datos, contexto, deps);

  const creado = await deps.eventosDe(contexto.empresa).crear({
    ...datosComunes(datos, { usuarioId: contexto.usuario.id, clienteMostradorId: null, nombre: contexto.usuario.nombre, correo: contexto.usuario.correo }, contexto.usuario.id),
    complejoCompleto,
    canchas,
    totalCalculado: totalCalculado ?? 0,
    total: totalCalculado ?? 0,
    motivoAjuste: null,
  });
  await deps.sala.avisar(contexto.empresa.id, { tipo: "eventos" });
  await notificar(contexto.empresa, { rol: "admin" }, "evento.solicitado", { evento: eventoEnTexto(creado) }, deps);
  await registrarComplejo(contexto.usuario.id, contexto.empresa, deps, ahora);
  return aEvento(creado);
}

/** El admin registra un acuerdo hecho en persona o por teléfono: nace aprobado y aparta sus días (RF-EVE-03). */
export async function registrarEvento(datos: NuevoEvento, contexto: ContextoEvento, deps: Deps, ahora = new Date()): Promise<Evento> {
  exigirAdmin(contexto);
  validarDias(datos.primerDia, ahora, true);
  const { complejoCompleto, canchas, canchaIds, totalCalculado } = await espaciosYTotal(datos, contexto, deps);
  if (totalCalculado === null && datos.total === undefined) {
    throw new ErrorDeNegocio("datos_invalidos", "Escribe el total acordado: esos espacios aún no tienen tarifa por día.");
  }
  if (totalCalculado !== null) validarAjuste(totalCalculado, datos.total, datos.motivoAjuste);
  const total = datos.total ?? totalCalculado ?? 0;
  exigirTotal(total);

  const cliente = await clienteDe(datos.cliente, contexto, deps);
  const { inicio, fin } = rangoDelEvento(datos.primerDia, datos.ultimoDia);
  const choques = await deps.eventosDe(contexto.empresa).choques({ canchaIds, inicio, fin, primerDia: datos.primerDia, ultimoDia: datos.ultimoDia });
  if (choques.length > 0) {
    throw new ErrorDeNegocio("turno_ocupado", `Hay ${choques.length === 1 ? "1 choque" : `${choques.length} choques`} en esos días: reprograma o cancela antes de registrar.`);
  }

  const politicas = await deps.politicasDe(contexto.empresa).obtener();
  const nuevo: NuevoEventoGuardado = {
    ...datosComunes(datos, cliente, contexto.usuario.id),
    complejoCompleto,
    canchas,
    totalCalculado: totalCalculado ?? total,
    total,
    motivoAjuste: total === (totalCalculado ?? total) ? null : (datos.motivoAjuste ?? null),
    aprobacion: { usuarioId: contexto.usuario.id, adelanto: calcularAdelanto(total, politicas.adelantoEventoPct), venceEn: venceAdelanto(ahora, politicas.plazoAdelantoDias), canchaIds, inicio, fin },
  };
  const creado = await deps.eventosDe(contexto.empresa).crear(nuevo);
  await deps.sala.avisar(contexto.empresa.id, { tipo: "eventos" });
  await avisarDias(contexto, creado, deps);
  return aEvento(creado);
}

async function clienteDe(cliente: NuevoEvento["cliente"], contexto: ContextoEvento, deps: Pick<Dependencias, "usuarios" | "mostradorDe">): Promise<ClienteDeEvento> {
  if (cliente.tipo === "cuenta") {
    const usuario = await deps.usuarios.buscarPorCorreo(cliente.correo);
    if (!usuario) throw new ErrorDeNegocio("persona_no_encontrada", "No hay una cuenta con ese correo. Regístralo como cliente de mostrador.");
    return { usuarioId: usuario.id, clienteMostradorId: null, nombre: usuario.nombre, correo: usuario.correo };
  }
  const deMostrador = await deps.mostradorDe(contexto.empresa).clientePorId(cliente.id);
  if (!deMostrador) throw new ErrorDeNegocio("persona_no_encontrada", "No encontramos a ese cliente.");
  return { usuarioId: null, clienteMostradorId: deMostrador.id, nombre: deMostrador.nombre, correo: deMostrador.correo };
}

/**
 * Lo que ya ocupa esos días (reservas, otros eventos, cierres y bloqueos), para avisar antes de pedir o registrar.
 * El cliente solo ve qué está ocupado; el personal ve de quién es.
 */
export async function verChoques(datos: ConsultaChoques, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe">): Promise<Choque[]> {
  const repositorio = deps.eventosDe(contexto.empresa);
  const todas = (await repositorio.canchasConTarifa()).filter(({ estado }) => estado !== "inactiva").map(({ id }) => id);
  const canchaIds = datos.canchas === "complejo" ? todas : datos.canchas.filter((id) => todas.includes(id));
  if (canchaIds.length === 0 || datos.ultimoDia < datos.primerDia) return [];
  const choques = await repositorio.choques({ canchaIds, ...rangoDelEvento(datos.primerDia, datos.ultimoDia), primerDia: datos.primerDia, ultimoDia: datos.ultimoDia });
  if (contexto.rol !== "cliente") return choques;
  return choques.map((choque) => ({ ...choque, id: "", detalle: choque.tipo === "evento" ? "Ya hay un evento" : choque.tipo === "reserva" ? "Reservada" : choque.detalle }));
}

/** Eventos del complejo por estado y mes, para el admin y el cajero. */
export async function listarEventos(filtro: { estado?: EstadoEvento; mes?: string }, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe">): Promise<Evento[]> {
  const desde = filtro.mes ? `${filtro.mes}-01` : undefined;
  const hasta = desde ? sumarDias(sumarDias(desde, 31).slice(0, 7) + "-01", -1) : undefined;
  return (await deps.eventosDe(contexto.empresa).listar({ estado: filtro.estado, desde, hasta })).map(aEvento);
}

export async function exigirEvento(id: string, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe">): Promise<EventoGuardado> {
  const evento = await deps.eventosDe(contexto.empresa).buscar(id);
  if (!evento) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);
  return evento;
}

/** El evento con lo que choca en sus días (si aún no los aparta) y sus pagos. */
export async function detalleEvento(id: string, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe" | "usuarios">): Promise<DetalleEvento> {
  const evento = await exigirEvento(id, contexto, deps);
  const choques =
    evento.estado === "solicitado"
      ? await deps.eventosDe(contexto.empresa).choques({
          canchaIds: evento.complejoCompleto ? (await deps.eventosDe(contexto.empresa).canchasConTarifa()).filter(({ estado }) => estado !== "inactiva").map(({ id: canchaId }) => canchaId) : evento.canchas.map(({ id: canchaId }) => canchaId),
          ...rangoDelEvento(evento.primerDia, evento.ultimoDia),
          primerDia: evento.primerDia,
          ultimoDia: evento.ultimoDia,
          sinEvento: evento.id,
        })
      : [];
  return { evento: aEvento(evento), choques, pagos: await aPagos(await deps.eventosDe(contexto.empresa).pagos(id), deps) };
}

/** Cambiar el total pide motivo y queda en la auditoría (RF-EVE-04). */
export async function ajustarTotal(id: string, datos: AjusteTotal, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe" | "sala">): Promise<Evento> {
  exigirAdmin(contexto);
  const ajustado = await deps.eventosDe(contexto.empresa).ajustarTotal(id, { ...datos, usuarioId: contexto.usuario.id });
  if (!ajustado) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);
  await deps.sala.avisar(contexto.empresa.id, { tipo: "eventos" });
  return aEvento(ajustado);
}
