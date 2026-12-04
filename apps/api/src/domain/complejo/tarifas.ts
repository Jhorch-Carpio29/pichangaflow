import { aMinutos, DIAS_SEMANA, type DiaSemana, type Tarifa } from "@pichangaflow/shared";
import { ErrorDeNegocio } from "../errores";

/** Las franjas de un mismo día no pueden cruzarse: un turno tendría dos precios. */
export function buscarCruces(tarifas: readonly Tarifa[]): string[] {
  const cruces: string[] = [];

  for (const dia of [1, 2, 3, 4, 5, 6, 7] as DiaSemana[]) {
    const delDia = tarifas
      .filter((tarifa) => tarifa.dias.includes(dia))
      .map((tarifa) => ({ ...tarifa, inicio: aMinutos(tarifa.desde), fin: aMinutos(tarifa.hasta) }))
      .sort((a, b) => a.inicio - b.inicio);

    for (let i = 1; i < delDia.length; i += 1) {
      const anterior = delDia[i - 1];
      const actual = delDia[i];
      if (anterior && actual && actual.inicio < anterior.fin) {
        cruces.push(`${DIAS_SEMANA[dia]}: ${anterior.desde}–${anterior.hasta} y ${actual.desde}–${actual.hasta}`);
      }
    }
  }

  return cruces;
}

export function validarTarifas(tarifas: readonly Tarifa[]): void {
  const cruces = buscarCruces(tarifas);

  if (cruces.length > 0) {
    throw new ErrorDeNegocio("datos_invalidos", `Hay franjas que se cruzan. ${cruces.join(". ")}.`);
  }
}

/** El precio de una cancha en un día de la semana y un minuto del día, o `null` si no tiene tarifa. */
export function precioEn(tarifas: readonly Tarifa[], dia: DiaSemana, minuto: number): number | null {
  const tarifa = tarifas.find((actual) => actual.dias.includes(dia) && aMinutos(actual.desde) <= minuto && minuto < aMinutos(actual.hasta));
  return tarifa?.precio ?? null;
}
