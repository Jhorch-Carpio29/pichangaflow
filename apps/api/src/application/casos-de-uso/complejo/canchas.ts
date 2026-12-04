import { LIMITES_IMAGEN, type Cancha, type DatosCancha, type EstadoCancha, type ListaCanchas, type Posicion } from "@pichangaflow/shared";
import { ocupaCupo, posicionInicial, validarCambioDeEstado, validarCupo } from "../../../domain/complejo/cancha";
import { claveDeArchivo, urlDeArchivo, validarImagen } from "../../../domain/complejo/imagenes";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import type { CanchaGuardada } from "../../puertos/complejo";
import { avisarDisponibilidad, registrarCambio, type Contexto } from "./cambios";

type Deps = Pick<Dependencias, "canchasDe" | "complejoDe" | "archivos" | "cachePublica" | "cacheDisponibilidad" | "sala">;

const NO_ENCONTRADA = "No encontramos esa cancha.";

function aCancha({ fotos, ...cancha }: CanchaGuardada): Cancha {
  return { ...cancha, fotos: fotos.map(({ id, clave }) => ({ id, url: urlDeArchivo(clave) as string })) };
}

async function exigirCancha(id: string, empresa: Empresa, deps: Pick<Deps, "canchasDe">): Promise<CanchaGuardada> {
  const cancha = await deps.canchasDe(empresa).buscar(id);
  if (!cancha) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADA);
  return cancha;
}

/** Todas las canchas, incluidas las desactivadas, y el máximo que permite el plan. */
export async function listarCanchas(empresa: Empresa, deps: Pick<Deps, "canchasDe">): Promise<ListaCanchas> {
  const canchas = await deps.canchasDe(empresa).listar();
  return { canchas: canchas.map(aCancha), maximo: empresa.maxCanchas };
}

export async function crearCancha(datos: DatosCancha, contexto: Contexto, deps: Deps): Promise<Cancha> {
  const repositorio = deps.canchasDe(contexto.empresa);
  const canchas = await repositorio.listar();

  validarCupo(canchas.filter((cancha) => ocupaCupo(cancha.estado)).length, contexto.empresa.maxCanchas);

  const creada = await repositorio.crear(datos, posicionInicial(canchas.length));
  await registrarCambio(contexto, "cancha.crear", { despues: datos }, deps);
  await avisarDisponibilidad(contexto.empresa, deps);

  return aCancha(creada);
}

export async function editarCancha(id: string, datos: DatosCancha, contexto: Contexto, deps: Deps): Promise<void> {
  const { nombre, deporte, superficie, techada, capacidad } = await exigirCancha(id, contexto.empresa, deps);

  await deps.canchasDe(contexto.empresa).editar(id, datos);
  await registrarCambio(contexto, "cancha.editar", { antes: { id, nombre, deporte, superficie, techada, capacidad }, despues: { id, ...datos } }, deps);
  await avisarDisponibilidad(contexto.empresa, deps);
}

/** Mantenimiento la deja en gris; desactivarla la saca del público y libera su cupo. */
export async function cambiarEstadoCancha(id: string, estado: EstadoCancha, contexto: Contexto, deps: Deps): Promise<void> {
  const repositorio = deps.canchasDe(contexto.empresa);
  const cancha = await exigirCancha(id, contexto.empresa, deps);

  validarCambioDeEstado(cancha.estado, estado);

  if (!ocupaCupo(cancha.estado) && ocupaCupo(estado)) {
    const enUso = (await repositorio.listar()).filter((otra) => ocupaCupo(otra.estado)).length;
    validarCupo(enUso, contexto.empresa.maxCanchas);
  }

  await repositorio.cambiarEstado(id, estado);
  await registrarCambio(contexto, "cancha.estado", { antes: { id, estado: cancha.estado }, despues: { id, estado } }, deps);
  await avisarDisponibilidad(contexto.empresa, deps);
}

/** Guarda el plano entero. Solo acepta canchas de esta empresa. */
export async function guardarPlano(posiciones: readonly (Posicion & { id: string })[], contexto: Contexto, deps: Deps): Promise<void> {
  const repositorio = deps.canchasDe(contexto.empresa);
  const existentes = new Set((await repositorio.listar()).map((cancha) => cancha.id));

  if (posiciones.some((posicion) => !existentes.has(posicion.id))) {
    throw new ErrorDeNegocio("datos_invalidos", "Las canchas cambiaron. Recarga la página e inténtalo de nuevo.");
  }

  await repositorio.guardarPlano(posiciones);
  await registrarCambio(contexto, "cancha.plano", { despues: posiciones }, deps);
  await avisarDisponibilidad(contexto.empresa, deps);
}

export async function agregarFotoCancha(id: string, bytes: Uint8Array, contexto: Contexto, deps: Deps): Promise<{ id: string; url: string }> {
  const cancha = await exigirCancha(id, contexto.empresa, deps);

  if (cancha.fotos.length >= LIMITES_IMAGEN.fotosCancha) {
    throw new ErrorDeNegocio("limite_alcanzado", `Cada cancha puede tener hasta ${LIMITES_IMAGEN.fotosCancha} fotos. Quita una para subir otra.`);
  }

  const { tipo, extension } = validarImagen(bytes, LIMITES_IMAGEN.pesoFoto);
  const clave = claveDeArchivo(contexto.empresa.id, "canchas", crypto.randomUUID(), extension);

  await deps.archivos.guardar(clave, bytes, tipo);
  const foto = await deps.canchasDe(contexto.empresa).agregarFoto(id, clave);
  await registrarCambio(contexto, "cancha.foto.agregar", { despues: { id, clave } }, deps);

  return { id: foto.id, url: urlDeArchivo(clave) as string };
}

export async function quitarFotoCancha(id: string, fotoId: string, contexto: Contexto, deps: Deps): Promise<void> {
  const clave = await deps.canchasDe(contexto.empresa).quitarFoto(id, fotoId);

  if (!clave) throw new ErrorDeNegocio("recurso_no_encontrado", "Esa foto ya no existe.");

  await deps.archivos.borrar(clave);
  await registrarCambio(contexto, "cancha.foto.quitar", { antes: { id, clave } }, deps);
}
