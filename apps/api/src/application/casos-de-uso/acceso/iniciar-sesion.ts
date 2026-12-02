import { DURACION_SESION_MS, estaBloqueado, VENTANA_BLOQUEO_MS } from "../../../domain/acceso/reglas";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";

type DatosIngreso = { correo: string; clave: string; ip: string };

type Deps = Pick<Dependencias, "usuarios" | "sesiones" | "intentos" | "hash" | "tokens" | "auditoria">;

export async function iniciarSesion({ correo, clave, ip }: DatosIngreso, deps: Deps, ahora = new Date()) {
  const desde = new Date(ahora.getTime() - VENTANA_BLOQUEO_MS);

  if (estaBloqueado(await deps.intentos.contar({ correo, ip, desde }))) {
    throw new ErrorDeNegocio("acceso_bloqueado", "Demasiados intentos fallidos. Vuelve a intentarlo en 15 minutos.");
  }

  const usuario = await deps.usuarios.buscarPorCorreo(correo);
  // Sin usuario también se calcula un hash, para que el tiempo de respuesta no revele si el correo existe.
  const claveCorrecta = usuario ? await deps.hash.verificar(clave, usuario.hashClave) : (await deps.hash.generar(clave), false);

  if (!usuario || !claveCorrecta || !usuario.esAdminGlobal) {
    await deps.intentos.registrar({ correo, ip });
    throw new ErrorDeNegocio("credenciales_invalidas", "El correo o la contraseña no son correctos.");
  }

  await deps.intentos.limpiar(correo);

  const token = deps.tokens.nuevo();
  const venceEn = new Date(ahora.getTime() + DURACION_SESION_MS);

  await deps.sesiones.crear({ hashToken: await deps.tokens.huella(token), usuarioId: usuario.id, venceEn });
  await deps.auditoria.registrar({ usuarioId: usuario.id, accion: "ingreso", ip });

  return { token, venceEn, usuario: { nombre: usuario.nombre, correo: usuario.correo } };
}
