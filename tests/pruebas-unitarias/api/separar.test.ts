import { esquemaReserva, type DatosCancha } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { cambiarEstadoCancha, crearCancha } from "../../../apps/api/src/application/casos-de-uso/complejo/canchas";
import { guardarHorario, guardarTarifas, obtenerHorario } from "../../../apps/api/src/application/casos-de-uso/complejo/horario";
import { cambiarQrMedioPago, guardarMedioPago } from "../../../apps/api/src/application/casos-de-uso/complejo/politicas";
import { consultarDisponibilidad } from "../../../apps/api/src/application/casos-de-uso/reservas/disponibilidad";
import { obtenerReserva, subirCaptura, verCaptura } from "../../../apps/api/src/application/casos-de-uso/reservas/pagar";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { ADMIN, crearDobles, usuarioDePrueba } from "./dobles";

// 2030-01-07 es lunes; "ahora" es el domingo anterior a las 10:00 de Lima.
const AHORA = new Date("2030-01-06T10:00:00-05:00");
const en = (hora: string, fecha = "2030-01-07") => `${fecha}T${hora}:00-05:00`;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const PDF = new TextEncoder().encode("%PDF-1.7");
const CANCHA: DatosCancha = { nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 };

async function preparar({ conYape = true } = {}) {
  const ana = usuarioDePrueba("ana@ejemplo.pe", { hashClave: "hash:clave", correoConfirmado: true });
  const beto = usuarioDePrueba("beto@ejemplo.pe", { hashClave: "hash:clave", correoConfirmado: true });
  const nuevo = usuarioDePrueba("nuevo@ejemplo.pe", { hashClave: "hash:clave", correoConfirmado: false });
  const cajero = usuarioDePrueba("caja@ejemplo.pe", { hashClave: "hash:clave" });
  const dobles = crearDobles({ usuarios: [ADMIN, ana, beto, nuevo, cajero] });
  dobles.reloj.ahora = AHORA;
  const empresa = await dobles.empresaActiva("canchas");
  await dobles.deps.membresias.guardar({ usuarioId: cajero.id, empresaId: empresa.id, rol: "cajero" });
  const admin = { empresa, usuario: ADMIN };
  const cancha = await crearCancha(CANCHA, admin, dobles.deps);
  await guardarTarifas(
    cancha.id,
    {
      tarifas: [
        { dias: [1, 2, 3, 4, 5, 6, 7], desde: "08:00", hasta: "18:00", precio: 6000 },
        { dias: [1, 2, 3, 4, 5, 6, 7], desde: "18:00", hasta: "24:00", precio: 9000 },
      ],
      precioFeriado: null,
    },
    admin,
    dobles.deps,
  );
  if (conYape) {
    await cambiarQrMedioPago("yape", PNG, admin, dobles.deps);
    await guardarMedioPago("yape", { numero: "987654321", titular: "Canchas Lima SAC", activo: true }, admin, dobles.deps);
  }

  const como = (usuario: typeof ana, rol = "cliente") => ({ empresa, usuario, rol });
  return { ...dobles, empresa, admin, cancha, ana, beto, nuevo, cajero, como };
}

