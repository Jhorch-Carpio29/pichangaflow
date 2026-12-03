/** Iniciales de un nombre: "Canchas Lima" da "CL" y "mundialito" da "MU". */
export function inicialesDe(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  const iniciales = palabras.length > 1 ? palabras.slice(0, 2).map((palabra) => palabra[0]) : [...(palabras[0] ?? "").slice(0, 2)];
  return iniciales.join("").toUpperCase();
}
