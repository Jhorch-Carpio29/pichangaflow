type Punto = [number, number];

/** Curva suave (Catmull-Rom a Bézier) que pasa por todos los puntos, sin pasarse de los extremos. */
export function curvaSuave(puntos: readonly Punto[]): string {
  if (puntos.length === 0) return "";
  if (puntos.length === 1) return `M${puntos[0]![0]},${puntos[0]![1]}`;
  let ruta = `M${puntos[0]![0]},${puntos[0]![1]}`;
  for (let i = 0; i < puntos.length - 1; i++) {
    const p0 = puntos[i - 1] ?? puntos[i]!;
    const p1 = puntos[i]!;
    const p2 = puntos[i + 1]!;
    const p3 = puntos[i + 2] ?? p2;
    const minY = Math.min(p1[1], p2[1]);
    const maxY = Math.max(p1[1], p2[1]);
    const limitar = (y: number) => Math.min(maxY, Math.max(minY, y));
    const c1: Punto = [p1[0] + (p2[0] - p0[0]) / 6, limitar(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2: Punto = [p2[0] - (p3[0] - p1[0]) / 6, limitar(p2[1] - (p3[1] - p1[1]) / 6)];
    ruta += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return ruta;
}
