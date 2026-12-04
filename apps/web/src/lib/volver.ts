/**
 * A dónde volver después de ingresar o registrarse (por ejemplo, al turno que el cliente eligió).
 * Solo acepta rutas internas, para no redirigir a sitios externos.
 */
export function destinoPedido(): string | null {
  if (typeof window === "undefined") return null;
  const volver = new URLSearchParams(window.location.search).get("volver");
  return volver?.startsWith("/") && !volver.startsWith("//") ? volver : null;
}

/** Agrega el destino pedido a otra ruta de acceso, para no perderlo al pasar de ingresar a registrarse. */
export function conVolver(ruta: string): string {
  const volver = destinoPedido();
  return volver ? `${ruta}?volver=${encodeURIComponent(volver)}` : ruta;
}
