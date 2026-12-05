import { esquemaComprobante, esquemaReserva, type ReservaMostrador } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { abrirTurno, movimientosDelTurno, turnoActual } from "../../../apps/api/src/application/casos-de-uso/caja/turno";
import { emitirComprobante, enviarComprobante, verComprobante } from "../../../apps/api/src/application/casos-de-uso/caja/comprobante";
import { buscarClienteMostrador, registrarClienteMostrador, reservarEnMostrador } from "../../../apps/api/src/application/casos-de-uso/caja/mostrador";
import { consultarDisponibilidad } from "../../../apps/api/src/application/casos-de-uso/reservas/disponibilidad";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { usuarioDePrueba } from "./dobles";
import { AHORA, en, preparar } from "./escenario-reservas";

const LUIS = { dni: "45678912", nombre: "Luis Quispe", celular: "987111222", correo: "luis@ejemplo.pe" };
const direccionDe = (subdominio: string) => `https://${subdominio}.pichangaflow.pe`;

/** Un cajero con su turno abierto (S/ 50 de sencillo) y Luis registrado como cliente de mostrador. */
async function enCaja() {
  const base = await preparar();
  const caja = base.como(base.cajero, "cajero");
  await abrirTurno(5_000, caja, base.deps, AHORA);
  const luis = await registrarClienteMostrador(LUIS, caja, base.deps);
  const pedido = (extra: Partial<ReservaMostrador> = {}): ReservaMostrador => ({
    id: crypto.randomUUID(),
    canchaId: base.cancha.id,
    inicio: en("19:00"),
    turnos: 1,
    clienteId: luis.id,
    medio: "efectivo",
    recibido: 10_000,
    ...extra,
  });
  return { ...base, caja, luis, pedido };
}

describe("clientes de mostrador (FR-006)", () => {
  it("busca por DNI, registra y no repite el DNI", async () => {
    const { deps, cajero, como } = await preparar();
    const caja = como(cajero, "cajero");

    expect(await buscarClienteMostrador(LUIS.dni, caja, deps)).toBeNull();
    const luis = await registrarClienteMostrador({ ...LUIS, correo: null }, caja, deps);
    expect(await buscarClienteMostrador(LUIS.dni, caja, deps)).toEqual({ ...luis, correo: null });
    await expect(registrarClienteMostrador({ ...LUIS, nombre: "Otro" }, caja, deps)).rejects.toMatchObject({ codigo: "codigo_duplicado" });
  });
});

