import {
  HISTORIAL_POR_PAGINA,
  NOMBRE_ELIMINADO,
  type CambioPerfil,
  type ComplejoCliente,
  type FilaHistorial,
  type FiltrosHistorial,
  type Historial,
  type PendienteCuenta,
  type Perfil,
} from "@pichangaflow/shared";
import { LARGO_MINIMO_CLAVE, type Usuario } from "../../../domain/acceso/reglas";
import { correoEliminado } from "../../../domain/cuenta/cuenta";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias, DireccionDe } from "../../dependencias";
import { emitirEnlace } from "../acceso/enlaces";

export type ContextoCuenta = { usuario: Usuario; empresa: Empresa | null };

/** A cuántas empresas se consulta a la vez para el historial y los datos. */
const EN_PARALELO = 5;
/** Una vez anotado, no se vuelve a escribir en la base de control por un día. */
const UN_DIA_S = 24 * 60 * 60;
const SIN_CUENTA = "Tu sesión terminó. Ingresa de nuevo.";

async function enGrupos<Dato, Resultado>(datos: Dato[], trabajo: (dato: Dato) => Promise<Resultado>): Promise<PromiseSettledResult<Resultado>[]> {
  const resultados: PromiseSettledResult<Resultado>[] = [];
  for (let i = 0; i < datos.length; i += EN_PARALELO) resultados.push(...(await Promise.allSettled(datos.slice(i, i + EN_PARALELO).map(trabajo))));
  return resultados;
}

/** Las empresas del cliente que todavía existen, con su marca de favorito. */
async function empresasDelCliente(usuarioId: string, deps: Pick<Dependencias, "cuenta" | "empresas">) {
  const guardados = await deps.cuenta.complejos(usuarioId);
  const empresas = await Promise.all(guardados.map(async (guardado) => ({ ...guardado, empresa: await deps.empresas.buscarPorId(guardado.empresaId) })));
  return empresas.filter((fila): fila is typeof fila & { empresa: Empresa } => fila.empresa !== null);
}

const disponible = (empresa: Empresa) => empresa.estado === "activa";

// ——— Perfil (RF-CLI-01) ———

export async function verPerfil({ usuario }: ContextoCuenta, deps: Pick<Dependencias, "cuenta">, ahora = new Date()): Promise<Perfil> {
  const perfil = await deps.cuenta.perfil(usuario.id);
  if (!perfil) throw new ErrorDeNegocio("no_autenticado", SIN_CUENTA);
  return { ...perfil, correoPendiente: await deps.cuenta.correoPendiente(usuario.id, ahora) };
}

export async function guardarPerfil(cambio: CambioPerfil, contexto: ContextoCuenta, deps: Pick<Dependencias, "cuenta">): Promise<Perfil> {
  await deps.cuenta.guardarPerfil(contexto.usuario.id, cambio);
  return verPerfil(contexto, deps);
}

/** El correo solo cambia al abrir el enlace enviado al correo nuevo (FR-005). */
export async function pedirCambioCorreo(
  { correo }: { correo: string },
  contexto: ContextoCuenta,
  direccionDe: DireccionDe,
  deps: Pick<Dependencias, "usuarios" | "enlaces" | "tokens" | "correo">,
): Promise<void> {
  if (correo === contexto.usuario.correo) throw new ErrorDeNegocio("datos_invalidos", "Ese ya es tu correo.");
  if (await deps.usuarios.buscarPorCorreo(correo)) throw new ErrorDeNegocio("correo_en_uso", "Ese correo ya tiene otra cuenta.");

  const empresa = contexto.empresa;
  await emitirEnlace(
    {
      usuarioId: contexto.usuario.id,
      correo,
      tipo: "cambio_correo",
      empresaId: null,
      direccion: direccionDe(empresa?.subdominio ?? "admin"),
      asunto: "Confirma tu correo nuevo",
      texto: `Hola, ${contexto.usuario.nombre}. Pediste usar este correo en tu cuenta de PichangaFlow. Si no fuiste tú, ignora este mensaje: tu cuenta no cambia.`,
      dato: correo,
    },
    deps,
  );
}

