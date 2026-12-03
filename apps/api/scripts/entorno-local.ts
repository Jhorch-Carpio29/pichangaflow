/**
 * Carga `apps/api/.dev.vars` si existe. En GitHub Actions no existe y las variables
 * llegan como secretos del entorno.
 */
export function cargarEntornoLocal(): void {
  try {
    process.loadEnvFile(".dev.vars");
  } catch {
    // Sin archivo local: se usan las variables del entorno.
  }
}
