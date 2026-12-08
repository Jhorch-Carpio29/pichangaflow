import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { calcularEsperado } from "../../apps/api/src/domain/caja/caja";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../../apps/api/src/infrastructure/base-de-datos/conexion";
import { ConexionesDeEmpresa, enEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/conexion-empresa";
import { migrarBaseControl, migrarBaseEmpresa } from "../../apps/api/src/infrastructure/base-de-datos/migrador";
import type { ReservaMostradorGuardada } from "../../apps/api/src/application/puertos/reservas";
import { CajaPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-caja";
import { CanchasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-canchas";
import { MostradorPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-mostrador";
import { ReservasPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-reservas";
import { TiendaPostgres } from "../../apps/api/src/infrastructure/base-de-datos/repositorio-tienda";

const cadenaServidor = process.env.TEST_DATABASE_URL ?? "";
const sufijo = Date.now().toString(36);
const baseControl = `pf_prueba_ctl_caja_${sufijo}`;
const baseEmpresa = `pf_prueba_caja_${sufijo}`;

const EMPRESA = crypto.randomUUID();
const OTRA = crypto.randomUUID();
const CAJERO = { usuarioId: crypto.randomUUID(), usuarioNombre: "Carla Caja" };

describe("caja y tienda con PostgreSQL real", () => {
  let servidor: ConexionSql;
  let control: ConexionSql;
  let empresa: ConexionSql;
  let conexiones: ConexionesDeEmpresa;
  const caja = () => new CajaPostgres(conexiones.base(baseEmpresa), EMPRESA);
  const mostrador = () => new MostradorPostgres(conexiones.base(baseEmpresa), EMPRESA);
  const reservas = () => new ReservasPostgres(conexiones.base(baseEmpresa), EMPRESA);
  const tienda = (empresaId = EMPRESA) => new TiendaPostgres(conexiones.base(baseEmpresa), empresaId);
  let canchaId: string;
  const enLaEmpresa = <R>(empresaId: string, trabajo: Parameters<typeof enEmpresa<R>>[2]) => enEmpresa(conexiones.base(baseEmpresa), empresaId, trabajo);

  beforeAll(async () => {
    if (!cadenaServidor) throw new Error("Define TEST_DATABASE_URL para correr las pruebas de integración.");

    servidor = abrirConexion(cadenaServidor);
    await servidor.unsafe(`create database "${baseControl}"`);
    await servidor.unsafe(`create database "${baseEmpresa}"`);

    control = abrirConexion(cadenaParaBase(cadenaServidor, baseControl));
    empresa = abrirConexion(cadenaParaBase(cadenaServidor, baseEmpresa));
    await migrarBaseControl(control);
    await control`
      insert into empresa (id, nombre, ruc, subdominio, estado, plan_id, nombre_base)
      select ${EMPRESA}, 'Caja Prueba', '20999999993', ${`caja-${sufijo}`}, 'activa', id, ${baseEmpresa} from plan limit 1
    `;
    await migrarBaseEmpresa(empresa, control, EMPRESA);
    conexiones = new ConexionesDeEmpresa(cadenaServidor);
    const cancha = await new CanchasPostgres(conexiones.base(baseEmpresa), EMPRESA).crear(
      { nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 },
      { x: 20, y: 20, giro: 0 },
    );
    canchaId = cancha.id;
  });

  afterAll(async () => {
    await conexiones?.cerrar();
    await Promise.all([control?.end({ timeout: 5 }), empresa?.end({ timeout: 5 })]);
    for (const base of [baseEmpresa, baseControl]) await servidor?.unsafe(`drop database if exists "${base}" with (force)`);
    await servidor?.end({ timeout: 5 });
  });

  it("solo un turno abierto por persona, aun con 5 aperturas a la vez", async () => {
    const intentos = await Promise.allSettled(Array.from({ length: 5 }, () => caja().abrir({ ...CAJERO, inicial: 10_000 })));

    expect(intentos.filter((intento) => intento.status === "fulfilled")).toHaveLength(1);
    const fallas = intentos.filter((intento): intento is PromiseRejectedResult => intento.status === "rejected");
    expect(fallas.map(({ reason }) => (reason as { codigo?: string }).codigo)).toEqual(["caja_abierta", "caja_abierta", "caja_abierta", "caja_abierta"]);
  });

  it("los movimientos suman por medio y el cierre fija lo esperado y lo contado", async () => {
    await caja().enTurnoAbierto(CAJERO.usuarioId, async (_actual, operaciones) => {
      await operaciones.agregarMovimiento({ tipo: "egreso", medio: "efectivo", monto: -2_000, motivo: "Hielo", numeroOperacion: null, creadoPor: CAJERO.usuarioId });
      await operaciones.agregarMovimiento({ tipo: "ingreso", medio: "efectivo", monto: 500, motivo: "Sencillo", numeroOperacion: null, creadoPor: CAJERO.usuarioId });
    });

    const abierto = await caja().turnoAbierto(CAJERO.usuarioId);
    expect(abierto?.turno).toMatchObject({ inicial: 10_000, sumas: { efectivo: -1_500, yape: 0, plin: 0 }, movimientos: 2, estado: "abierto" });
    expect(abierto?.movimientos.map(({ tipo, monto }) => [tipo, monto])).toEqual([["egreso", -2_000], ["ingreso", 500]]);

    await caja().enTurnoAbierto(CAJERO.usuarioId, async ({ turno, movimientos }, operaciones) => {
      await operaciones.cerrar({ esperado: calcularEsperado(turno.inicial, movimientos), contado: { efectivo: 8_000, yape: 0, plin: 0 } });
      await operaciones.auditar({ usuarioId: CAJERO.usuarioId, accion: "caja.cerrar" });
    });

    expect(await caja().turnoAbierto(CAJERO.usuarioId)).toBeNull();
    const [cerrado] = await caja().listar({ desde: new Date(Date.now() - 60_000), hasta: new Date(Date.now() + 60_000) });
    expect(cerrado).toMatchObject({ estado: "cerrado", esperado: { efectivo: 8_500, yape: 0, plin: 0 }, contado: { efectivo: 8_000, yape: 0, plin: 0 } });
    expect(cerrado?.cerradoEn).toBeInstanceOf(Date);
  });

  it("sin turno abierto no se mueve dinero, y un turno cerrado no se modifica", async () => {
    await expect(caja().enTurnoAbierto(CAJERO.usuarioId, async () => null)).rejects.toMatchObject({ codigo: "sin_turno_caja" });

    const [cerrado] = await caja().listar({ desde: new Date(Date.now() - 60_000), hasta: new Date(Date.now() + 60_000) });
    await expect(enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`update turno_caja set inicial = 0 where id = ${cerrado?.id}`))).rejects.toThrow();
  });

  it("los movimientos son solo inserción y respetan su signo", async () => {
    const turno = await caja().abrir({ usuarioId: crypto.randomUUID(), usuarioNombre: "Otro", inicial: 0 });
    await expect(
      enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`insert into movimiento_caja (turno_id, tipo, medio, monto, motivo, creado_por) values (${turno.id}, 'egreso', 'efectivo', 100, 'Mal signo', ${turno.usuarioId})`)),
    ).rejects.toThrow();
    await expect(
      enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`insert into movimiento_caja (turno_id, tipo, medio, monto, creado_por) values (${turno.id}, 'egreso', 'efectivo', -100, ${turno.usuarioId})`)),
    ).rejects.toThrow();

    await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`insert into movimiento_caja (turno_id, tipo, medio, monto, motivo, creado_por) values (${turno.id}, 'ingreso', 'efectivo', 100, 'Bien', ${turno.usuarioId})`));
    await expect(enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`update movimiento_caja set monto = 1 where turno_id = ${turno.id}`))).rejects.toThrow();
    await expect(enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`delete from movimiento_caja where turno_id = ${turno.id}`))).rejects.toThrow();
  });

  it("la RLS esconde la caja y la tienda de otra empresa", async () => {
    const tablas = ["turno_caja", "movimiento_caja", "producto", "venta", "cliente_mostrador", "comprobante", "movimiento_inventario"];
    for (const tabla of tablas) {
      const filas = await enLaEmpresa(OTRA, (tx) => tx.execute(sql`select count(*)::int as n from ${sql.identifier(tabla)}`));
      expect([tabla, (filas as unknown as { n: number }[])[0]?.n]).toEqual([tabla, 0]);
    }
    expect((await caja().listar({ desde: new Date(0), hasta: new Date(Date.now() + 60_000) })).length).toBeGreaterThan(0);
  });

  it("20 ventas a la vez de la última unidad: el stock nunca queda negativo (SC-003)", async () => {
    const [producto] = (await enLaEmpresa(EMPRESA, (tx) =>
      tx.execute(sql`insert into producto (nombre, categoria, codigo, precio, costo, stock, stock_minimo) values ('Agua', 'bebidas', 'AGUA-1', 250, 150, 1, 0) returning id`),
    )) as unknown as { id: string }[];

    const intentos = await Promise.all(
      Array.from({ length: 20 }, () =>
        enLaEmpresa(EMPRESA, async (tx) => {
          const filas = (await tx.execute(sql`update producto set stock = stock - 1 where id = ${producto?.id} and stock >= 1 returning stock`)) as unknown as unknown[];
          return filas.length;
        }),
      ),
    );

    expect(intentos.filter((vendidas) => vendidas === 1)).toHaveLength(1);
    const [{ stock }] = (await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select stock from producto where id = ${producto?.id}`))) as unknown as [{ stock: number }];
    expect(stock).toBe(0);
  });

  describe("reserva en mostrador y comprobante", () => {
    const COBRA = { usuarioId: crypto.randomUUID(), usuarioNombre: "Mía Mostrador" };
    const hora = (horas: number) => new Date(Date.UTC(2031, 0, 6, horas));
    let clienteId: string;

    const pedido = (inicio: number, extra: Partial<ReservaMostradorGuardada> = {}): ReservaMostradorGuardada => ({
      id: crypto.randomUUID(),
      canchaId,
      inicio: hora(inicio),
      fin: hora(inicio + 1),
      turnos: 1,
      monto: 9_000,
      cliente: { clienteMostradorId: clienteId, dni: "45678912", nombre: "Luis Quispe", correo: null, celular: "987111222" },
      cobro: { usuarioId: COBRA.usuarioId, medio: "efectivo", numeroOperacion: null },
      ...extra,
    });

    beforeAll(async () => {
      clienteId = (await mostrador().crearCliente({ dni: "45678912", nombre: "Luis Quispe", celular: "987111222", correo: null })).id;
    });

    it("el DNI no se repite y sin turno de caja no se cobra", async () => {
      await expect(mostrador().crearCliente({ dni: "45678912", nombre: "Otro", celular: "987111223", correo: null })).rejects.toMatchObject({ codigo: "codigo_duplicado" });
      expect((await mostrador().clientePorDni("45678912"))?.id).toBe(clienteId);

      const sinTurno = pedido(20);
      await expect(reservas().reservarEnMostrador(sinTurno)).rejects.toMatchObject({ codigo: "sin_turno_caja" });
      expect(await reservas().buscar(sinTurno.id)).toBeNull();
    });

    it("nace pagada con su pago y su movimiento; el mismo cobro dos veces a la vez cobra una sola", async () => {
      await caja().abrir({ ...COBRA, inicial: 0 });
      const mismo = pedido(20);

      const [primero, segundo] = await Promise.all([reservas().reservarEnMostrador(mismo), reservas().reservarEnMostrador(mismo)]);

      expect([primero.nueva, segundo.nueva].sort()).toEqual([false, true]);
      expect(primero.reserva).toMatchObject({ id: mismo.id, estado: "pagada", cliente: { usuarioId: null, nombre: "Luis Quispe", correo: null, dni: "45678912" }, pago: { medio: "efectivo", estado: "confirmado" } });
      const abierto = await caja().turnoAbierto(COBRA.usuarioId);
      expect(abierto?.movimientos.map(({ tipo, medio, monto }) => [tipo, medio, monto])).toEqual([["reserva", "efectivo", 9_000]]);
    });

    it("un turno ya tomado no se vende y no deja rastro en la caja", async () => {
      await expect(reservas().reservarEnMostrador(pedido(20))).rejects.toMatchObject({ codigo: "turno_ocupado" });
      expect((await caja().turnoAbierto(COBRA.usuarioId))?.movimientos).toHaveLength(1);
    });

    it("un comprobante por cobro, con número correlativo", async () => {
      const otra = await reservas().reservarEnMostrador(pedido(21, { cobro: { usuarioId: COBRA.usuarioId, medio: "yape", numeroOperacion: "00987" } }));
      const [{ id: primera }] = (await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select id from reserva where cliente_mostrador_id = ${clienteId} order by lower(rango) limit 1`))) as unknown as [{ id: string }];
      const datos = (reservaId: string) => ({
        ventaId: null,
        reservaId,
        pagoEventoId: null,
        documento: { tipo: "dni" as const, numero: "45678912" },
        clienteNombre: "Luis Quispe",
        detalle: [{ descripcion: "Alquiler de Uno", cantidad: 1, precio: 9_000 }],
        total: 9_000,
        medio: "efectivo" as const,
        emitidoPor: COBRA.usuarioId,
      });

      const uno = await mostrador().emitirComprobante(datos(primera));
      const repetido = await mostrador().emitirComprobante(datos(primera));
      const dos = await mostrador().emitirComprobante(datos(otra.reserva.id));

      expect(repetido.numero).toBe(uno.numero);
      expect(dos.numero).toBeGreaterThan(uno.numero);
      expect(await mostrador().comprobante(uno.numero)).toMatchObject({ documento: { tipo: "dni", numero: "45678912" }, detalle: [{ precio: 9_000 }], total: 9_000 });
    });
  });

  describe("productos e inventario", () => {
    const ADMIN = crypto.randomUUID();
    const GASEOSA = { nombre: "Gaseosa 500 ml", categoria: "bebidas" as const, codigo: "GASEOSA-500", precio: 300, costo: 180, stockMinimo: 6 };

    it("crea con su movimiento inicial y auditoría; el código no se repite ni al editar", async () => {
      const gaseosa = await tienda().crear({ ...GASEOSA, stockInicial: 24 }, ADMIN);
      const otra = await tienda().crear({ ...GASEOSA, codigo: "GASEOSA-1L", nombre: "Gaseosa 1 L", stockInicial: 0 }, ADMIN);

      expect(gaseosa).toMatchObject({ stock: 24, activo: true, fotoClave: null });
      expect(await tienda().movimientos(gaseosa.id)).toMatchObject([{ tipo: "inicial", cantidad: 24, stockDespues: 24, usuarioId: ADMIN }]);
      expect(await tienda().movimientos(otra.id)).toEqual([]);
      await expect(tienda().crear({ ...GASEOSA, stockInicial: 1 }, ADMIN)).rejects.toMatchObject({ codigo: "codigo_duplicado" });
      await expect(tienda().editar(otra.id, GASEOSA, ADMIN)).rejects.toMatchObject({ codigo: "codigo_duplicado" });
      expect(await tienda().listar({ buscar: "1 l" })).toMatchObject([{ codigo: "GASEOSA-1L" }]);
      expect(await tienda().listar({ buscar: "%" })).toEqual([]);

      const [{ n }] = (await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select count(*)::int as n from auditoria where accion = 'producto.crear'`))) as unknown as [{ n: number }];
      expect(n).toBe(2);
      expect(await tienda(OTRA).buscar(gaseosa.id)).toBeNull();
    });

    it("10 ajustes de −5 a la vez sobre 24 unidades: entran 4 y el stock queda en 4", async () => {
      const [gaseosa] = await tienda().listar({ buscar: "GASEOSA-500" });
      const intentos = await Promise.allSettled(Array.from({ length: 10 }, () => tienda().moverStock(gaseosa?.id as string, { tipo: "ajuste", cantidad: -5, motivo: "Conteo" }, ADMIN)));

      expect(intentos.filter(({ status }) => status === "fulfilled")).toHaveLength(4);
      expect(intentos.filter((intento) => intento.status === "rejected").map((intento) => ((intento as PromiseRejectedResult).reason as { codigo?: string }).codigo)).toEqual(Array(6).fill("sin_stock"));
      expect((await tienda().buscar(gaseosa?.id as string))?.stock).toBe(4);

      const historial = await tienda().movimientos(gaseosa?.id as string);
      expect(historial.map(({ stockDespues }) => stockDespues)).toEqual([4, 9, 14, 19, 24]);
      await expect(enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`delete from movimiento_inventario where producto_id = ${gaseosa?.id}`))).rejects.toThrow();
    });

    it("desactivar y cambiar la foto devuelven lo anterior; un id ajeno no existe", async () => {
      const [gaseosa] = await tienda().listar({ buscar: "GASEOSA-500" });
      const id = gaseosa?.id as string;
      const clave = `${EMPRESA}/productos/${crypto.randomUUID()}.png`;

      expect(await tienda().cambiarActivo(id, false, ADMIN)).toBe(true);
      expect((await tienda().listar({ soloActivos: true })).map(({ codigo }) => codigo)).not.toContain("GASEOSA-500");
      expect(await tienda().cambiarFoto(id, clave, ADMIN)).toBeNull();
      expect(await tienda().cambiarFoto(id, `${EMPRESA}/productos/${crypto.randomUUID()}.png`, ADMIN)).toBe(clave);
      expect(await tienda().cambiarFoto(crypto.randomUUID(), clave, ADMIN)).toBeUndefined();
      expect(await tienda().moverStock(crypto.randomUUID(), { tipo: "entrada", cantidad: 1, motivo: "Compra" }, ADMIN)).toBeNull();
      expect(await tienda(OTRA).cambiarActivo(id, true, ADMIN)).toBe(false);
    });
  });

  describe("ventas de la tienda", () => {
    const ADMIN = crypto.randomUUID();
    const VENDE = { usuarioId: crypto.randomUUID(), usuarioNombre: "Vera Venta" };
    let chicle: string;
    let ultima: string;
    const carrito = (lineas: { productoId: string; cantidad: number }[], extra: Partial<{ id: string; usuarioId: string; recibido: number | null }> = {}) => ({
      id: crypto.randomUUID(),
      lineas,
      medio: "efectivo" as const,
      recibido: null,
      numeroOperacion: null,
      usuarioId: VENDE.usuarioId,
      ...extra,
    });

    beforeAll(async () => {
      await caja().abrir({ ...VENDE, inicial: 0 });
      chicle = (await tienda().crear({ nombre: "Chicle", categoria: "golosinas", codigo: "CHICLE-1", precio: 50, costo: 20, stockMinimo: 0, stockInicial: 10 }, ADMIN)).id;
      ultima = (await tienda().crear({ nombre: "Última cola", categoria: "bebidas", codigo: "COLA-ULT", precio: 300, costo: 150, stockMinimo: 0, stockInicial: 1 }, ADMIN)).id;
    });

    it("una venta deja la venta, sus líneas, el stock, el inventario y la caja en una sola transacción", async () => {
      const pedido = carrito([{ productoId: chicle, cantidad: 3 }], { recibido: 200 });
      const { venta, nueva } = await tienda().vender(pedido);

      expect(nueva).toBe(true);
      expect(venta).toMatchObject({ total: 150, recibido: 200, estado: "cobrada", lineas: [{ productoId: chicle, nombre: "Chicle", cantidad: 3, precio: 50 }] });
      expect((await tienda().buscar(chicle))?.stock).toBe(7);
      expect((await tienda().movimientos(chicle))[0]).toMatchObject({ tipo: "venta", cantidad: -3, stockDespues: 7 });
      expect((await caja().turnoAbierto(VENDE.usuarioId))?.movimientos).toMatchObject([{ tipo: "venta", medio: "efectivo", monto: 150 }]);
      expect(await tienda().ventasDelTurno(venta.turnoId)).toHaveLength(1);

      // El mismo cobro otra vez, y dos veces a la vez: nunca vende de más.
      expect((await tienda().vender(pedido)).nueva).toBe(false);
      const otra = carrito([{ productoId: chicle, cantidad: 1 }]);
      const conexiones2 = [new ConexionesDeEmpresa(cadenaServidor), new ConexionesDeEmpresa(cadenaServidor)];
      const dobles = await Promise.all(conexiones2.map((conexion) => new TiendaPostgres(conexion.base(baseEmpresa), EMPRESA).vender(otra)));
      await Promise.all(conexiones2.map((conexion) => conexion.cerrar()));
      expect(dobles.map(({ nueva: esNueva }) => esNueva).sort()).toEqual([false, true]);
      expect((await tienda().buscar(chicle))?.stock).toBe(6);
    });

    it("10 cajas venden la última unidad a la vez: solo una la cobra (SC-003)", async () => {
      const cajeros = Array.from({ length: 10 }, (_, indice) => ({ usuarioId: crypto.randomUUID(), usuarioNombre: `Caja ${indice}` }));
      for (const cajero of cajeros) await caja().abrir({ ...cajero, inicial: 0 });
      const conexionesPropias = cajeros.map(() => new ConexionesDeEmpresa(cadenaServidor));

      const intentos = await Promise.allSettled(
        cajeros.map((cajero, indice) => new TiendaPostgres((conexionesPropias[indice] as ConexionesDeEmpresa).base(baseEmpresa), EMPRESA).vender(carrito([{ productoId: ultima, cantidad: 1 }], { usuarioId: cajero.usuarioId }))),
      );
      await Promise.all(conexionesPropias.map((conexion) => conexion.cerrar()));

      expect(intentos.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
      expect(intentos.filter((intento) => intento.status === "rejected").map((intento) => ((intento as PromiseRejectedResult).reason as { codigo?: string }).codigo)).toEqual(Array(9).fill("sin_stock"));
      expect((await tienda().buscar(ultima))?.stock).toBe(0);
    });

    it("sin turno, sin stock, desactivado o pago corto: no queda nada", async () => {
      await expect(tienda().vender(carrito([{ productoId: chicle, cantidad: 1 }], { usuarioId: crypto.randomUUID() }))).rejects.toMatchObject({ codigo: "sin_turno_caja" });
      await expect(tienda().vender(carrito([{ productoId: chicle, cantidad: 1 }, { productoId: ultima, cantidad: 1 }]))).rejects.toMatchObject({ codigo: "sin_stock", message: "Última cola se agotó." });
      await expect(tienda().vender(carrito([{ productoId: chicle, cantidad: 2 }], { recibido: 50 }))).rejects.toMatchObject({ codigo: "datos_invalidos" });
      await tienda().cambiarActivo(chicle, false, ADMIN);
      await expect(tienda().vender(carrito([{ productoId: chicle, cantidad: 1 }]))).rejects.toMatchObject({ codigo: "datos_invalidos" });

      expect((await tienda().buscar(chicle))?.stock).toBe(6);
      expect((await caja().turnoAbierto(VENDE.usuarioId))?.movimientos).toHaveLength(2);
    });
  });

  describe("gestión de reservas por el personal", () => {
    const GESTIONA = { usuarioId: crypto.randomUUID(), usuarioNombre: "Gina Gestión" };
    const hora = (horas: number) => new Date(Date.UTC(2031, 0, 8, horas));
    let clienteId: string;

    const pagada = async (inicio: number, monto = 9_000) =>
      (
        await reservas().reservarEnMostrador({
          id: crypto.randomUUID(),
          canchaId,
          inicio: hora(inicio),
          fin: hora(inicio + 1),
          turnos: 1,
          monto,
          cliente: { clienteMostradorId: clienteId, dni: "41234567", nombre: "Rosa Ríos", correo: null, celular: "987222333" },
          cobro: { usuarioId: GESTIONA.usuarioId, medio: "yape", numeroOperacion: null },
        })
      ).reserva;
    const movimientos = async () => (await caja().turnoAbierto(GESTIONA.usuarioId))?.movimientos.map(({ tipo, medio, monto }) => [tipo, medio, monto]);

    beforeAll(async () => {
      clienteId = (await mostrador().crearCliente({ dni: "41234567", nombre: "Rosa Ríos", celular: "987222333", correo: null })).id;
      await caja().abrir({ ...GESTIONA, inicial: 20_000 });
    });

    it("la devolución en efectivo sale del turno una sola vez, aunque se marque dos veces a la vez", async () => {
      const reserva = await pagada(14);
      await reservas().cancelar(reserva.id, { usuarioId: GESTIONA.usuarioId, motivo: "Cancelada por el complejo", devolucion: 9_000 });
      const [pendiente] = (await reservas().devoluciones("pendiente")).filter((devolucion) => devolucion.reservaId === reserva.id);
      expect(pendiente).toMatchObject({ monto: 9_000, estado: "pendiente", medio: null, reserva: { canchaId, clienteNombre: "Rosa Ríos", inicio: hora(14) } });

      const cobro = { usuarioId: GESTIONA.usuarioId, medio: "efectivo" as const, numeroOperacion: null };
      const intentos = await Promise.allSettled([reservas().marcarDevolucionHecha(pendiente?.id as string, cobro), reservas().marcarDevolucionHecha(pendiente?.id as string, cobro)]);

      expect(intentos.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
      expect(intentos.filter((intento) => intento.status === "rejected").map((intento) => ((intento as PromiseRejectedResult).reason as { codigo?: string }).codigo)).toEqual(["accion_no_permitida"]);
      expect(await movimientos()).toContainEqual(["devolucion", "efectivo", -9_000]);
      expect((await movimientos())?.filter(([tipo]) => tipo === "devolucion")).toHaveLength(1);
      expect((await reservas().devoluciones("hecha")).find((devolucion) => devolucion.id === pendiente?.id)).toMatchObject({ medio: "efectivo", hechaPor: GESTIONA.usuarioId });
      expect(await reservas().marcarDevolucionHecha(crypto.randomUUID(), cobro)).toBeNull();
    });

    it("la devolución en efectivo sin turno abierto no se marca", async () => {
      const reserva = await pagada(15);
      await reservas().cancelar(reserva.id, { usuarioId: GESTIONA.usuarioId, motivo: "Cancelada por el complejo", devolucion: 9_000 });
      const [pendiente] = (await reservas().devoluciones("pendiente")).filter((devolucion) => devolucion.reservaId === reserva.id);

      await expect(reservas().marcarDevolucionHecha(pendiente?.id as string, { usuarioId: crypto.randomUUID(), medio: "efectivo", numeroOperacion: null })).rejects.toMatchObject({ codigo: "sin_turno_caja" });
      expect((await reservas().devoluciones("pendiente")).map(({ id }) => id)).toContain(pendiente?.id);
    });

    it("la inasistencia libera el horario, sigue en la agenda y solo se marca una vez", async () => {
      const reserva = await pagada(16);

      expect(await reservas().marcarInasistencia(reserva.id, GESTIONA.usuarioId)).toMatchObject({ estado: "no_se_presento", motivo: "No se presentó" });
      expect(await reservas().marcarInasistencia(reserva.id, GESTIONA.usuarioId)).toBeNull();
      expect((await reservas().delRango(hora(16), hora(17))).map(({ id, estado }) => [id, estado])).toEqual([[reserva.id, "no_se_presento"]]);
      expect(await pagada(16)).toMatchObject({ estado: "pagada" });
    });

    it("reprogramar a un turno más caro cobra la diferencia en el turno de quien cobra; sin turno, no se mueve", async () => {
      const reserva = await pagada(10, 6_000);

      const sinTurno = { usuarioId: crypto.randomUUID(), medio: "efectivo" as const, numeroOperacion: null };
      await expect(reservas().reprogramar(reserva.id, { canchaId, inicio: hora(18), fin: hora(19), diferencia: 3_000, usuarioId: sinTurno.usuarioId, cobro: sinTurno })).rejects.toMatchObject({ codigo: "sin_turno_caja" });
      expect(await reservas().buscar(reserva.id)).toMatchObject({ inicio: hora(10), reprogramada: false });

      const cobro = { usuarioId: GESTIONA.usuarioId, medio: "plin" as const, numeroOperacion: "77" };
      const movida = await reservas().reprogramar(reserva.id, { canchaId, inicio: hora(18), fin: hora(19), diferencia: 3_000, usuarioId: GESTIONA.usuarioId, cobro });

      expect(movida).toMatchObject({ inicio: hora(18), reprogramada: true, diferenciaPorCobrar: 0 });
      expect(await movimientos()).toContainEqual(["diferencia", "plin", 3_000]);
    });
  });

  describe("anular ventas", () => {
    const ADMIN = crypto.randomUUID();
    const ANULA = { usuarioId: crypto.randomUUID(), usuarioNombre: "Ana Anula" };
    let mani: string;
    const vender = (cantidad: number, medio: "efectivo" | "yape" = "efectivo") =>
      tienda().vender({ id: crypto.randomUUID(), lineas: [{ productoId: mani, cantidad }], medio, recibido: null, numeroOperacion: null, usuarioId: ANULA.usuarioId });
    const movimientos = async () => (await caja().turnoAbierto(ANULA.usuarioId))?.movimientos.map(({ tipo, medio, monto }) => [tipo, medio, monto]);

    beforeAll(async () => {
      await caja().abrir({ ...ANULA, inicial: 0 });
      mani = (await tienda().crear({ nombre: "Maní", categoria: "golosinas", codigo: "MANI-1", precio: 100, costo: 40, stockMinimo: 0, stockInicial: 10 }, ADMIN)).id;
    });

    it("vuelve el stock, entra la anulación en negativo y queda auditada; dos a la vez anulan una sola", async () => {
      const { venta } = await vender(4, "yape");
      expect((await tienda().buscar(mani))?.stock).toBe(6);

      const conexionesPropias = [new ConexionesDeEmpresa(cadenaServidor), new ConexionesDeEmpresa(cadenaServidor)];
      const intentos = await Promise.allSettled(
        conexionesPropias.map((conexion) => new TiendaPostgres(conexion.base(baseEmpresa), EMPRESA).anular(venta.id, { motivo: "Error de cobro", usuarioId: ADMIN })),
      );
      await Promise.all(conexionesPropias.map((conexion) => conexion.cerrar()));

      expect(intentos.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
      expect(intentos.filter((intento) => intento.status === "rejected").map((intento) => ((intento as PromiseRejectedResult).reason as { codigo?: string }).codigo)).toEqual(["accion_no_permitida"]);
      expect(await tienda().venta(venta.id)).toMatchObject({ estado: "anulada", motivoAnulacion: "Error de cobro" });
      expect((await tienda().buscar(mani))?.stock).toBe(10);
      expect((await tienda().movimientos(mani))[0]).toMatchObject({ tipo: "anulacion", cantidad: 4, stockDespues: 10, motivo: "Error de cobro" });
      expect(await movimientos()).toEqual([["venta", "yape", 400], ["anulacion", "yape", -400]]);
      const [auditada] = (await enLaEmpresa(EMPRESA, (tx) => tx.execute(sql`select accion from auditoria where despues->>'ventaId' = ${venta.id} and accion = 'venta.anular'`))) as unknown as { accion: string }[];
      expect(auditada?.accion).toBe("venta.anular");
      expect(await tienda().anular(crypto.randomUUID(), { motivo: "Error de cobro", usuarioId: ADMIN })).toBeNull();
    });

    it("con el turno cerrado no se anula y nada cambia", async () => {
      const { venta } = await vender(2);
      await caja().enTurnoAbierto(ANULA.usuarioId, async ({ turno, movimientos: lista }, operaciones) => {
        await operaciones.cerrar({ esperado: calcularEsperado(turno.inicial, lista), contado: { efectivo: 200, yape: 0, plin: 0 } });
      });

      await expect(tienda().anular(venta.id, { motivo: "Error de cobro", usuarioId: ADMIN })).rejects.toMatchObject({ codigo: "accion_no_permitida" });
      expect(await tienda().venta(venta.id)).toMatchObject({ estado: "cobrada" });
      expect((await tienda().buscar(mani))?.stock).toBe(8);
    });
  });
});
