import { abrirDependencias } from "./infrastructure/abrir-dependencias";
import { VerificadorPostgres } from "./infrastructure/base-de-datos/verificador-postgres";
import { leerCadenaDeConexion, type Entorno } from "./infrastructure/config/entorno";
import { crearApp } from "./interface/http/app";

/** Punto de entrada: aquí se unen las capas. */
export default crearApp<Entorno>({
  verificadorPara: (entorno) => new VerificadorPostgres(leerCadenaDeConexion(entorno)),
  abrirDependencias: (entorno) => {
    const cadena = leerCadenaDeConexion(entorno);
    if (!cadena) throw new Error("Falta la conexión a la base de control");
    return abrirDependencias(cadena);
  },
  confiaHostReenviado: (entorno) => entorno.CONFIAR_HOST_REENVIADO === "si",
});
