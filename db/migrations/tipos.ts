/** Migración SQL versionada. Es un módulo TypeScript porque los Workers no leen archivos. */
export type Migracion = {
  version: number;
  nombre: string;
  sql: string;
};
