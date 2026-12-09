import { esquemaTurnoCaja } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { abrirTurno, cerrarTurno, detalleTurno, listarTurnos, movimientosDelTurno, registrarMovimiento, turnoActual } from "../../../apps/api/src/application/casos-de-uso/caja/turno";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { ADMIN, crearDobles, usuarioDePrueba } from "./dobles";

const AHORA = new Date("2030-01-07T08:00:00-05:00");

async function preparar() {
  const cajero = usuarioDePrueba("caja@ejemplo.pe", { hashClave: "hash:clave", nombre: "Carla Caja" });
  const otroCajero = usuarioDePrueba("caja2@ejemplo.pe", { hashClave: "hash:clave", nombre: "Pedro Caja" });
  const garitero = usuarioDePrueba("puerta@ejemplo.pe", { hashClave: "hash:clave" });
  const cliente = usuarioDePrueba("ana@ejemplo.pe", { hashClave: "hash:clave" });
  const duenio = usuarioDePrueba("dueno@ejemplo.pe", { hashClave: "hash:clave", nombre: "Dueño" });
  const dobles = crearDobles({ usuarios: [ADMIN, cajero, otroCajero, garitero, cliente, duenio] });
  dobles.reloj.ahora = AHORA;
  const empresa = await dobles.empresaActiva("canchas");
  for (const [usuario, rol] of [[cajero, "cajero"], [otroCajero, "cajero"], [garitero, "garitero"], [duenio, "admin_empresa"]] as const) {
    await dobles.deps.membresias.guardar({ usuarioId: usuario.id, empresaId: empresa.id, rol });
  }
  const como = (usuario: typeof cajero, rol = "cajero") => ({ empresa, usuario, rol });
  return { ...dobles, empresa, cajero, otroCajero, garitero, cliente, duenio, como };
}