/** Cambia la contraseña con la actual y cierra las demás sesiones (FR-006). */
export async function cambiarClave(
  { actual, nueva }: { actual: string; nueva: string },
  contexto: ContextoCuenta & { hashSesion: string },
  deps: Pick<Dependencias, "usuarios" | "hash" | "sesiones">,
): Promise<void> {
  const usuario = await deps.usuarios.buscarPorId(contexto.usuario.id);
  if (!usuario?.hashClave || !(await deps.hash.verificar(actual, usuario.hashClave))) throw new ErrorDeNegocio("clave_incorrecta", "Tu contraseña actual no es correcta.");
  if (nueva.length < LARGO_MINIMO_CLAVE) throw new ErrorDeNegocio("datos_invalidos", `La contraseña debe tener al menos ${LARGO_MINIMO_CLAVE} caracteres.`);

  await deps.usuarios.cambiarClave(usuario.id, await deps.hash.generar(nueva));
  await deps.sesiones.eliminarDeUsuario(usuario.id, undefined, contexto.hashSesion);
}

// ——— Complejos del cliente y favoritos ———

/** Anota la empresa en la lista del cliente para su historial. Con el candado, una sola escritura al día. */
export async function registrarComplejo(usuarioId: string, empresa: Empresa, deps: Pick<Dependencias, "cuenta" | "candado">, ahora = new Date()): Promise<void> {
  try {
    if (!(await deps.candado.tomar(`cliente-empresa:${usuarioId}:${empresa.id}`, "1", UN_DIA_S))) return;
    await deps.cuenta.registrarComplejo(usuarioId, empresa.id, ahora);
  } catch (error) {
    console.error("No se pudo anotar el complejo del cliente", error);
  }
}

export async function misComplejos({ usuario }: ContextoCuenta, direccionDe: DireccionDe, deps: Pick<Dependencias, "cuenta" | "empresas">): Promise<ComplejoCliente[]> {
  const filas = await empresasDelCliente(usuario.id, deps);
  return filas
    .map(({ empresa, favorito }) => ({
      id: empresa.id,
      nombre: empresa.nombre,
      subdominio: empresa.subdominio,
      logoUrl: empresa.logoClave ? `${direccionDe(empresa.subdominio)}/api/archivos/${empresa.logoClave}` : null,
      favorito,
      disponible: disponible(empresa),
    }))
    .sort((a, b) => Number(b.favorito) - Number(a.favorito) || a.nombre.localeCompare(b.nombre, "es"));
}

export async function marcarFavorito(empresaId: string, favorito: boolean, { usuario }: ContextoCuenta, deps: Pick<Dependencias, "cuenta" | "empresas">, ahora = new Date()) {
  const empresa = await deps.empresas.buscarPorId(empresaId);
  if (!empresa || !disponible(empresa)) throw new ErrorDeNegocio("empresa_no_encontrada", "No encontramos ese complejo.");
  await deps.cuenta.marcarFavorito(usuario.id, empresaId, favorito, ahora);
}

// ——— Historial de todos los complejos (RF-CLI-02) ———

/**
 * Reservas de todas las empresas del cliente, de la más nueva a la más vieja. Solo consulta las empresas de su
 * lista, de 5 en 5; cada una da hasta una página antes del cursor y se mezclan.
 */
