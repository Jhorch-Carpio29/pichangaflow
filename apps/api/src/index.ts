import { abrirDependencias } from "./infrastructure/abrir-dependencias";
import { VerificadorPostgres } from "./infrastructure/base-de-datos/verificador-postgres";
import { direccionParaTareas, esEntornoLocal, leerCadenaDeControl, leerConfiguracion, type Entorno } from "./infrastructure/config/entorno";
import { crearApp } from "./interface/http/app";
import { crearTareasProgramadas } from "./interface/programadas";

const abrirConEntorno = (entorno: Entorno) => abrirDependencias(leerConfiguracion(entorno));

const app = crearApp<Entorno>({
  verificadorPara: (entorno) => new VerificadorPostgres(leerCadenaDeControl(entorno)),
  abrirDependencias: abrirConEntorno,
  confiaHostReenviado: esEntornoLocal,
});

/** Punto de entrada: aquí se unen las capas. `fetch` atiende la web y `scheduled`, las tareas programadas. */
const worker = {
  fetch: app.fetch,
  scheduled: crearTareasProgramadas<Entorno>(abrirConEntorno, direccionParaTareas),
};

export default worker;

/** Cloudflare crea una instancia de esta clase por empresa: la sala en vivo. */
export { SalaEmpresa } from "./infrastructure/en-vivo/sala-empresa";