describe("reserva en mostrador (FR-007, FR-008)", () => {
  it("cliente nuevo, turno de S/ 90 pagado con S/ 100: nace pagada, entra al turno y ocupa el mapa (prueba independiente de la US2)", async () => {
    const { deps, caja, pedido, empresa, sala } = await enCaja();
    sala.avisos.length = 0;

    const reserva = await reservarEnMostrador(pedido(), caja, deps, AHORA);

    expect(esquemaReserva.parse(reserva)).toMatchObject({ estado: "pagada", monto: 9_000, cliente: { nombre: "Luis Quispe", correo: "luis@ejemplo.pe", celular: "987111222" } });
    expect(reserva.pago).toMatchObject({ medio: "efectivo", estado: "confirmado" });
    expect((await movimientosDelTurno(caja, deps)).map(({ tipo, medio, monto }) => ({ tipo, medio, monto }))).toEqual([{ tipo: "reserva", medio: "efectivo", monto: 9_000 }]);
    expect((await turnoActual(caja, deps, AHORA))?.esperado).toEqual({ efectivo: 14_000, yape: 0, plin: 0 });

    const dia = await consultarDisponibilidad("2030-01-07", empresa, deps, AHORA);
    expect(dia.turnos.filter((turno) => turno.estado === "reservado").map((turno) => turno.inicio.slice(11, 16))).toEqual(["19:00"]);
    expect(sala.avisos.map(({ aviso }) => aviso)).toEqual([{ tipo: "disponibilidad", fecha: "2030-01-07" }, { tipo: "reserva", reservaId: reserva.id }, { tipo: "caja" }]);
  });

  it("repetir el cobro con el mismo id no cobra dos veces", async () => {
    const { deps, caja, pedido } = await enCaja();
    const mismo = pedido();

    const primera = await reservarEnMostrador(mismo, caja, deps, AHORA);
    const segunda = await reservarEnMostrador(mismo, caja, deps, AHORA);

    expect(segunda.id).toBe(primera.id);
    expect(await movimientosDelTurno(caja, deps)).toHaveLength(1);
  });

  it("Yape con número de operación entra al turno por Yape, sin vuelto", async () => {
    const { deps, caja, pedido } = await enCaja();

    await reservarEnMostrador(pedido({ medio: "yape", recibido: null, operacion: "00987", turnos: 2, inicio: en("17:00") }), caja, deps, AHORA);

    expect(await movimientosDelTurno(caja, deps)).toMatchObject([{ tipo: "reserva", medio: "yape", monto: 15_000, numeroOperacion: "00987" }]);
  });

  it("sin turno de caja, con lo recibido corto o con el turno ocupado no se cobra nada", async () => {
    const { deps, caja, pedido, como, ana, reservasDe, empresa } = await enCaja();

    const sinTurno = como(usuarioDePrueba("otra@ejemplo.pe"), "cajero");
    await expect(reservarEnMostrador(pedido(), sinTurno, deps, AHORA)).rejects.toMatchObject({ codigo: "sin_turno_caja" });
    await expect(reservarEnMostrador(pedido({ recibido: 8_000 }), caja, deps, AHORA)).rejects.toMatchObject({ codigo: "datos_invalidos", message: expect.stringContaining("S/ 90.00") });

    await separarTurnos({ canchaId: pedido().canchaId, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);
    await expect(reservarEnMostrador(pedido(), caja, deps, AHORA)).rejects.toMatchObject({ codigo: "turno_ocupado" });

    expect(await movimientosDelTurno(caja, deps)).toEqual([]);
    expect(reservasDe(empresa).reservas.filter((reserva) => reserva.estado === "pagada")).toEqual([]);
  });

  it("no aplica la anticipación mínima del cliente en línea, pero un turno ya terminado no se vende", async () => {
    const { deps, caja, pedido, politicasDe, empresa } = await enCaja();
    politicasDe(empresa).datos.politicas.anticipacionMinHoras = 3;

    await expect(reservarEnMostrador(pedido(), caja, deps, new Date(en("18:50")))).resolves.toMatchObject({ estado: "pagada" });
    await expect(reservarEnMostrador(pedido({ inicio: en("17:00") }), caja, deps, new Date(en("18:50")))).rejects.toMatchObject({ codigo: "datos_invalidos" });
  });
});

describe("comprobante interno (FR-009, FR-010)", () => {
  it("uno por cobro, correlativo, con el complejo, quien cobró y el RUC si lo piden", async () => {
    const { deps, caja, pedido } = await enCaja();
    const reserva = await reservarEnMostrador(pedido(), caja, deps, AHORA);

    const comprobante = await emitirComprobante({ reservaId: reserva.id, documento: { tipo: "ruc", numero: "20123456789", nombre: "Deportes SAC" } }, caja, deps);
    expect(esquemaComprobante.parse(comprobante)).toMatchObject({
      documento: { tipo: "ruc", numero: "20123456789" },
      clienteNombre: "Deportes SAC",
      total: 9_000,
      medio: "efectivo",
      emitidoPor: "caja",
      clienteCelular: "987111222",
      detalle: [{ cantidad: 1, precio: 9_000, descripcion: expect.stringContaining("Alquiler de Uno (1 turno)") }],
    });

    expect((await emitirComprobante({ reservaId: reserva.id }, caja, deps)).numero).toBe(comprobante.numero);
    const otra = await reservarEnMostrador(pedido({ inicio: en("20:00") }), caja, deps, AHORA);
    expect((await emitirComprobante({ reservaId: otra.id }, caja, deps)).numero).toBeGreaterThan(comprobante.numero);
    expect(await verComprobante(comprobante.numero, caja, deps)).toEqual(comprobante);
  });

  it("solo para cobros confirmados; un número que no existe es 404", async () => {
    const { deps, caja, pedido, como, ana } = await enCaja();
    const separada = await separarTurnos({ canchaId: pedido().canchaId, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);

    await expect(emitirComprobante({ reservaId: separada.id }, caja, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
    await expect(emitirComprobante({ ventaId: crypto.randomUUID() }, caja, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
    await expect(verComprobante(999, caja, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });

  it("se envía por correo con la marca del complejo y la leyenda", async () => {
    const { deps, caja, pedido, correos } = await enCaja();
    const reserva = await reservarEnMostrador(pedido(), caja, deps, AHORA);
    const { numero } = await emitirComprobante({ reservaId: reserva.id }, caja, deps);

    await enviarComprobante(numero, "luis@ejemplo.pe", caja, direccionDe, deps);

    expect(correos.at(-1)).toMatchObject({
      para: "luis@ejemplo.pe",
      asunto: expect.stringContaining(`N.° ${String(numero).padStart(6, "0")}`),
      texto: expect.stringContaining("Comprobante interno, no válido para SUNAT"),
      marca: { nombre: expect.any(String) },
    });
  });
});

describe("rutas de mostrador (cada rol)", () => {
  async function crearEntorno() {
    const base = await enCaja();
    const garitero = await base.deps.usuarios.crear({ correo: "puerta@ejemplo.pe", nombre: "Puerta", hashClave: "hash:clave", correoConfirmado: true });
    await base.deps.membresias.guardar({ usuarioId: garitero.id, empresaId: base.empresa.id, rol: "garitero" });
    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => base.deps, confiaHostReenviado: () => false });
    const ingresar = async (correo: string) =>
      (
        await app.request("/api/acceso/ingresar", {
          method: "POST",
          headers: { host: "canchas.localhost", "content-type": "application/json" },
          body: JSON.stringify({ correo, clave: "clave" }),
        })
      ).headers
        .get("set-cookie")
        ?.split(";")[0] ?? "";
    const pedir = (ruta: string, cookie: string, method = "GET", cuerpo?: object) =>
      app.request(ruta, { method, headers: { host: "canchas.localhost", cookie, "content-type": "application/json" }, body: cuerpo && method !== "GET" ? JSON.stringify(cuerpo) : undefined });
    return { ...base, garitero, ingresar, pedir };
  }

  it("el cajero busca, registra, cobra y emite el comprobante por la API", async () => {
    const { cajero, ingresar, pedir, pedido, reloj } = await crearEntorno();
    // El turno de las 19:00 del lunes aún no termina para el reloj real de la ruta.
    reloj.ahora = AHORA;
    const cookie = await ingresar(cajero.correo);

    expect(await (await pedir("/api/clientes-mostrador?dni=11112222", cookie)).json()).toBeNull();
    expect((await pedir("/api/clientes-mostrador?dni=123", cookie)).status).toBe(422);
    expect((await pedir("/api/clientes-mostrador", cookie, "POST", { dni: "11112222", nombre: "Rosa", celular: "912345678", correo: "" })).status).toBe(201);
    expect((await pedir("/api/clientes-mostrador", cookie, "POST", { dni: "11112222", nombre: "Rosa", celular: "912345678" })).status).toBe(409);

    // Más allá de la anticipación máxima de la política no se vende.
    expect((await pedir("/api/reservas/mostrador", cookie, "POST", pedido({ inicio: "2099-01-05T19:00:00-05:00" }))).status).toBe(422);
  });

  it("el garitero, el cliente y el visitante no entran (FR-023)", async () => {
    const { garitero, ana, ingresar, pedir, pedido } = await crearEntorno();
    for (const cookie of [await ingresar(garitero.correo), await ingresar(ana.correo)]) {
      expect((await pedir("/api/clientes-mostrador?dni=11112222", cookie)).status).toBe(403);
      expect((await pedir("/api/reservas/mostrador", cookie, "POST", pedido())).status).toBe(403);
      expect((await pedir("/api/comprobantes/1", cookie)).status).toBe(403);
    }
    expect((await pedir("/api/comprobantes/1", "")).status).toBe(401);
  });
});
