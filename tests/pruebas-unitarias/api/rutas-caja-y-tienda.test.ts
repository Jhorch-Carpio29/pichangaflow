import { NADIE, probarMatriz, type Caso, type Rol } from "./matriz-rutas";
import { PNG } from "./escenario-reservas";

/** Cada rol contra cada ruta nueva de caja y tienda (T033 de la 007, SC-006). */

const CAJA: Rol[] = ["cajero", "admin"];
const ADMIN: Rol[] = ["admin"];
const PRODUCTO = { nombre: "Agua 625 ml", categoria: "bebidas", codigo: "AGUA-1", precio: 200, costo: 100, stockMinimo: 2 };
const TURNO_PROPIO: Rol[] = ["garitero", "cajero", "admin"];

const CASOS: Caso[] = [
  // Turno de caja
  // Su propio turno: también el garitero, que cobra la cochera (008).
  { metodo: "GET", ruta: "/api/caja/turno", permitidos: TURNO_PROPIO },
  { metodo: "POST", ruta: "/api/caja/turno", cuerpo: { inicial: 0 }, permitidos: TURNO_PROPIO },
  { metodo: "GET", ruta: "/api/caja/turno/movimientos", permitidos: TURNO_PROPIO },
  { metodo: "POST", ruta: "/api/caja/turno/movimientos", cuerpo: { tipo: "ingreso", monto: 100, motivo: "Sencillo" }, permitidos: TURNO_PROPIO },
  { metodo: "POST", ruta: "/api/caja/turno/cerrar", cuerpo: { contado: { efectivo: 0, yape: 0, plin: 0 } }, permitidos: TURNO_PROPIO },
  { metodo: "GET", ruta: "/api/caja/turnos", permitidos: CAJA },
  { metodo: "GET", ruta: `/api/caja/turnos/${NADIE}`, permitidos: CAJA },
  // Mostrador, devoluciones e inasistencia
  { metodo: "GET", ruta: "/api/clientes-mostrador?dni=45678912", permitidos: CAJA },
  { metodo: "POST", ruta: "/api/clientes-mostrador", cuerpo: { dni: "45678912", nombre: "Luis Quispe", celular: "987111222" }, permitidos: CAJA },
  {
    metodo: "POST",
    ruta: "/api/reservas/mostrador",
    cuerpo: { id: crypto.randomUUID(), canchaId: NADIE, inicio: "2030-01-07T19:00:00-05:00", turnos: 1, clienteId: NADIE, medio: "efectivo" },
    permitidos: CAJA,
  },
  { metodo: "POST", ruta: `/api/reservas/${NADIE}/inasistencia`, permitidos: CAJA },
  { metodo: "GET", ruta: "/api/devoluciones?estado=pendiente", permitidos: CAJA },
  { metodo: "POST", ruta: `/api/devoluciones/${NADIE}/hecha`, cuerpo: { medio: "yape" }, permitidos: CAJA },
  // Comprobantes
  { metodo: "POST", ruta: "/api/comprobantes", cuerpo: { reservaId: NADIE }, permitidos: CAJA },
  { metodo: "GET", ruta: "/api/comprobantes/1", permitidos: CAJA },
  { metodo: "POST", ruta: "/api/comprobantes/1/enviar", cuerpo: { correo: "luis@ejemplo.pe" }, permitidos: CAJA },
  // Productos e inventario
  { metodo: "GET", ruta: "/api/productos", permitidos: CAJA },
  { metodo: "GET", ruta: "/api/productos/codigo/AGUA-1", permitidos: CAJA },
  { metodo: "POST", ruta: "/api/productos", cuerpo: { ...PRODUCTO, stockInicial: 5 }, permitidos: ADMIN },
  { metodo: "PUT", ruta: `/api/productos/${NADIE}`, cuerpo: PRODUCTO, permitidos: ADMIN },
  { metodo: "PUT", ruta: `/api/productos/${NADIE}/estado`, cuerpo: { activo: false }, permitidos: ADMIN },
  { metodo: "PUT", ruta: `/api/productos/${NADIE}/foto`, cuerpo: PNG, permitidos: ADMIN },
  { metodo: "GET", ruta: "/api/inventario", permitidos: ADMIN },
  { metodo: "POST", ruta: `/api/productos/${NADIE}/movimientos`, cuerpo: { tipo: "entrada", cantidad: 5, motivo: "Compra" }, permitidos: ADMIN },
  { metodo: "GET", ruta: `/api/productos/${NADIE}/movimientos`, permitidos: ADMIN },
  // Ventas
  { metodo: "POST", ruta: "/api/ventas", cuerpo: { id: crypto.randomUUID(), lineas: [{ productoId: NADIE, cantidad: 1 }], medio: "yape" }, permitidos: CAJA },
  { metodo: "GET", ruta: "/api/ventas", permitidos: CAJA },
  { metodo: "POST", ruta: `/api/ventas/${NADIE}/anular`, cuerpo: { motivo: "Error de cobro" }, permitidos: ADMIN },
];

probarMatriz("cada rol contra cada ruta de caja y tienda (T033, SC-006)", CASOS);
