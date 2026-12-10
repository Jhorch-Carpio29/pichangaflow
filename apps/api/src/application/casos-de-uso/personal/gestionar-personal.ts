import type { FichaPersonal, InvitarAdmin, InvitarPersonal, Persona, RolPersonal } from "@pichangaflow/shared";
import type { Usuario } from "../../../domain/acceso/reglas";
import { marcaDe, type Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias, DireccionDe } from "../../dependencias";
import { emitirEnlace } from "../acceso/enlaces";
import { obtenerEmpresa } from "../empresas/consultar-empresas";

type Deps = Pick<Dependencias, "usuarios" | "membresias" | "enlaces" | "tokens" | "correo" | "sesiones">;

const NOMBRE_ROL: Record<RolPersonal, string> = {
  admin_empresa: "Admin de empresa",
  cajero: "Cajero",
  garitero: "Garitero",
};

/** El plan fija cuántas personas del personal pueden estar activas (RF-AG-08). */
async function exigirCupoDePersonal(empresa: Empresa, deps: Pick<Deps, "membresias">) {
  const activas = (await deps.membresias.listarPersonal(empresa.id)).filter((persona) => persona.activa).length;
  if (activas >= empresa.maxPersonal) {
    throw new ErrorDeNegocio("limite_alcanzado", `Tu plan permite ${empresa.maxPersonal} personas activas en el personal. Desactiva a alguien o pide un plan mayor.`);
  }
}

/** Busca la cuenta del correo o crea una sin contraseña, que se completa con la invitación. */
async function cuentaPara(datos: { nombre: string; correo: string; dni?: string }, deps: Deps): Promise<Usuario> {
  const existente = await deps.usuarios.buscarPorCorreo(datos.correo);
  if (existente) return existente;

  return deps.usuarios.crear({ ...datos, hashClave: null, correoConfirmado: false });
}

/** Invita a crear la contraseña o, si la persona ya tiene cuenta, solo le avisa de su nuevo rol. */
async function avisarRol(usuario: Usuario, rol: RolPersonal, empresa: Empresa, direccion: string, deps: Deps) {
  const texto = `Te agregaron como ${NOMBRE_ROL[rol]} en ${empresa.nombre}.`;
  const marca = marcaDe(empresa, direccion);

  if (usuario.hashClave) {
    await deps.correo.enviar({
      para: usuario.correo,
      asunto: `Ahora eres parte de ${empresa.nombre}`,
      texto: `${texto} Ingresa con tu correo y tu contraseña de siempre. Si no la recuerdas, usa la opción "¿Olvidaste tu contraseña?".`,
      enlace: `${direccion}/ingresar?bienvenida=equipo`,
      textoBoton: "Ingresar",
      marca,
    });
    return;
  }

  await emitirEnlace(
    {
      usuarioId: usuario.id,
      correo: usuario.correo,
      tipo: "invitacion",
      empresaId: empresa.id,
      direccion,
      asunto: `Te invitaron a ${empresa.nombre}`,
      texto: `${texto} Crea tu contraseña en los próximos 7 días.`,
      marca,
    },
    deps,
  );
}

/** Solo los datos opcionales del trabajador que se llenaron; `undefined` si ninguno. */
function fichaDe({ celular, fechaNacimiento, sexo, direccion, distrito, provincia, departamento }: InvitarPersonal): FichaPersonal | undefined {
  const ficha = Object.fromEntries(Object.entries({ celular, fechaNacimiento, sexo, direccion, distrito, provincia, departamento }).filter(([, valor]) => valor !== undefined));
  return Object.keys(ficha).length > 0 ? (ficha as FichaPersonal) : undefined;
}

export function listarPersonal(empresa: Empresa, deps: Pick<Deps, "membresias">): Promise<Persona[]> {
  return deps.membresias.listarPersonal(empresa.id);
}

export async function invitarPersonal(datos: InvitarPersonal, empresa: Empresa, direccionDe: DireccionDe, deps: Deps): Promise<void> {
  await exigirCupoDePersonal(empresa, deps);
  const usuario = await cuentaPara(datos, deps);

  if (await deps.membresias.buscar(usuario.id, empresa.id)) {
    throw new ErrorDeNegocio("personal_duplicado", "Esa persona ya es parte del personal de este complejo.");
  }

  await deps.membresias.guardar({ usuarioId: usuario.id, empresaId: empresa.id, rol: datos.rol, ficha: fichaDe(datos) });
  await avisarRol(usuario, datos.rol, empresa, direccionDe(empresa.subdominio), deps);
}

async function exigirPersona(usuarioId: string, empresa: Empresa, deps: Deps) {
  const [usuario, membresia] = await Promise.all([deps.usuarios.buscarPorId(usuarioId), deps.membresias.buscar(usuarioId, empresa.id)]);

  if (!usuario || !membresia) throw new ErrorDeNegocio("persona_no_encontrada", "No encontramos a esa persona en tu personal.");

  return { usuario, membresia };
}

/** Desactiva a una persona y cierra al instante sus sesiones en este complejo. */
export async function desactivarPersonal(usuarioId: string, empresa: Empresa, actor: Usuario, deps: Deps): Promise<void> {
  if (usuarioId === actor.id) throw new ErrorDeNegocio("accion_no_permitida", "No puedes desactivar tu propia cuenta.");

  await exigirPersona(usuarioId, empresa, deps);
  await deps.membresias.cambiarActiva(usuarioId, empresa.id, false);
  await deps.sesiones.eliminarDeUsuario(usuarioId, empresa.subdominio);
}

export async function reactivarPersonal(usuarioId: string, empresa: Empresa, deps: Deps): Promise<void> {
  const { membresia } = await exigirPersona(usuarioId, empresa, deps);
  if (!membresia.activa) await exigirCupoDePersonal(empresa, deps);
  await deps.membresias.cambiarActiva(usuarioId, empresa.id, true);
}

export async function reenviarInvitacion(usuarioId: string, empresa: Empresa, direccionDe: DireccionDe, deps: Deps): Promise<void> {
  const { usuario, membresia } = await exigirPersona(usuarioId, empresa, deps);

  if (usuario.hashClave) throw new ErrorDeNegocio("accion_no_permitida", "Esa persona ya activó su cuenta.");

  await avisarRol(usuario, membresia.rol, empresa, direccionDe(empresa.subdominio), deps);
}

/** El Admin Global asigna o reinvita al Admin de una empresa (RF-AG-01 y RF-AG-05). */
export async function invitarAdminEmpresa(
  empresaId: string,
  datos: InvitarAdmin,
  actor: { usuarioId: string; ip: string },
  direccionDe: DireccionDe,
  deps: Deps & Pick<Dependencias, "empresas" | "auditoria">,
): Promise<void> {
  const empresa = await obtenerEmpresa(empresaId, deps);

  if (empresa.estado !== "activa") throw new ErrorDeNegocio("accion_no_permitida", "Solo se puede invitar al admin de una empresa activa.");

  const usuario = await cuentaPara(datos, deps);

  await deps.membresias.guardar({ usuarioId: usuario.id, empresaId: empresa.id, rol: "admin_empresa" });
  await avisarRol(usuario, "admin_empresa", empresa, direccionDe(empresa.subdominio), deps);
  await deps.auditoria.registrar({ ...actor, accion: "empresa.invitacion_admin", despues: { empresaId, correo: datos.correo } });
}
