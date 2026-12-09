import { probarMatriz, type Caso, type Rol } from "./matriz-rutas";

/** Cada rol contra cada ruta de dashboard, reportes, clientes y auditoría (T025, SC-006): solo el admin. */

const ADMIN: Rol[] = ["admin"];
const RANGO = "desde=2030-01-01&hasta=2030-01-31";

const CASOS: Caso[] = [
  { metodo: "GET", ruta: "/api/reportes/hoy", permitidos: ADMIN },
  { metodo: "GET", ruta: `/api/reportes/ingresos?${RANGO}&agrupar=semana&medio=yape`, permitidos: ADMIN },
  { metodo: "GET", ruta: `/api/reportes/ocupacion?${RANGO}`, permitidos: ADMIN },
  { metodo: "GET", ruta: `/api/reportes/rankings?${RANGO}`, permitidos: ADMIN },
  { metodo: "GET", ruta: "/api/reportes/clientes?orden=gasto&buscar=ana", permitidos: ADMIN },
  { metodo: "GET", ruta: "/api/auditoria?categoria=pagos", permitidos: ADMIN },
];

probarMatriz("cada rol contra cada ruta de reportes", CASOS);