describe("turno de caja (RF-CAJ-01, RF-CAJ-07, RF-CAJ-08)", () => {
  it("abre, anota un egreso y cierra con la diferencia (prueba independiente de la US1)", async () => {
    const { deps, cajero, como, cajaDe, empresa, sala } = await preparar();
    const contexto = como(cajero);

    expect(await turnoActual(contexto, deps, AHORA)).toBeNull();
    const abierto = await abrirTurno(10_000, contexto, deps, AHORA);
    expect(esquemaTurnoCaja.parse(abierto)).toMatchObject({ usuarioNombre: "Carla Caja", inicial: 10_000, estado: "abierto", esperado: { efectivo: 10_000, yape: 0, plin: 0 }, largo: false });

    const egreso = await registrarMovimiento({ tipo: "egreso", monto: 2_000, motivo: "Hielo" }, contexto, deps);
    expect(egreso).toMatchObject({ tipo: "egreso", medio: "efectivo", monto: -2_000, motivo: "Hielo" });
    expect((await turnoActual(contexto, deps, AHORA))?.esperado.efectivo).toBe(8_000);

    const cerrado = await cerrarTurno({ contado: { efectivo: 7_500, yape: 0, plin: 0 } }, contexto, deps, AHORA);
    expect(cerrado).toMatchObject({ estado: "cerrado", esperado: { efectivo: 8_000 }, contado: { efectivo: 7_500 }, diferencia: { efectivo: -500, yape: 0, plin: 0 } });
    expect(await turnoActual(contexto, deps, AHORA)).toBeNull();

    expect(cajaDe(empresa).datos.auditoria.map(({ accion }) => accion)).toEqual(["caja.abrir", "caja.egreso", "caja.cerrar"]);
    expect(sala.avisos.map(({ aviso }) => aviso)).toEqual([{ tipo: "caja" }, { tipo: "caja" }, { tipo: "caja" }]);
  });

  it("uno abierto por persona; sin turno no se anota ni se cierra", async () => {
    const { deps, cajero, otroCajero, como } = await preparar();

    await abrirTurno(0, como(cajero), deps);
    await expect(abrirTurno(0, como(cajero), deps)).rejects.toMatchObject({ codigo: "caja_abierta" });
    // Otra persona sí puede abrir su propia caja a la vez.
    await expect(abrirTurno(5_000, como(otroCajero), deps)).resolves.toMatchObject({ inicial: 5_000 });

    const sinTurno = como(usuarioDePrueba("nuevo@ejemplo.pe"));
    await expect(registrarMovimiento({ tipo: "ingreso", monto: 100, motivo: "Sencillo" }, sinTurno, deps)).rejects.toMatchObject({ codigo: "sin_turno_caja" });
    await expect(movimientosDelTurno(sinTurno, deps)).rejects.toMatchObject({ codigo: "sin_turno_caja" });
    await expect(cerrarTurno({ contado: { efectivo: 0, yape: 0, plin: 0 } }, sinTurno, deps)).rejects.toMatchObject({ codigo: "sin_turno_caja" });
  });

  it("un egreso no saca más efectivo del que hay y no deja rastro si falla", async () => {
    const { deps, cajero, como } = await preparar();
    await abrirTurno(1_000, como(cajero), deps);

    await expect(registrarMovimiento({ tipo: "egreso", monto: 1_500, motivo: "Hielo" }, como(cajero), deps)).rejects.toMatchObject({ codigo: "accion_no_permitida" });
    expect(await movimientosDelTurno(como(cajero), deps)).toEqual([]);
  });

  it("el admin ve todos los turnos; el cajero solo los suyos", async () => {
    const { deps, cajero, otroCajero, duenio, como } = await preparar();
    const turnoDeCarla = await abrirTurno(1_000, como(cajero), deps, AHORA);
    await abrirTurno(2_000, como(otroCajero), deps, AHORA);

    expect((await listarTurnos({}, como(duenio, "admin_empresa"), deps, AHORA)).map(({ usuarioNombre }) => usuarioNombre).sort()).toEqual(["Carla Caja", "Pedro Caja"]);
    expect((await listarTurnos({}, como(cajero), deps, AHORA)).map(({ usuarioNombre }) => usuarioNombre)).toEqual(["Carla Caja"]);

    expect((await detalleTurno(turnoDeCarla.id, como(duenio, "admin_empresa"), deps, AHORA)).turno.id).toBe(turnoDeCarla.id);
    await expect(detalleTurno(turnoDeCarla.id, como(otroCajero), deps, AHORA)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
    await expect(listarTurnos({ desde: new Date("2029-01-01"), hasta: new Date("2030-01-07") }, como(duenio, "admin_empresa"), deps)).rejects.toMatchObject({ codigo: "datos_invalidos" });
  });

  it("un turno abierto más de 16 horas sale como largo", async () => {
    const { deps, cajero, como } = await preparar();
    await abrirTurno(0, como(cajero), deps, AHORA);
    expect((await turnoActual(como(cajero), deps, new Date(AHORA.getTime() + 17 * 60 * 60 * 1000)))?.largo).toBe(true);
  });
});

describe("rutas de caja (cada rol)", () => {
  async function crearEntorno() {
    const base = await preparar();
    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => base.deps, confiaHostReenviado: () => false });
    const ingresar = async (correo: string) => {
      const respuesta = await app.request("/api/acceso/ingresar", {
        method: "POST",
        headers: { host: "canchas.localhost", "content-type": "application/json" },
        body: JSON.stringify({ correo, clave: "clave" }),
      });
      return respuesta.headers.get("set-cookie")?.split(";")[0] ?? "";
    };
    const pedir = (ruta: string, cookie: string, method = "GET", cuerpo?: object) =>
      app.request(ruta, { method, headers: { host: "canchas.localhost", cookie, "content-type": "application/json" }, body: cuerpo && method !== "GET" ? JSON.stringify(cuerpo) : undefined });
    return { ...base, ingresar, pedir };
  }

  it("el cajero abre, anota y cierra por la API", async () => {
    const { cajero, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cajero.correo);

    expect(await (await pedir("/api/caja/turno", cookie)).json()).toBeNull();
    expect((await pedir("/api/caja/turno/movimientos", cookie)).status).toBe(409);
    expect((await pedir("/api/caja/turno", cookie, "POST", { inicial: 10_000 })).status).toBe(201);
    expect((await pedir("/api/caja/turno", cookie, "POST", { inicial: 10_000 })).status).toBe(409);
    expect((await pedir("/api/caja/turno/movimientos", cookie, "POST", { tipo: "egreso", monto: 2_000, motivo: "Hielo" })).status).toBe(201);
    expect((await pedir("/api/caja/turno/movimientos", cookie, "POST", { tipo: "egreso", monto: -5, motivo: "Hielo" })).status).toBe(422);
    expect(((await (await pedir("/api/caja/turno/movimientos", cookie)).json()) as unknown[]).length).toBe(1);

    const cierre = await pedir("/api/caja/turno/cerrar", cookie, "POST", { contado: { efectivo: 8_000, yape: 0, plin: 0 } });
    expect(cierre.status).toBe(200);
    expect(await cierre.json()).toMatchObject({ estado: "cerrado", diferencia: { efectivo: 0 } });

    // El reloj de prueba está en 2030: se pide el rango de esa fecha.
    const rango = "desde=2030-01-06T00:00:00-05:00&hasta=2030-01-08T00:00:00-05:00";
    const turnos = (await (await pedir(`/api/caja/turnos?${rango}`, cookie)).json()) as { id: string }[];
    expect(turnos).toHaveLength(1);
    expect((await pedir(`/api/caja/turnos/${turnos[0]?.id}`, cookie)).status).toBe(200);
  });

  it("el cliente y el visitante no entran a la caja; el garitero solo a su propio turno, para la cochera (FR-023, 008 FR-028)", async () => {
    const { garitero, cliente, ingresar, pedir } = await crearEntorno();
    const cuerpo = { inicial: 0, contado: { efectivo: 0, yape: 0, plin: 0 } };
    const cookieCliente = await ingresar(cliente.correo);
    for (const [ruta, metodo] of [["/api/caja/turno", "GET"], ["/api/caja/turno", "POST"], ["/api/caja/turnos", "GET"], ["/api/caja/turno/cerrar", "POST"]] as const) {
      expect([ruta, (await pedir(ruta, cookieCliente, metodo, cuerpo)).status]).toEqual([ruta, 403]);
    }
    const cookieGaritero = await ingresar(garitero.correo);
    expect((await pedir("/api/caja/turno", cookieGaritero, "POST", cuerpo)).status).toBe(201);
    expect((await pedir("/api/caja/turno", cookieGaritero, "GET")).status).toBe(200);
    expect((await pedir("/api/caja/turnos", cookieGaritero, "GET")).status).toBe(403);
    expect((await pedir("/api/caja/turno", "")).status).toBe(401);
  });
});
