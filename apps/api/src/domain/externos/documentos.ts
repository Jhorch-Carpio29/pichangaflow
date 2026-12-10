/** Palabras que van en minúscula dentro de un nombre o razón social ("de la Cruz"). */
const MENORES = new Set(["de", "del", "la", "las", "los", "y", "e", "da", "van", "von"]);

/** "PEREZ DE LA CRUZ" → "Perez de la Cruz". Las APIs devuelven los nombres en mayúsculas. */
export function conMayusculaInicial(texto: string): string {
  return texto
    .trim()
    .toLocaleLowerCase("es-PE")
    .split(/\s+/)
    .filter(Boolean)
    .map((palabra, indice) => (indice > 0 && MENORES.has(palabra) ? palabra : palabra.charAt(0).toLocaleUpperCase("es-PE") + palabra.slice(1)))
    .join(" ");
}

/** Arma el nombre completo en el orden de un formulario: nombres y luego apellidos. */
export function nombreCompleto(nombres: string, apellidoPaterno: string, apellidoMaterno: string): string {
  return conMayusculaInicial([nombres, apellidoPaterno, apellidoMaterno].filter(Boolean).join(" "));
}

/** Oculta el DNI en los logs (RNF-PRI-04): solo los 2 últimos dígitos. */
export function dniOculto(numero: string): string {
  return `******${numero.slice(-2)}`;
}

/** Consultas de DNI y RUC permitidas al día: el cliente solo llena su perfil; el personal atiende a muchos. */
export const CONSULTAS_AL_DIA = { cliente: 5, personal: 100 } as const;
