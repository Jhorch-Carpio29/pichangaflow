import type { Contribuyente, HoraClima, PersonaConsultada } from "@pichangaflow/shared";
import type { ConsultaDocumentos, FuenteClima } from "../../../apps/api/src/application/puertos/externos";
import { CacheExternaEnMemoria, LimiteConsultasEnMemoria } from "../../../apps/api/src/infrastructure/externos/cache-externa";

export const PERSONA: PersonaConsultada = { numero: "45678912", nombres: "Juan Carlos", apellidoPaterno: "Pérez", apellidoMaterno: "De la Cruz", nombreCompleto: "Juan Carlos Pérez de la Cruz", direccion: null, distrito: null, provincia: null, departamento: null, fechaNacimiento: null, sexo: null, fuente: "Decolecta" };
export const CONTRIBUYENTE: Contribuyente = { numero: "20131312955", razonSocial: "SUPERINTENDENCIA NACIONAL DE ADUANAS Y DE ADMINISTRACION TRIBUTARIA - SUNAT", direccion: "AV. GARCILASO DE LA VEGA NRO. 1472", estado: "ACTIVO", condicion: "HABIDO", fuente: "Decolecta" };

/** APIs externas simuladas: cuentan los pedidos y pueden fallar. */
export function externosEnMemoria() {
  const estado = { pedidos: [] as string[], conocidos: new Set([PERSONA.numero, CONTRIBUYENTE.numero]), climaFalla: false, pedidosClima: 0 };
  const documentos: ConsultaDocumentos = {
    dni: async (numero, completo) => {
      estado.pedidos.push(`${completo ? "dni-completo" : "dni"}:${numero}`);
      if (!estado.conocidos.has(numero)) return null;
      return completo ? { ...PERSONA, numero, direccion: "Jr. Lima 123", distrito: "Ayacucho", provincia: "Huamanga", departamento: "Ayacucho", fechaNacimiento: "1990-05-20", sexo: "M", fuente: "Factiliza" } : { ...PERSONA, numero };
    },
    ruc: async (numero) => {
      estado.pedidos.push(`ruc:${numero}`);
      return estado.conocidos.has(numero) ? { ...CONTRIBUYENTE, numero } : null;
    },
  };
  const clima: FuenteClima = {
    porHora: async (): Promise<HoraClima[]> => {
      estado.pedidosClima += 1;
      if (estado.climaFalla) throw new Error("Open-Meteo no responde");
      return [
        { hora: "19:00", temperatura: 19, lluvia: 10, codigo: 2 },
        { hora: "20:00", temperatura: 18, lluvia: 60, codigo: 61 },
      ];
    },
  };
  return { estado, documentos, clima, cacheExterna: new CacheExternaEnMemoria(), limiteConsultas: new LimiteConsultasEnMemoria() };
}
