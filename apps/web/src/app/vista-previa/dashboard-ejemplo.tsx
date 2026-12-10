import type { ReporteIngresos, ResumenDia } from "@pichangaflow/shared";
import { VistaDashboard } from "@/modulos/reportes/pantalla-dashboard";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const FECHA = "2030-03-14";

const resumen: ResumenDia = {
  fecha: FECHA,
  canchas: [
    { id: id(1), nombre: "Cancha 1 · Grass", horasAbiertas: 15, horasReservadas: 11, porcentaje: 73, cerrada: false },
    { id: id(2), nombre: "Cancha 2 · Losa", horasAbiertas: 15, horasReservadas: 8, porcentaje: 53, cerrada: false },
    { id: id(3), nombre: "Cancha 3 · Techada", horasAbiertas: 15, horasReservadas: 13, porcentaje: 87, cerrada: false },
    { id: id(4), nombre: "Cancha 4 · Vóley", horasAbiertas: 12, horasReservadas: 4, porcentaje: 33, cerrada: false },
  ],
  ingresos: { reservas: 184_000, tienda: 42_350, eventos: 35_000, cochera: 9_600, devoluciones: -4_000, total: 266_950, porMedio: { efectivo: 98_450, yape: 121_500, plin: 47_000, culqi: 0 } },
  pagosPorVerificar: 3,
  stockBajo: [
    { id: id(5), nombre: "Agua San Luis 625 ml", stock: 4, minimo: 12 },
    { id: id(6), nombre: "Gatorade 500 ml", stock: 0, minimo: 6 },
  ],
  proximosEventos: [
    { id: id(7), tipo: "campeonato", cliente: "Liga Barrial Huamanga", primerDia: "2030-03-16", ultimoDia: "2030-03-17", estado: "confirmado" },
    { id: id(8), tipo: "concierto", cliente: "Producciones Andinas", primerDia: "2030-03-19", ultimoDia: "2030-03-19", estado: "aprobado" },
  ],
  turnosAbiertos: [
    { id: id(9), usuarioNombre: "Carla Ruiz", abiertoEn: "2030-03-14T13:00:00.000Z" },
    { id: id(10), usuarioNombre: "Diego Quispe", abiertoEn: "2030-03-14T19:30:00.000Z" },
  ],
};

// Catorce días con un ritmo semanal: más los fines de semana.
const periodos = Array.from({ length: 14 }, (_, i) => {
  const fin = [5, 6, 12, 13].includes(i) ? 1.6 : 1;
  const reservas = Math.round((120_000 + ((i * 37) % 9) * 9_000) * fin);
  const tienda = Math.round((25_000 + ((i * 53) % 7) * 4_000) * fin);
  const eventos = i % 6 === 2 ? 60_000 : i % 4 === 0 ? 20_000 : 0;
  const cochera = Math.round((5_000 + ((i * 29) % 5) * 1_500) * fin);
  const inicio = new Date(Date.UTC(2030, 2, 1 + i)).toISOString().slice(0, 10);
  return { inicio, reservas, tienda, eventos, cochera, devoluciones: 0, total: reservas + tienda + eventos + cochera };
});
periodos[13] = { ...periodos[13]!, ...resumen.ingresos };

const suma = (clave: "reservas" | "tienda" | "eventos" | "cochera" | "devoluciones" | "total") => periodos.reduce((total, periodo) => total + periodo[clave], 0);
const tendencia: ReporteIngresos = {
  periodos,
  total: { reservas: suma("reservas"), tienda: suma("tienda"), eventos: suma("eventos"), cochera: suma("cochera"), devoluciones: suma("devoluciones"), total: suma("total") },
  porMedio: { efectivo: 0, yape: 0, plin: 0, culqi: 0 },
};

/** El dashboard real del admin con datos de ejemplo, sin pedir nada al servidor. */
export function DashboardEjemplo() {
  return <VistaDashboard resumen={resumen} tendencia={{ data: tendencia, isPending: false, isError: false }} />;
}