describe("separar turnos (RF-RES-04, RF-RES-07)", () => {
  it("separa dos turnos seguidos con la suma de precios y el pago listo", async () => {
    const { deps, cancha, ana, como, sala, empresa } = await preparar();

    const reserva = await separarTurnos({ canchaId: cancha.id, inicio: en("17:00"), turnos: 2 }, como(ana), deps, AHORA);

    expect(esquemaReserva.safeParse(reserva).success).toBe(true);
    expect(reserva).toMatchObject({ estado: "separada", turnos: 2, monto: 15000, canchaNombre: "Uno", inicio: "2030-01-07T22:00:00.000Z", fin: "2030-01-08T00:00:00.000Z" });
    expect(reserva.venceEn).toBe("2030-01-06T15:05:00.000Z");
    expect(reserva.mediosPago).toEqual([{ tipo: "yape", numero: "987654321", titular: "Canchas Lima SAC", qrUrl: expect.stringContaining("/pagos/") }]);
    expect(reserva.cliente).toBeNull();
    expect(sala.avisos.map(({ aviso }) => aviso)).toContainEqual({ tipo: "disponibilidad", fecha: "2030-01-07" });

    const dia = await consultarDisponibilidad("2030-01-07", empresa, deps, AHORA);
    expect(dia.turnos.filter((turno) => turno.estado === "en_proceso").map((turno) => turno.inicio.slice(11, 16))).toEqual(["17:00", "18:00"]);
  });

  it("dos clientes por el mismo turno: el segundo recibe un mensaje claro", async () => {
    const { deps, cancha, ana, beto, como } = await preparar();

    await separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);

    await expect(separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(beto), deps, AHORA)).rejects.toMatchObject({ codigo: "turno_ocupado" });
  });

  it("si Redis no frena, la base sí: y suelta los candados que tomó", async () => {
    const { deps, cancha, ana, beto, como, candados } = await preparar();
    await separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);
    candados.clear();

    await expect(separarTurnos({ canchaId: cancha.id, inicio: en("18:00"), turnos: 2 }, como(beto), deps, AHORA)).rejects.toMatchObject({ codigo: "turno_ocupado" });
    expect(candados.size).toBe(0);
  });

  it("pide el correo confirmado, medios de pago activos y la anticipación", async () => {
    const { deps, cancha, ana, nuevo, como } = await preparar();
    const sinMedios = await preparar({ conYape: false });

    await expect(separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(nuevo), deps, AHORA)).rejects.toMatchObject({ codigo: "sin_permiso" });
    await expect(
      separarTurnos({ canchaId: sinMedios.cancha.id, inicio: en("19:00"), turnos: 1 }, sinMedios.como(sinMedios.ana), sinMedios.deps, AHORA),
    ).rejects.toMatchObject({ codigo: "accion_no_permitida" });
    await expect(separarTurnos({ canchaId: cancha.id, inicio: en("19:00", "2030-03-07"), turnos: 1 }, como(ana), deps, AHORA)).rejects.toMatchObject({ codigo: "datos_invalidos" });
  });

  it("no deja tener más de 2 reservas separadas a la vez", async () => {
    const { deps, cancha, ana, como } = await preparar();

    await separarTurnos({ canchaId: cancha.id, inicio: en("08:00"), turnos: 1 }, como(ana), deps, AHORA);
    await separarTurnos({ canchaId: cancha.id, inicio: en("09:00"), turnos: 1 }, como(ana), deps, AHORA);

    await expect(separarTurnos({ canchaId: cancha.id, inicio: en("10:00"), turnos: 1 }, como(ana), deps, AHORA)).rejects.toMatchObject({ codigo: "limite_alcanzado" });
  });

  it("no separa turnos en mantenimiento ni fuera del horario", async () => {
    const { deps, cancha, ana, como, admin } = await preparar();

    await expect(separarTurnos({ canchaId: cancha.id, inicio: en("23:30"), turnos: 1 }, como(ana), deps, AHORA)).rejects.toMatchObject({ codigo: "turno_ocupado" });
    await cambiarEstadoCancha(cancha.id, "mantenimiento", admin, deps);
    await expect(separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA)).rejects.toMatchObject({ codigo: "turno_ocupado" });
  });

  it("separa el turno de las 00:00 de un horario que cruza la medianoche", async () => {
    const { deps, cancha, ana, como, admin } = await preparar();
    const horario = await obtenerHorario(admin.empresa, deps);
    await guardarHorario({ ...horario, dias: horario.dias.map((dia) => (dia.dia === 1 ? { ...dia, apertura: "18:00", cierre: "01:00" } : dia)) }, admin, deps);
    await guardarTarifas(cancha.id, { tarifas: [{ dias: [1, 2, 3, 4, 5, 6, 7], desde: "00:00", hasta: "24:00", precio: 7000 }], precioFeriado: null }, admin, deps);

    const reserva = await separarTurnos({ canchaId: cancha.id, inicio: en("00:00", "2030-01-08"), turnos: 1 }, como(ana), deps, AHORA);
    expect(reserva).toMatchObject({ monto: 7000, inicio: "2030-01-08T05:00:00.000Z" });
  });
});

