import { describe, expect, it } from "vitest";
import { recuperarClave, registrarCliente } from "../../../apps/api/src/application/casos-de-uso/acceso/cuentas";
import { consultarEnlace, usarEnlace } from "../../../apps/api/src/application/casos-de-uso/acceso/enlaces";
import { iniciarSesion } from "../../../apps/api/src/application/casos-de-uso/acceso/iniciar-sesion";
import { obtenerSesion } from "../../../apps/api/src/application/casos-de-uso/acceso/sesion";
import {
  desactivarPersonal,
  invitarAdminEmpresa,
  invitarPersonal,
  listarPersonal,
  reactivarPersonal,
  reenviarInvitacion,
} from "../../../apps/api/src/application/casos-de-uso/personal/gestionar-personal";
import { ACTOR, ADMIN, crearDobles, direccionDe, usuarioDePrueba } from "./dobles";

const CAJERO = { nombre: "Ana Cajera", correo: "ana@ejemplo.pe", dni: "12345678", rol: "cajero" as const };

async function preparar() {
  const dobles = crearDobles();
  const empresa = await dobles.empresaActiva("canchas");
  return { ...dobles, empresa };
}

describe("invitar personal", () => {
  it("crea la cuenta sin contraseña y envía una invitación al complejo", async () => {
    const { deps, empresa, correos } = await preparar();

    await invitarPersonal(CAJERO, empresa, direccionDe, deps);

    expect(await listarPersonal(empresa, deps)).toMatchObject([{ correo: CAJERO.correo, rol: "cajero", activa: true, cuentaActivada: false }]);
    expect(correos.at(-1)?.enlace).toMatch(/^http:\/\/canchas\.localhost:3000\/enlace\?token=/);
    expect(correos.at(-1)?.textoBoton).toBe("Crear mi contraseña");
  });

  it("guarda la ficha del trabajador solo con los datos llenados (013)", async () => {
    const { deps, empresa } = await preparar();
    const { esquemaInvitarPersonal } = await import("@pichangaflow/shared");
    const datos = esquemaInvitarPersonal.parse({ ...CAJERO, celular: "987654321", fechaNacimiento: "1990-05-20", sexo: "F", direccion: " Jr. Lima 123 ", distrito: "", provincia: "", departamento: "Ayacucho" });

    await invitarPersonal(datos, empresa, direccionDe, deps);
    await invitarPersonal({ ...CAJERO, correo: "beto@ejemplo.pe", rol: "garitero" }, empresa, direccionDe, deps);

    const [ana, beto] = await listarPersonal(empresa, deps);
    expect(ana?.ficha).toEqual({ celular: "987654321", fechaNacimiento: "1990-05-20", sexo: "F", direccion: "Jr. Lima 123", departamento: "Ayacucho" });
    expect(beto?.ficha).toBeNull();
    expect(esquemaInvitarPersonal.safeParse({ ...CAJERO, celular: "123" }).success).toBe(false);
  });

  it("con la invitación crea su contraseña e ingresa como cajero", async () => {
    const { deps, empresa, ultimoToken } = await preparar();
    await invitarPersonal(CAJERO, empresa, direccionDe, deps);
    const token = ultimoToken();

    expect(await consultarEnlace(token, deps)).toEqual({ tipo: "invitacion", correo: CAJERO.correo });
    expect(await usarEnlace({ token, clave: "clave-segura" }, deps)).toBe("invitacion");

    const { usuario } = await iniciarSesion({ correo: CAJERO.correo, clave: "clave-segura", ip: "1.1.1.1", subdominio: "canchas" }, deps);
    expect(usuario).toMatchObject({ rol: "cajero", correoConfirmado: true });
  });

  it("no acepta a alguien que ya es personal", async () => {
    const { deps, empresa } = await preparar();
    await invitarPersonal(CAJERO, empresa, direccionDe, deps);

    await expect(invitarPersonal(CAJERO, empresa, direccionDe, deps)).rejects.toMatchObject({ codigo: "personal_duplicado" });
  });

  it("a quien ya tiene cuenta solo le avisa, sin cambiar su contraseña", async () => {
    const { deps, empresa, correos, usuarios } = await preparar();
    usuarios.push(usuarioDePrueba(CAJERO.correo, { hashClave: "hash:suya" }));

    await invitarPersonal(CAJERO, empresa, direccionDe, deps);

    expect(correos.at(-1)).toMatchObject({ enlace: "http://canchas.localhost:3000/ingresar?bienvenida=equipo", textoBoton: "Ingresar" });
    expect(usuarios.at(-1)?.hashClave).toBe("hash:suya");
  });
});