export async function verHistorial(filtros: FiltrosHistorial, { usuario }: ContextoCuenta, deps: Pick<Dependencias, "cuenta" | "empresas" | "clienteEn">): Promise<Historial> {
  const empresas = (await empresasDelCliente(usuario.id, deps)).filter(({ empresa }) => !filtros.empresaId || empresa.id === filtros.empresaId);
  const [inicio, id] = filtros.antesDe?.split("|") ?? [];
  const antesDe = inicio && id ? { inicio: new Date(inicio), id } : undefined;

  const resultados = await enGrupos(empresas, async ({ empresa }) =>
    (await deps.clienteEn(empresa).historial(usuario.id, { anio: filtros.anio, antesDe, limite: HISTORIAL_POR_PAGINA + 1 })).map(
      (fila): FilaHistorial => ({
        ...fila,
        inicio: fila.inicio.toISOString(),
        fin: fila.fin.toISOString(),
        empresa: { id: empresa.id, nombre: empresa.nombre, subdominio: empresa.subdominio, disponible: disponible(empresa) },
      }),
    ),
  );

  const faltan = resultados.flatMap((resultado, i) => (resultado.status === "rejected" ? [empresas[i]?.empresa.nombre ?? "Un complejo"] : []));
  for (const resultado of resultados) if (resultado.status === "rejected") console.error("No se pudo leer el historial de una empresa", resultado.reason);

  const todas = resultados
    .flatMap((resultado) => (resultado.status === "fulfilled" ? resultado.value : []))
    .sort((a, b) => b.inicio.localeCompare(a.inicio) || b.id.localeCompare(a.id));
  const filas = todas.slice(0, HISTORIAL_POR_PAGINA);
  const ultima = filas.at(-1);
  return { filas, siguiente: todas.length > HISTORIAL_POR_PAGINA && ultima ? `${ultima.inicio}|${ultima.id}` : null, faltan };
}

// ——— Privacidad (RF-CLI-03, Ley 29733) ———

/** Todos los datos del cliente en un solo JSON: su perfil y lo suyo en cada complejo. */
export async function misDatos(contexto: ContextoCuenta, deps: Pick<Dependencias, "cuenta" | "empresas" | "clienteEn">, ahora = new Date()) {
  const perfil = await verPerfil(contexto, deps, ahora);
  const empresas = await empresasDelCliente(contexto.usuario.id, deps);
  const complejos = await Promise.all(
    empresas.map(async ({ empresa, favorito }) => ({ complejo: empresa.nombre, subdominio: empresa.subdominio, favorito, ...(await deps.clienteEn(empresa).exportar(contexto.usuario.id)) })),
  );
  return { generadoEn: ahora.toISOString(), perfil, complejos };
}

/**
 * Elimina la cuenta (FR-011): pide la contraseña y que no haya nada activo a futuro. Primero borra los datos
 * personales en cada complejo y al final la cuenta: si un complejo falla, la cuenta sigue y se puede reintentar.
 */
export async function eliminarCuenta(
  { clave }: { clave: string },
  contexto: ContextoCuenta,
  deps: Pick<Dependencias, "cuenta" | "empresas" | "clienteEn" | "usuarios" | "hash">,
  ahora = new Date(),
): Promise<void> {
  const usuario = await deps.usuarios.buscarPorId(contexto.usuario.id);
  if (!usuario?.hashClave || !(await deps.hash.verificar(clave, usuario.hashClave))) throw new ErrorDeNegocio("clave_incorrecta", "La contraseña no es correcta.");
  if (await deps.cuenta.tieneMembresiaActiva(usuario.id)) {
    throw new ErrorDeNegocio("es_personal", "Tu cuenta es parte del personal de un complejo. Pide al admin que te desactive antes de eliminarla.");
  }

  const empresas = await empresasDelCliente(usuario.id, deps);
  const pendientes: PendienteCuenta[] = (
    await Promise.all(empresas.map(async ({ empresa }) => (await deps.clienteEn(empresa).pendientes(usuario.id, ahora)).map((fila) => ({ ...fila, complejo: empresa.nombre }))))
  ).flat();
  if (pendientes.length > 0) throw new ErrorConPendientes(pendientes);

  for (const { empresa } of empresas) await deps.clienteEn(empresa).anonimizar(usuario.id, NOMBRE_ELIMINADO);
  await deps.cuenta.eliminar(usuario.id, correoEliminado(usuario.id), ahora);
}

/** El 409 de eliminar lleva la lista de lo que falta cancelar. */
export class ErrorConPendientes extends ErrorDeNegocio {
  constructor(readonly pendientes: PendienteCuenta[]) {
    super("tiene_pendientes", "Antes de eliminar tu cuenta, cancela tus reservas y eventos pendientes.");
  }
}