describe("subir y ver la captura (RF-PAG-02)", () => {
  it("la reserva pasa a por verificar, suelta el candado y avisa al cajero", async () => {
    const { deps, cancha, ana, como, candados, sala, archivos, empresa } = await preparar();
    const reserva = await separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);
    expect(candados.size).toBe(1);

    const conCaptura = await subirCaptura(reserva.id, PNG, { medio: "yape", operacion: "00123" }, como(ana), deps);

    expect(conCaptura).toMatchObject({ estado: "por_verificar", venceEn: null, mediosPago: [], pago: { medio: "yape", numeroOperacion: "00123", estado: "por_verificar", tieneCaptura: true } });
    expect(candados.size).toBe(0);
    expect(sala.avisos.at(-1)).toEqual({ empresaId: empresa.id, aviso: { tipo: "pagos" } });
    expect([...archivos.archivos.keys()].some((clave) => clave.includes("/capturas/"))).toBe(true);
  });

  it("si venció, borra la captura y lo explica", async () => {
    const { deps, cancha, ana, como, reloj, archivos } = await preparar();
    const reserva = await separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);
    reloj.ahora = new Date(AHORA.getTime() + 6 * 60_000);
    const antes = archivos.archivos.size;

    await expect(subirCaptura(reserva.id, PNG, { medio: "yape" }, como(ana), deps)).rejects.toThrow("ya terminó");
    expect(archivos.archivos.size).toBe(antes);
  });

  it("rechaza un archivo que no es imagen, un medio inactivo y reservas ajenas", async () => {
    const { deps, cancha, ana, beto, como } = await preparar();
    const reserva = await separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);

    await expect(subirCaptura(reserva.id, PDF, { medio: "yape" }, como(ana), deps)).rejects.toMatchObject({ codigo: "tipo_no_permitido" });
    await expect(subirCaptura(reserva.id, PNG, { medio: "plin" }, como(ana), deps)).rejects.toMatchObject({ codigo: "datos_invalidos" });
    await expect(subirCaptura(reserva.id, PNG, { medio: "yape" }, como(beto), deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });

  it("la captura la ven el dueño y el cajero, nadie más (RNF-SEG-09)", async () => {
    const { deps, cancha, ana, beto, cajero, como } = await preparar();
    const reserva = await separarTurnos({ canchaId: cancha.id, inicio: en("19:00"), turnos: 1 }, como(ana), deps, AHORA);
    await expect(verCaptura(reserva.id, como(ana), deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
    await subirCaptura(reserva.id, PNG, { medio: "yape" }, como(ana), deps);

    expect((await verCaptura(reserva.id, como(ana), deps)).tipo).toBe("image/png");
    expect((await verCaptura(reserva.id, como(cajero, "cajero"), deps)).tipo).toBe("image/png");
    await expect(verCaptura(reserva.id, como(beto), deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });

    expect((await obtenerReserva(reserva.id, como(cajero, "cajero"), deps)).cliente).toEqual({ nombre: "ana", correo: "ana@ejemplo.pe", celular: null });
    await expect(obtenerReserva(reserva.id, como(beto), deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });
});

describe("rutas de reservas", () => {
  async function crearEntorno() {
    const base = await preparar();
    base.reloj.ahora = new Date();
    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => base.deps, confiaHostReenviado: () => false });

    const ingresar = async (correo: string) => {
      const respuesta = await app.request("/api/acceso/ingresar", {
        method: "POST",
        headers: { host: "canchas.localhost", "content-type": "application/json" },
        body: JSON.stringify({ correo, clave: "clave" }),
      });
      return respuesta.headers.get("set-cookie")?.split(";")[0] ?? "";
    };

    const pedir = (ruta: string, cookie: string, method = "GET", body?: BodyInit, tipo = "application/json") =>
      app.request(ruta, { method, headers: { host: "canchas.localhost", cookie, "content-type": tipo }, body });

    // Un turno de mañana, para que entre en la anticipación por defecto.
    const manana = new Date(Date.now() + 24 * 60 * 60 * 1000 - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    return { ...base, app, ingresar, pedir, turno: `${manana}T19:00:00-05:00` };
  }

  it("el cliente separa, sube la captura y la ve; sin sesión pide ingresar", async () => {
    const { ana, cancha, ingresar, pedir, turno } = await crearEntorno();
    const cookie = await ingresar(ana.correo);

    expect((await pedir("/api/reservas", "", "POST", JSON.stringify({ canchaId: cancha.id, inicio: turno, turnos: 1 }))).status).toBe(401);

    const creada = await pedir("/api/reservas", cookie, "POST", JSON.stringify({ canchaId: cancha.id, inicio: turno, turnos: 1 }));
    expect(creada.status).toBe(201);
    const { id } = (await creada.json()) as { id: string };

    expect((await pedir(`/api/reservas/${id}`, cookie)).status).toBe(200);
    expect((await pedir(`/api/reservas/${id}/captura?medio=yape&operacion=123`, cookie, "PUT", PNG, "image/png")).status).toBe(200);

    const captura = await pedir(`/api/reservas/${id}/captura`, cookie);
    expect(captura.status).toBe(200);
    expect(captura.headers.get("cache-control")).toBe("private, no-store");
  });

  it("el personal no separa, y los datos inválidos responden 422 o 404", async () => {
    const { ana, cajero, cancha, ingresar, pedir, turno } = await crearEntorno();
    const cookieCajero = await ingresar(cajero.correo);
    const cookie = await ingresar(ana.correo);

    expect((await pedir("/api/reservas", cookieCajero, "POST", JSON.stringify({ canchaId: cancha.id, inicio: turno, turnos: 1 }))).status).toBe(403);
    expect((await pedir("/api/reservas", cookie, "POST", JSON.stringify({ canchaId: cancha.id, inicio: turno, turnos: 9 }))).status).toBe(422);
    expect((await pedir("/api/reservas/no-es-id/captura?medio=yape", cookie, "PUT", PNG, "image/png")).status).toBe(404);
    expect((await pedir(`/api/reservas/${crypto.randomUUID()}/captura?medio=bitcoin`, cookie, "PUT", PNG, "image/png")).status).toBe(422);
    expect((await pedir(`/api/reservas/${crypto.randomUUID()}`, cookie)).status).toBe(404);
  });
});
