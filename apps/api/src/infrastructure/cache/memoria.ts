/**
 * Caché 3 de la arquitectura: memoria del Worker. Vive mientras el Worker siga caliente
 * y cada centro de datos tiene la suya, por eso solo guarda datos que pueden esperar unos segundos.
 */
export class MemoriaConVencimiento<T> {
  private readonly valores = new Map<string, { valor: T; vence: number }>();

  constructor(
    private readonly milisegundos: number,
    private readonly tope = 500,
    private readonly ahora: () => number = Date.now,
  ) {}

  /** `undefined` si no está o ya venció; un valor guardado puede ser `null` (no existe). */
  leer(clave: string): T | undefined {
    const guardado = this.valores.get(clave);
    if (!guardado) return undefined;
    if (guardado.vence <= this.ahora()) {
      this.valores.delete(clave);
      return undefined;
    }
    return guardado.valor;
  }

  guardar(clave: string, valor: T): void {
    // Al llegar al tope se descarta la más antigua: el Map conserva el orden de llegada.
    if (!this.valores.has(clave) && this.valores.size >= this.tope) {
      const primera = this.valores.keys().next().value;
      if (primera !== undefined) this.valores.delete(primera);
    }
    this.valores.delete(clave);
    this.valores.set(clave, { valor, vence: this.ahora() + this.milisegundos });
  }

  olvidar(clave: string): void {
    this.valores.delete(clave);
  }

  /** Olvida las entradas cuyo valor cumple la condición. */
  olvidarSi(condicion: (valor: T) => boolean): void {
    for (const [clave, { valor }] of this.valores) if (condicion(valor)) this.valores.delete(clave);
  }

  get cantidad(): number {
    return this.valores.size;
  }
}
