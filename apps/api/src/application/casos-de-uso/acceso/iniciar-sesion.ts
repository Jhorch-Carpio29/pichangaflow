import { duracionSesion, estaBloqueado, VENTANA_BLOQUEO_MS } from "../../../domain/acceso/reglas";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import { resolverRol } from "./sesion";

type DatosIngreso = { correo: string; clave: string; ip: string; subdominio: string | null };

type Deps = Pick<Dependencias, "usuarios" | "sesiones" | "intentos" | "hash" | "tokens" | "auditoria" | "empresas" | "membresias">;

const CREDENCIALES_INVALIDAS = "El correo o la contraseña no son correctos.";

export async function iniciarSesion({ correo, clave, ip, subdominio }: DatosIngreso, deps: Deps, ahora = new Date()) {
  if (!subdominio) {
    throw new ErrorDeNegocio("no_autenticado", "Ingresa desde la página de tu complejo.");
  }

  const desde = new Date(ahora.getTime() - VENTANA_BLOQUEO_MS);

  if (estaBloqueado(await deps.intentos.contar({ correo, ip, desde }))) {
    throw new ErrorDeNegocio("acceso_bloqueado", "Demasiados intentos fallidos. Vuelve a intentarlo en 15 minutos.");
  }

  const usuario = await deps.usuarios.buscarPorCorreo(correo);
  // Sin contraseña guardada también se calcula un hash, para que el tiempo no revele si la cuenta existe.
  const claveCorrecta = usuario?.hashClave ? await deps.hash.verificar(clave, usuario.hashClave) : (await deps.hash.generar(clave), false);
  const rol = usuario && claveCorrecta ? (await resolverRol(usuario, subdominio, deps)).rol : null;

  if (!usuario || !rol) {
    await deps.intentos.registrar({ correo, ip });
    throw new ErrorDeNegocio("credenciales_invalidas", CREDENCIALES_INVALIDAS);
  }

  await deps.intentos.limpiar(correo);

  const token = deps.tokens.nuevo();
  const venceEn = new Date(ahora.getTime() + duracionSesion(rol));

  await deps.sesiones.crear({ hashToken: await deps.tokens.huella(token), usuarioId: usuario.id, venceEn, ambito: subdominio });

  if (rol === "admin_global") await deps.auditoria.registrar({ usuarioId: usuario.id, accion: "ingreso", ip });

  return {
    token,
    venceEn,
    usuario: { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo, rol, correoConfirmado: usuario.correoConfirmado },
  };
}
