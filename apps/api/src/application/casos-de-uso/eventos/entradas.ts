import type { Aforo, AnulacionEntrada, ConteoEntradas, Entrada, NuevasEntradas } from "@pichangaflow/shared";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import type { EntradaGuardada } from "../../puertos/entradas";
import { NO_ENCONTRADO, type ContextoEvento } from "./solicitudes";

type Deps = Pick<Dependencias, "eventosDe" | "entradasDe" | "sala">;

/** Quienes ven el aforo en vivo: el admin y los gariteros de la puerta (FR-018). */
const VEN_AFORO = ["admin_empresa", "garitero"];

const exigirAdmin = (contexto: ContextoEvento) => {
  if (contexto.rol !== "admin_empresa") throw new ErrorDeNegocio("sin_permiso", "Solo el administrador maneja las entradas.");
};

async function concierto(id: string, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe">) {
  const evento = await deps.eventosDe(contexto.empresa).buscar(id);
  if (!evento) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);
  if (evento.tipo !== "concierto" || evento.aforo === null) throw new ErrorDeNegocio("accion_no_permitida", "Solo los conciertos tienen entradas.");
  return { ...evento, aforo: evento.aforo };
}

const aEntrada = (entrada: EntradaGuardada): Entrada => ({
  id: entrada.id,
  codigo: entrada.codigo,
  tipo: entrada.tipo,
  estado: entrada.estado,
  usadaEn: entrada.usadaEn?.toISOString() ?? null,
  motivoAnulacion: entrada.motivoAnulacion,
});

/**
 * El admin genera entradas por tipo en un concierto confirmado, sin pasar el aforo (FR-015). Se suman a
 * las ya generadas; repetir la misma solicitud no genera de nuevo. Devuelve el aforo al día.
 */
export async function generarEntradas(eventoId: string, datos: NuevasEntradas, contexto: ContextoEvento, deps: Deps): Promise<Aforo> {
  exigirAdmin(contexto);
  const generadas = await deps.entradasDe(contexto.empresa).generar(eventoId, { id: datos.id, tipos: datos.tipos, usuarioId: contexto.usuario.id });
  if (!generadas) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);
  if (generadas.nuevo) await deps.sala.avisar(contexto.empresa.id, { tipo: "aforo", eventoId });
  return verAforo(eventoId, contexto, deps);
}

/** Las entradas del concierto para descargarlas (FR-016): el admin y el cliente que organiza el concierto. */
export async function listarEntradas(eventoId: string, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe" | "entradasDe">): Promise<Entrada[]> {
  const sinPermiso = "Solo el administrador y quien organiza el concierto ven sus entradas.";
  // El personal que nunca las ve no llega a saber si el evento existe.
  if (contexto.rol !== "admin_empresa" && contexto.rol !== "cliente") throw new ErrorDeNegocio("sin_permiso", sinPermiso);
  const evento = await concierto(eventoId, contexto, deps);
  const esOrganizador = contexto.rol === "cliente" && evento.cliente.usuarioId === contexto.usuario.id;
  if (contexto.rol !== "admin_empresa" && !esOrganizador) throw new ErrorDeNegocio("sin_permiso", "Solo el administrador y quien organiza el concierto ven sus entradas.");
  return (await deps.entradasDe(contexto.empresa).listar(eventoId)).map(aEntrada);
}

/** El admin anula una entrada perdida o duplicada: desde ahora se rechaza en la puerta (FR-017). */
export async function anularEntrada(id: string, datos: AnulacionEntrada, contexto: ContextoEvento, deps: Pick<Dependencias, "entradasDe" | "sala">): Promise<Entrada> {
  exigirAdmin(contexto);
  const anulada = await deps.entradasDe(contexto.empresa).anular(id, { motivo: datos.motivo, usuarioId: contexto.usuario.id });
  if (!anulada) throw new ErrorDeNegocio("recurso_no_encontrado", "No encontramos esa entrada.");
  await deps.sala.avisar(contexto.empresa.id, { tipo: "aforo", eventoId: anulada.eventoId });
  return aEntrada(anulada);
}

const conteoDe = (cantidad: number, usadas: number, anuladas: number): ConteoEntradas => ({ generadas: cantidad, usadas, anuladas, disponibles: cantidad - usadas - anuladas });

/** Generadas, usadas, anuladas y disponibles por tipo, y cuántas aún se pueden generar (FR-018). */
export async function verAforo(eventoId: string, contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe" | "entradasDe">): Promise<Aforo> {
  if (!VEN_AFORO.includes(contexto.rol)) throw new ErrorDeNegocio("sin_permiso", "Solo el administrador y la puerta ven el aforo.");
  const evento = await concierto(eventoId, contexto, deps);
  const tipos = await deps.entradasDe(contexto.empresa).conteo(eventoId);
  const suma = (campo: "cantidad" | "usadas" | "anuladas") => tipos.reduce((total, tipo) => total + tipo[campo], 0);
  return {
    eventoId,
    aforo: evento.aforo,
    porGenerar: evento.aforo - suma("cantidad"),
    tipos: tipos.map(({ nombre, cantidad, usadas, anuladas }) => ({ nombre, ...conteoDe(cantidad, usadas, anuladas) })),
    total: conteoDe(suma("cantidad"), suma("usadas"), suma("anuladas")),
  };
}
