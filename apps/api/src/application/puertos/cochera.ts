import type { ConfiguracionCochera, MedioCaja, TipoVehiculo } from "@pichangaflow/shared";

export type EstadiaGuardada = {
  id: string;
  placa: string;
  tipo: TipoVehiculo;
  reservaId: string | null;
  /** "Ana Torres · 19:00", si la placa viene con una reserva. */
  reserva: string | null;
  /** La reserva sigue pagada: da las horas gratis. */
  reservaPagada: boolean;
  ingreso: Date;
  salida: Date | null;
  minutos: number | null;
  monto: number | null;
  medio: MedioCaja | null;
};

export type NuevaEstadia = { id: string; placa: string; tipo: TipoVehiculo; reservaId: string | null; usuarioId: string; hoy: string };

export type SalidaDeEstadia = {
  usuarioId: string;
  ahora: Date;
  medio: MedioCaja;
  numeroOperacion: string | null;
  /** Minutos y monto con la configuración vigente, calculados dentro de la transacción. */
  cobrar: (estadia: EstadiaGuardada, configuracion: ConfiguracionCochera) => { minutos: number; monto: number };
};

/** La cochera de la empresa: una configuración y las estadías de cada vehículo. */
export interface RepositorioCochera {
  configuracion(): Promise<ConfiguracionCochera>;
  /** No baja los espacios por debajo de los ocupados. */
  configurar(datos: ConfiguracionCochera, usuarioId: string): Promise<void>;
  adentro(): Promise<EstadiaGuardada[]>;
  buscar(id: string): Promise<EstadiaGuardada | null>;
  /** Llena, inactiva o placa adentro: error. Repetir el mismo `id` devuelve la misma estadía. */
  ingresar(datos: NuevaEstadia): Promise<{ estadia: EstadiaGuardada; nueva: boolean }>;
  /** Cierra la estadía y, si hay monto, lo cobra en el turno de quien registra la salida. */
  salir(id: string, datos: SalidaDeEstadia): Promise<{ estadia: EstadiaGuardada; nueva: boolean } | null>;
}
