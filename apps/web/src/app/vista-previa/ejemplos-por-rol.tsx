import type { Agenda, Cochera, PanelGlobal, PagosPorVerificar, Producto, Puerta, Reserva, TurnoCaja } from "@pichangaflow/shared";
import type { Rol } from "@/config/menus";
import { VistaCajero } from "@/modulos/inicio/dashboard-cajero";
import { VistaGaritero } from "@/modulos/inicio/dashboard-garitero";
import { VistaCliente } from "@/modulos/inicio/inicio-cliente";
import { VistaGlobal } from "@/modulos/plataforma/panel-global";
import { DashboardEjemplo } from "./dashboard-ejemplo";

/** Datos de ejemplo para ver el dashboard de cada rol sin servidor. Las horas se arman desde "ahora". */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const AHORA = new Date();
const HORA = 3_600_000;
const enHoras = (horas: number) => new Date(Math.floor(AHORA.getTime() / HORA) * HORA + horas * HORA).toISOString();
const CANCHAS = ["Cancha 1 · Grass", "Cancha 2 · Losa", "Cancha 3 · Techada"];
const CLIENTES = ["Luis Huamán", "Rosa Quispe", "Jorge Palomino", "Ana Cárdenas", "Pedro Mendoza", "Kevin Rojas", "Milagros Tito"];

function reserva(n: number, desde: number, horas: number, cancha: number, estado: Reserva["estado"]): Reserva {
  return {
    id: id(100 + n), canchaId: id(cancha + 1), canchaNombre: CANCHAS[cancha]!, inicio: enHoras(desde), fin: enHoras(desde + horas), turnos: horas, monto: 7_000 * horas, estado,
    venceEn: null, motivo: null, reprogramada: false, diferenciaPorCobrar: 0, pago: null, mediosPago: [], cliente: { nombre: CLIENTES[n % CLIENTES.length]!, correo: null, celular: null }, acciones: null,
  };
}

const reservas = [
  reserva(0, -3, 1, 0, "pagada"), reserva(1, -1, 2, 1, "pagada"), reserva(2, 0, 1, 0, "pagada"), reserva(3, 0, 1, 2, "por_verificar"),
  reserva(4, 1, 1, 0, "separada"), reserva(5, 1, 2, 2, "pagada"), reserva(6, 2, 1, 1, "pagada"), reserva(7, 3, 1, 0, "por_verificar"), reserva(8, 3, 1, 2, "pagada"), reserva(9, 4, 2, 1, "separada"),
];
const agenda: Agenda = { fecha: AHORA.toISOString().slice(0, 10), reservas };

const turno: TurnoCaja = {
  id: id(1), usuarioNombre: "Carla Ruiz", inicial: 10_000, estado: "abierto", abiertoEn: enHoras(-4), cerradoEn: null,
  esperado: { efectivo: 48_500, yape: 63_000, plin: 21_000 }, contado: null, diferencia: null, movimientos: 14, largo: false,
};
const pagos: PagosPorVerificar = {
  avisoMin: 15,
  pagos: [
    { reserva: reservas[3]!, subidoEn: enHoras(-1), minutos: 22, atrasado: true },
    { reserva: reservas[7]!, subidoEn: enHoras(0), minutos: 6, atrasado: false },
  ],
};
const producto = (n: number, nombre: string, stock: number, bajo: boolean): Producto =>
  ({ id: id(200 + n), nombre, categoria: "bebidas", codigo: `COD-${n}`, precio: 250, costo: 120, stock, stockMinimo: 6, activo: true, fotoUrl: null, stockBajo: bajo }) as Producto;
const productos = [producto(1, "Agua 625 ml", 3, true), producto(2, "Gatorade", 0, true), producto(3, "Sublime", 30, false)];

const cochera: Cochera = {
  configuracion: { espacios: 20, tarifaHora: 300, horasGratis: 2, activa: true },
  ocupados: 13,
  libres: 7,
  adentro: [
    { id: id(301), placa: "ABC123", tipo: "auto", reservaId: null, reserva: "Luis Huamán · 7:00 p. m.", ingreso: enHoras(-1), salida: null, minutos: null, monto: null, medio: null },
    { id: id(302), placa: "M4521X", tipo: "moto", reservaId: null, reserva: null, ingreso: enHoras(-2), salida: null, minutos: null, monto: null, medio: null },
    { id: id(303), placa: "BXF902", tipo: "auto", reservaId: null, reserva: "Rosa Quispe · 8:00 p. m.", ingreso: enHoras(0), salida: null, minutos: null, monto: null, medio: null },
    ...Array.from({ length: 10 }, (_, i) => ({ id: id(310 + i), placa: `AUT${100 + i}`, tipo: (i % 4 === 0 ? "moto" : i % 5 === 0 ? "otro" : "auto") as "auto", reservaId: null, reserva: null, ingreso: enHoras(-1), salida: null, minutos: null, monto: null, medio: null })),
  ],
};
const puerta: Puerta = {
  concierto: { id: id(400), nombre: "Concierto de Producciones Andinas", primerDia: agenda.fecha, ultimoDia: agenda.fecha },
  aforo: { eventoId: id(400), aforo: 800, porGenerar: 50, tipos: [], total: { generadas: 750, usadas: 486, anuladas: 4, disponibles: 260 } },
  proximo: null,
};

const historialCliente = [
  ...Array.from({ length: 14 }, (_, i) => reserva(20 + i, -24 * (6 + i * 11), i % 3 === 0 ? 2 : 1, i % 3, "pagada")),
  reserva(40, 26, 1, 0, "separada"),
  reserva(41, 24 * 5, 2, 2, "pagada"),
];

const panelGlobal: PanelGlobal = {
  hoy: agenda.fecha,
  empresas: { activas: 18, suspendidas: 2, conError: 1, preparando: 1 },
  totalHoy: { reservas: 214, ventas: 384_050, mensajes: 132 },
  totalMes: { reservas: 4_870, ventas: 8_912_300, mensajes: 3_405 },
  porEmpresa: ["Canchas Lima", "Mundialito", "Gol Sur", "La Bombonera", "Huamanga Fútbol", "El Potrero", "Club Ayacucho"].map((nombre, i) => ({
    id: id(500 + i), nombre, subdominio: nombre.toLowerCase().replace(/[^a-z]/g, "").slice(0, 10), estado: i === 2 ? "suspendida" : "activa",
    hoy: { reservas: 40 - i * 4, ventas: 60_000 - i * 6_000, mensajes: 25 - i * 2 },
    mes: { reservas: 1_200 - i * 140 + (i % 2) * 90, ventas: 1_500_000 - i * 150_000, mensajes: 700 - i * 80 },
  })),
  errores: [],
};

/** El dashboard de cada rol con datos de ejemplo. */
export function EjemploPorRol({ rol }: { rol: Rol }) {
  if (rol === "cajero") return <VistaCajero agenda={agenda} turno={turno} pagos={pagos} productos={productos} ventas={[]} ahora={AHORA} />;
  if (rol === "garitero") return <VistaGaritero agenda={agenda} cochera={cochera} puerta={puerta} ahora={AHORA} />;
  if (rol === "cliente") return <VistaCliente nombre="Luis Huamán" reservas={historialCliente} ahora={AHORA} />;
  if (rol === "admin-global") return <VistaGlobal panel={panelGlobal} />;
  return <DashboardEjemplo />;
}
