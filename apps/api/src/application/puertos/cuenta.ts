import type { CambioPerfil, PendienteCuenta } from "@pichangaflow/shared";

export type PerfilGuardado = { nombre: string; correo: string; dni: string | null; celular: string | null };

export type ComplejoGuardado = { empresaId: string; favorito: boolean; reservoEn: Date | null };

/** La cuenta del cliente, en la base de control (una para todos los complejos). */
export interface RepositorioCuenta {
  perfil(usuarioId: string): Promise<PerfilGuardado | null>;
  guardarPerfil(usuarioId: string, cambio: CambioPerfil): Promise<void>;
  /** Correo nuevo que espera confirmación, si el enlace sigue vigente. */
  correoPendiente(usuarioId: string, ahora: Date): Promise<string | null>;
  /** Anota que el cliente reservó en la empresa (no hace nada si ya estaba). */
  registrarComplejo(usuarioId: string, empresaId: string, ahora: Date): Promise<void>;
  complejos(usuarioId: string): Promise<ComplejoGuardado[]>;
  marcarFavorito(usuarioId: string, empresaId: string, favorito: boolean, ahora: Date): Promise<void>;
  tieneMembresiaActiva(usuarioId: string): Promise<boolean>;
  /** Anonimiza la cuenta y borra sesiones, enlaces y complejos. */
  eliminar(usuarioId: string, correoAnonimo: string, ahora: Date): Promise<void>;
}

export type FilaHistorialGuardada = {
  id: string;
  cancha: string;
  inicio: Date;
  fin: Date;
  monto: number;
  estado: "separada" | "por_verificar" | "pagada" | "vencida" | "cancelada" | "no_se_presento";
  medio: "yape" | "plin" | "efectivo" | "culqi" | null;
};

export type ExportacionEmpresa = { reservas: unknown[]; eventos: unknown[]; avisos: unknown[] };

/** Lo del cliente dentro de la base de una empresa. */
export interface DatosDeCliente {
  historial(usuarioId: string, filtros: { anio?: number; antesDe?: { inicio: Date; id: string }; limite: number }): Promise<FilaHistorialGuardada[]>;
  /** Reservas y eventos activos a futuro (impiden eliminar la cuenta). */
  pendientes(usuarioId: string, ahora: Date): Promise<Omit<PendienteCuenta, "complejo">[]>;
  exportar(usuarioId: string): Promise<ExportacionEmpresa>;
  /** Borra o reemplaza los datos personales; montos, fechas y estados no cambian. */
  anonimizar(usuarioId: string, nombre: string): Promise<void>;
}
