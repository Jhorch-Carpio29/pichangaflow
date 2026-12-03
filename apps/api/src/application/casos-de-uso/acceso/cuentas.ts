import type { Registro } from "@pichangaflow/shared";
import type { Dependencias, DireccionDe } from "../../dependencias";
import { obtenerEmpresaActual } from "../empresas/consultar-empresas";
import { emitirEnlace } from "./enlaces";

type Deps = Pick<Dependencias, "usuarios" | "hash" | "enlaces" | "tokens" | "correo" | "empresas">;

/**
 * Registra a un cliente. Si el correo ya existe no crea nada y solo le avisa por correo,
 * así la respuesta no revela qué correos tienen cuenta.
 */
export async function registrarCliente(datos: Registro, subdominio: string | null, direccionDe: DireccionDe, deps: Deps, ahora = new Date()) {
  const empresa = await obtenerEmpresaActual(subdominio, deps);
  const direccion = direccionDe(empresa.subdominio);
  const existente = await deps.usuarios.buscarPorCorreo(datos.correo);

  if (existente) {
    await deps.correo.enviar({
      para: datos.correo,
      asunto: "Ya tienes una cuenta en PichangaFlow",
      texto: "Alguien intentó crear una cuenta con tu correo. Si fuiste tú, ya puedes ingresar con tu contraseña de siempre. Si no la recuerdas, cámbiala con el botón.",
      enlace: `${direccion}/recuperar`,
      textoBoton: "Cambiar mi contraseña",
    });
    return;
  }

  const usuario = await deps.usuarios.crear({
    correo: datos.correo,
    nombre: datos.nombre,
    hashClave: await deps.hash.generar(datos.clave),
    correoConfirmado: false,
    aceptoDatosEn: ahora,
  });

  await emitirEnlace(
    {
      usuarioId: usuario.id,
      correo: usuario.correo,
      tipo: "confirmacion",
      empresaId: empresa.id,
      direccion,
      asunto: "Confirma tu correo",
      texto: `Hola, ${usuario.nombre}. Confirma tu correo para poder reservar.`,
    },
    deps,
    ahora,
  );
}

/** Envía un enlace para cambiar la contraseña. Responde igual exista o no la cuenta. */
export async function recuperarClave(correo: string, direccion: string, deps: Pick<Deps, "usuarios" | "enlaces" | "tokens" | "correo">, ahora = new Date()) {
  const usuario = await deps.usuarios.buscarPorCorreo(correo);

  if (!usuario) return;

  await emitirEnlace(
    {
      usuarioId: usuario.id,
      correo: usuario.correo,
      tipo: "recuperacion",
      empresaId: null,
      direccion,
      asunto: "Cambia tu contraseña",
      texto: "Usa este enlace en los próximos 30 minutos. Si no lo pediste, ignora este correo.",
    },
    deps,
    ahora,
  );
}
