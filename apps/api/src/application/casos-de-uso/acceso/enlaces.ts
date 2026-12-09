import type { TipoEnlace } from "@pichangaflow/shared";
import { LARGO_MINIMO_CLAVE, VIGENCIA_ENLACE_MS } from "../../../domain/acceso/reglas";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import type { MarcaCorreo } from "../../puertos/acceso";

type DatosEnlace = {
  usuarioId: string;
  correo: string;
  tipo: TipoEnlace;
  empresaId: string | null;
  /** Dirección donde se abrirá el enlace. */
  direccion: string;
  asunto: string;
  texto: string;
  marca?: MarcaCorreo;
  /** Solo en `cambio_correo`: el correo nuevo, que aún no es de la cuenta. */
  dato?: string;
};

type Deps = Pick<Dependencias, "enlaces" | "tokens" | "correo">;

const ENLACE_INVALIDO = "Este enlace ya se usó o venció. Pide uno nuevo.";

const TEXTO_BOTON: Record<TipoEnlace, string> = {
  invitacion: "Crear mi contraseña",
  confirmacion: "Confirmar mi correo",
  recuperacion: "Cambiar mi contraseña",
  cambio_correo: "Usar este correo",
};

const SIN_CLAVE: TipoEnlace[] = ["confirmacion", "cambio_correo"];

/** Crea un enlace de un solo uso y lo envía por correo. Invalida los anteriores del mismo tipo. */
export async function emitirEnlace(datos: DatosEnlace, deps: Deps, ahora = new Date()): Promise<void> {
  const token = deps.tokens.nuevo();

  await deps.enlaces.crear({
    hashToken: await deps.tokens.huella(token),
    usuarioId: datos.usuarioId,
    tipo: datos.tipo,
    empresaId: datos.empresaId,
    venceEn: new Date(ahora.getTime() + VIGENCIA_ENLACE_MS[datos.tipo]),
    dato: datos.dato ?? null,
  });

  await deps.correo.enviar({
    para: datos.correo,
    asunto: datos.asunto,
    texto: datos.texto,
    enlace: `${datos.direccion}/enlace?token=${token}`,
    textoBoton: TEXTO_BOTON[datos.tipo],
    marca: datos.marca,
  });
}

async function buscarVigente(token: string, deps: Pick<Dependencias, "enlaces" | "tokens">, ahora: Date) {
  const hashToken = await deps.tokens.huella(token);
  const enlace = await deps.enlaces.buscar(hashToken);

  if (!enlace || enlace.usadoEn || enlace.venceEn <= ahora) throw new ErrorDeNegocio("enlace_invalido", ENLACE_INVALIDO);

  return { hashToken, enlace };
}

/** Dice qué pide el enlace, sin usarlo, para mostrar el formulario correcto. */
export async function consultarEnlace(token: string, deps: Pick<Dependencias, "enlaces" | "tokens" | "usuarios">, ahora = new Date()) {
  const { enlace } = await buscarVigente(token, deps, ahora);
  const usuario = await deps.usuarios.buscarPorId(enlace.usuarioId);

  if (!usuario) throw new ErrorDeNegocio("enlace_invalido", ENLACE_INVALIDO);

  return { tipo: enlace.tipo, correo: enlace.tipo === "cambio_correo" && enlace.dato ? enlace.dato : usuario.correo };
}

/** Usa el enlace: acepta la invitación, confirma el correo o cambia la contraseña. */
export async function usarEnlace(
  { token, clave }: { token: string; clave?: string },
  deps: Pick<Dependencias, "enlaces" | "tokens" | "usuarios" | "hash" | "sesiones">,
  ahora = new Date(),
): Promise<TipoEnlace> {
  const { hashToken, enlace } = await buscarVigente(token, deps, ahora);
  const pideClave = !SIN_CLAVE.includes(enlace.tipo);

  if (pideClave && (!clave || clave.length < LARGO_MINIMO_CLAVE)) {
    throw new ErrorDeNegocio("datos_invalidos", `La contraseña debe tener al menos ${LARGO_MINIMO_CLAVE} caracteres.`);
  }

  // Marcar el uso primero evita que dos pestañas usen el mismo enlace a la vez.
  if (!(await deps.enlaces.marcarUsado(hashToken, ahora))) throw new ErrorDeNegocio("enlace_invalido", ENLACE_INVALIDO);

  if (enlace.tipo === "cambio_correo") {
    // El correo pudo ocuparse mientras el enlace esperaba.
    const otro = enlace.dato ? await deps.usuarios.buscarPorCorreo(enlace.dato) : null;
    if (!enlace.dato || (otro && otro.id !== enlace.usuarioId)) throw new ErrorDeNegocio("correo_en_uso", "Ese correo ya tiene otra cuenta.");
    await deps.usuarios.cambiarCorreo(enlace.usuarioId, enlace.dato);
  }

  if (pideClave && clave) await deps.usuarios.cambiarClave(enlace.usuarioId, await deps.hash.generar(clave));

  // Invitar o recuperar por correo también demuestra que el correo es suyo.
  await deps.usuarios.confirmarCorreo(enlace.usuarioId);

  if (enlace.tipo === "recuperacion" || enlace.tipo === "cambio_correo") await deps.sesiones.eliminarDeUsuario(enlace.usuarioId);

  return enlace.tipo;
}
