/** CSV que Excel en español abre bien: BOM UTF-8, coma como separador y montos con punto y 2 decimales. */

export type ColumnaCsv<Fila> = { titulo: string; valor: (fila: Fila) => string | number | null };

const escapar = (valor: string | number | null) => {
  const texto = valor === null ? "" : String(valor);
  return /[",\n\r]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
};

/** Céntimos a soles con 2 decimales y punto: 12345 → "123.45". */
export const solesCsv = (centimos: number) => (centimos / 100).toFixed(2);

export function crearCsv<Fila>(columnas: readonly ColumnaCsv<Fila>[], filas: readonly Fila[]): string {
  const lineas = [columnas.map(({ titulo }) => escapar(titulo)).join(","), ...filas.map((fila) => columnas.map(({ valor }) => escapar(valor(fila))).join(","))];
  return `\uFEFF${lineas.join("\r\n")}\r\n`;
}

/** Descarga el texto como archivo, sin pasar por el servidor. */
export function descargarCsv(nombre: string, contenido: string) {
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(new Blob([contenido], { type: "text/csv;charset=utf-8" }));
  enlace.download = nombre.endsWith(".csv") ? nombre : `${nombre}.csv`;
  enlace.click();
  URL.revokeObjectURL(enlace.href);
}