describe("gestionar personal", () => {
  async function conCajero() {
    const dobles = await preparar();
    await invitarPersonal(CAJERO, dobles.empresa, direccionDe, dobles.deps);
    await usarEnlace({ token: dobles.ultimoToken(), clave: "clave-segura" }, dobles.deps);
    const cajero = dobles.usuarios.find((usuario) => usuario.correo === CAJERO.correo);
    return { ...dobles, cajero: cajero as NonNullable<typeof cajero> };
  }

  it("desactivar cierra sus sesiones en ese complejo al instante", async () => {
    const { deps, empresa, cajero } = await conCajero();
    const { token } = await iniciarSesion({ correo: CAJERO.correo, clave: "clave-segura", ip: "1.1.1.1", subdominio: "canchas" }, deps);

    await desactivarPersonal(cajero.id, empresa, ADMIN, deps);

    await expect(obtenerSesion(token, "canchas", deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
    expect((await listarPersonal(empresa, deps))[0]?.activa).toBe(false);
  });

  it("nadie puede desactivarse a sí mismo", async () => {
    const { deps, empresa, cajero } = await conCajero();

    await expect(desactivarPersonal(cajero.id, empresa, cajero, deps)).rejects.toMatchObject({ codigo: "accion_no_permitida" });
  });

  it("reactiva a una persona", async () => {
    const { deps, empresa, cajero } = await conCajero();
    await desactivarPersonal(cajero.id, empresa, ADMIN, deps);

    await reactivarPersonal(cajero.id, empresa, deps);

    expect((await listarPersonal(empresa, deps))[0]?.activa).toBe(true);
  });

  it("no reenvía la invitación a quien ya activó su cuenta", async () => {
    const { deps, empresa, cajero } = await conCajero();

    await expect(reenviarInvitacion(cajero.id, empresa, direccionDe, deps)).rejects.toMatchObject({ codigo: "accion_no_permitida" });
  });

  it("reenviar invalida el enlace anterior", async () => {
    const { deps, empresa, ultimoToken, usuarios } = await preparar();
    await invitarPersonal(CAJERO, empresa, direccionDe, deps);
    const anterior = ultimoToken();
    const pendiente = usuarios.find((usuario) => usuario.correo === CAJERO.correo);

    await reenviarInvitacion(pendiente?.id ?? "", empresa, direccionDe, deps);

    await expect(consultarEnlace(anterior, deps)).rejects.toMatchObject({ codigo: "enlace_invalido" });
    await expect(consultarEnlace(ultimoToken(), deps)).resolves.toMatchObject({ tipo: "invitacion" });
  });

  it("avisa si la persona no es del complejo", async () => {
    const { deps, empresa } = await preparar();

    await expect(reactivarPersonal(crypto.randomUUID(), empresa, deps)).rejects.toMatchObject({ codigo: "persona_no_encontrada" });
  });
});

describe("Admin de empresa", () => {
  it("el Admin Global lo invita y queda con su rol", async () => {
    const { deps, empresa, ultimoToken, auditoria } = await preparar();

    await invitarAdminEmpresa(empresa.id, { nombre: "Luis Dueño", correo: "luis@ejemplo.pe" }, ACTOR, direccionDe, deps);
    await usarEnlace({ token: ultimoToken(), clave: "clave-segura" }, deps);
    const { usuario } = await iniciarSesion({ correo: "luis@ejemplo.pe", clave: "clave-segura", ip: "1.1.1.1", subdominio: "canchas" }, deps);

    expect(usuario.rol).toBe("admin_empresa");
    expect(auditoria.at(-1)?.accion).toBe("empresa.invitacion_admin");
  });

  it("solo en empresas activas", async () => {
    const { deps, empresa } = await preparar();
    await deps.empresas.cambiarEstado(empresa.id, "suspendida");

    await expect(invitarAdminEmpresa(empresa.id, { nombre: "Luis", correo: "luis@ejemplo.pe" }, ACTOR, direccionDe, deps)).rejects.toMatchObject({
      codigo: "accion_no_permitida",
    });
  });
});

describe("enlaces de un solo uso", () => {
  it("no sirven dos veces", async () => {
    const { deps, empresa, ultimoToken } = await preparar();
    await invitarPersonal(CAJERO, empresa, direccionDe, deps);
    const token = ultimoToken();

    await usarEnlace({ token, clave: "clave-segura" }, deps);

    await expect(usarEnlace({ token, clave: "otra-clave" }, deps)).rejects.toMatchObject({ codigo: "enlace_invalido" });
  });

  it("vencen a tiempo", async () => {
    const { deps, empresa, ultimoToken } = await preparar();
    await invitarPersonal(CAJERO, empresa, direccionDe, deps);

    const despues = new Date(Date.now() + 8 * 24 * 60 * 60 * 1_000);

    await expect(usarEnlace({ token: ultimoToken(), clave: "clave-segura" }, deps, despues)).rejects.toMatchObject({ codigo: "enlace_invalido" });
  });

  it("piden una contraseña válida antes de gastarse", async () => {
    const { deps, empresa, ultimoToken } = await preparar();
    await invitarPersonal(CAJERO, empresa, direccionDe, deps);
    const token = ultimoToken();

    await expect(usarEnlace({ token, clave: "corta" }, deps)).rejects.toMatchObject({ codigo: "datos_invalidos" });
    await expect(usarEnlace({ token, clave: "clave-segura" }, deps)).resolves.toBe("invitacion");
  });

  it("rechazan un token desconocido", async () => {
    const { deps } = await preparar();

    await expect(consultarEnlace("no-existe", deps)).rejects.toMatchObject({ codigo: "enlace_invalido" });
  });
});

describe("cuentas de cliente", () => {
  const registro = { nombre: "Pedro Jugador", correo: "pedro@ejemplo.pe", clave: "clave-segura", aceptaDatos: true as const };

  it("registra, confirma el correo y sirve en otros complejos", async () => {
    const { deps, ultimoToken, empresaActiva } = await preparar();
    await empresaActiva("otra");

    await registrarCliente(registro, "canchas", direccionDe, deps);
    const antes = await iniciarSesion({ correo: registro.correo, clave: registro.clave, ip: "1.1.1.1", subdominio: "otra" }, deps);
    await usarEnlace({ token: ultimoToken() }, deps);
    const despues = await iniciarSesion({ correo: registro.correo, clave: registro.clave, ip: "1.1.1.1", subdominio: "otra" }, deps);

    expect(antes.usuario).toMatchObject({ rol: "cliente", correoConfirmado: false });
    expect(despues.usuario.correoConfirmado).toBe(true);
  });

  it("con un correo existente no crea otra cuenta y solo avisa", async () => {
    const { deps, correos, usuarios } = await preparar();
    const total = usuarios.length;

    await registrarCliente({ ...registro, correo: ADMIN.correo }, "canchas", direccionDe, deps);

    expect(usuarios).toHaveLength(total);
    expect(correos.at(-1)?.asunto).toBe("Ya tienes una cuenta en PichangaFlow");
  });

  it("solo se registra en un complejo activo", async () => {
    const { deps } = await preparar();

    await expect(registrarCliente(registro, "no-existe", direccionDe, deps)).rejects.toMatchObject({ codigo: "empresa_no_encontrada" });
  });
});

describe("recuperar la contraseña", () => {
  it("cambia la contraseña y cierra las demás sesiones", async () => {
    const { deps, ultimoToken } = await preparar();
    const { token: sesionAnterior } = await iniciarSesion({ correo: ADMIN.correo, clave: "clave-correcta", ip: "1.1.1.1", subdominio: "admin" }, deps);

    await recuperarClave(ADMIN.correo, direccionDe("admin"), deps);
    await usarEnlace({ token: ultimoToken(), clave: "clave-nueva-1" }, deps);

    await expect(obtenerSesion(sesionAnterior, "admin", deps)).rejects.toMatchObject({ codigo: "no_autenticado" });
    await expect(iniciarSesion({ correo: ADMIN.correo, clave: "clave-nueva-1", ip: "1.1.1.1", subdominio: "admin" }, deps)).resolves.toBeTruthy();
  });

  it("no envía nada si la cuenta no existe", async () => {
    const { deps, correos } = await preparar();

    await recuperarClave("nadie@ejemplo.pe", direccionDe("admin"), deps);

    expect(correos).toEqual([]);
  });

  it("el enlace vence a los 30 minutos", async () => {
    const { deps, ultimoToken } = await preparar();
    await recuperarClave(ADMIN.correo, direccionDe("admin"), deps);

    const despues = new Date(Date.now() + 31 * 60 * 1_000);

    await expect(usarEnlace({ token: ultimoToken(), clave: "clave-nueva-1" }, deps, despues)).rejects.toMatchObject({ codigo: "enlace_invalido" });
  });
});
