import { ajustarContraste, LIMITES_IMAGEN, type PerfilComplejo, type PerfilCompleto } from "@pichangaflow/shared";
import type { Usuario } from "../../../domain/acceso/reglas";
import { claveDeArchivo, urlDeArchivo, validarImagen } from "../../../domain/complejo/imagenes";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";

type Deps = Pick<Dependencias, "complejoDe" | "empresas" | "archivos" | "cachePublica">;

/** Quién cambia qué: cada cambio queda en la auditoría de la empresa y renueva la copia pública. */
type Contexto = { empresa: Empresa; usuario: Usuario };

async function registrarCambio({ empresa, usuario }: Contexto, accion: string, cambio: { antes?: unknown; despues?: unknown }, deps: Deps) {
  await deps.complejoDe(empresa).auditar({ usuarioId: usuario.id, accion, ...cambio });
  await deps.cachePublica.olvidar(empresa.id);
}

export async function obtenerPerfil(empresa: Empresa, deps: Pick<Deps, "complejoDe">): Promise<PerfilCompleto> {
  const repositorio = deps.complejoDe(empresa);
  const [perfil, fotos] = await Promise.all([repositorio.obtenerPerfil(), repositorio.listarFotos()]);

  return {
    ...perfil,
    nombre: empresa.nombre,
    colorMarca: empresa.colorMarca,
    logoUrl: urlDeArchivo(empresa.logoClave),
    fotos: fotos.map(({ id, clave }) => ({
      id,
      url: urlDeArchivo(clave) as string,
    })),
  };
}

/** Guarda el perfil. El nombre también cambia en la base de control, que usan el ingreso y los correos. */
export async function guardarPerfil(perfil: PerfilComplejo, contexto: Contexto, deps: Deps): Promise<void> {
  const repositorio = deps.complejoDe(contexto.empresa);
  const antes = await repositorio.obtenerPerfil();

  await repositorio.guardarPerfil(perfil);
  if (perfil.nombre !== contexto.empresa.nombre)
    await deps.empresas.actualizarMarca(contexto.empresa.id, {
      nombre: perfil.nombre,
    });

  await registrarCambio(contexto, "perfil.editar", { antes, despues: perfil }, deps);
}

/** Cambia el color. Si es muy claro, lo oscurece lo justo para que el texto blanco se lea. */
export async function cambiarColor(colorPedido: string, contexto: Contexto, deps: Deps): Promise<{ colorMarca: string; ajustado: boolean }> {
  const { color, ajustado } = ajustarContraste(colorPedido);

  await deps.empresas.actualizarMarca(contexto.empresa.id, {
    colorMarca: color,
  });
  await registrarCambio(contexto, "marca.color", { antes: contexto.empresa.colorMarca, despues: color }, deps);

  return { colorMarca: color, ajustado };
}

export async function cambiarLogo(bytes: Uint8Array, contexto: Contexto, deps: Deps): Promise<{ logoUrl: string }> {
  const { empresa } = contexto;
  const { tipo, extension } = validarImagen(bytes, LIMITES_IMAGEN.pesoLogo);
  const clave = claveDeArchivo(empresa.id, "logo", crypto.randomUUID(), extension);

  await deps.archivos.guardar(clave, bytes, tipo);
  await deps.empresas.actualizarMarca(empresa.id, { logoClave: clave });
  if (empresa.logoClave) await deps.archivos.borrar(empresa.logoClave);

  await registrarCambio(contexto, "marca.logo", { antes: empresa.logoClave, despues: clave }, deps);

  return { logoUrl: urlDeArchivo(clave) as string };
}

/** Sin logo, la marca vuelve a mostrar las iniciales. */
export async function quitarLogo(contexto: Contexto, deps: Deps): Promise<void> {
  const { empresa } = contexto;
  if (!empresa.logoClave) return;

  await deps.empresas.actualizarMarca(empresa.id, { logoClave: null });
  await deps.archivos.borrar(empresa.logoClave);
  await registrarCambio(contexto, "marca.logo", { antes: empresa.logoClave, despues: null }, deps);
}

export async function agregarFoto(bytes: Uint8Array, contexto: Contexto, deps: Deps): Promise<{ id: string; url: string }> {
  const repositorio = deps.complejoDe(contexto.empresa);

  if ((await repositorio.listarFotos()).length >= LIMITES_IMAGEN.fotosComplejo) {
    throw new ErrorDeNegocio("limite_alcanzado", `Puedes tener hasta ${LIMITES_IMAGEN.fotosComplejo} fotos. Quita una para subir otra.`);
  }

  const { tipo, extension } = validarImagen(bytes, LIMITES_IMAGEN.pesoFoto);
  const clave = claveDeArchivo(contexto.empresa.id, "fotos", crypto.randomUUID(), extension);

  await deps.archivos.guardar(clave, bytes, tipo);
  const foto = await repositorio.agregarFoto(clave);
  await registrarCambio(contexto, "perfil.foto.agregar", { despues: clave }, deps);

  return { id: foto.id, url: urlDeArchivo(clave) as string };
}

export async function quitarFoto(id: string, contexto: Contexto, deps: Deps): Promise<void> {
  const clave = await deps.complejoDe(contexto.empresa).quitarFoto(id);

  if (!clave) throw new ErrorDeNegocio("recurso_no_encontrado", "Esa foto ya no existe.");

  await deps.archivos.borrar(clave);
  await registrarCambio(contexto, "perfil.foto.quitar", { antes: clave }, deps);
}

/** El nuevo orden debe tener exactamente las mismas fotos. */
export async function ordenarFotos(ids: readonly string[], contexto: Contexto, deps: Deps): Promise<void> {
  const repositorio = deps.complejoDe(contexto.empresa);
  const actuales = (await repositorio.listarFotos()).map((foto) => foto.id);
  const mismas = ids.length === actuales.length && new Set(ids).size === ids.length && ids.every((id) => actuales.includes(id));

  if (!mismas) throw new ErrorDeNegocio("datos_invalidos", "Las fotos cambiaron. Recarga la página e inténtalo de nuevo.");

  await repositorio.ordenarFotos(ids);
  await registrarCambio(contexto, "perfil.foto.ordenar", { despues: ids }, deps);
}
