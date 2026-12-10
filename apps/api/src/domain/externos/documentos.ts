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

/** Fecha "AAAA-MM-DD" desde "AAAA-MM-DD" o "DD/MM/AAAA"; cualquier otra cosa, `null`. */
export function fechaIso(texto: string | null): string | null {
  if (!texto) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  const peruana = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  const [anio, mes, dia] = iso ? [iso[1], iso[2], iso[3]] : peruana ? [peruana[3], peruana[2], peruana[1]] : [];
  if (!anio || !mes || !dia) return null;
  const fecha = new Date(`${anio}-${mes}-${dia}T00:00:00Z`);
  return Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== `${anio}-${mes}-${dia}` ? null : `${anio}-${mes}-${dia}`;
}

/** "MASCULINO", "M", "FEMENINO" o "F" → "M" o "F". */
export function sexoDe(texto: string | null): "M" | "F" | null {
  const inicial = texto?.trim().charAt(0).toUpperCase();
  return inicial === "M" || inicial === "F" ? inicial : null;
}

/** Oculta el DNI en los logs (RNF-PRI-04): solo los 2 últimos dígitos. */
export function dniOculto(numero: string): string {
  return `******${numero.slice(-2)}`;
}

/** Consultas de DNI y RUC permitidas al día: el cliente solo llena su perfil; el personal atiende a muchos. */
export const CONSULTAS_AL_DIA = { cliente: 5, personal: 100 } as const;
