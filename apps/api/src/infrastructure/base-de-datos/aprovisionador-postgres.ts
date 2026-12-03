import type { AprovisionadorBases } from "../../application/puertos/empresas";
import type { Empresa } from "../../domain/empresa/empresa";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "./conexion";
import { migrarBaseEmpresa } from "./migrador";

const NOMBRE_SEGURO = /^pf_[a-z0-9_]+$/;
const BASE_YA_EXISTE = "42P04";

/**
 * Crea y migra la base de cada empresa con conexiones directas a Neon.
 * No usa Hyperdrive: cada configuración de Hyperdrive apunta a una sola base.
 */
export class AprovisionadorPostgres implements AprovisionadorBases {
  constructor(private readonly cadenaDirecta: string) {}

  async preparar(empresa: Empresa): Promise<void> {
    const sqlControl = abrirConexion(this.cadenaDirecta);
    const sqlEmpresa = abrirConexion(cadenaParaBase(this.cadenaDirecta, empresa.nombreBase));

    try {
      await this.crearBase(sqlControl, empresa.nombreBase);
      await migrarBaseEmpresa(sqlEmpresa, sqlControl, empresa.id);
      await this.registrarComplejo(sqlEmpresa, empresa);
    } finally {
      await Promise.all([sqlEmpresa.end({ timeout: 5 }), sqlControl.end({ timeout: 5 })]);
    }
  }

  private async crearBase(sqlControl: ConexionSql, nombre: string) {
    // El nombre va dentro del SQL porque CREATE DATABASE no acepta parámetros.
    if (!NOMBRE_SEGURO.test(nombre)) throw new Error("Nombre de base no permitido");

    try {
      await sqlControl.unsafe(`create database "${nombre}"`);
    } catch (error) {
      if ((error as { code?: string }).code !== BASE_YA_EXISTE) throw error;
    }
  }

  private async registrarComplejo(sql: ConexionSql, empresa: Empresa) {
    await sql.begin(async (transaccion) => {
      await transaccion`select set_config('app.empresa_id', ${empresa.id}, true)`;
      await transaccion`
        insert into complejo (empresa_id, nombre) values (${empresa.id}, ${empresa.nombre})
        on conflict (empresa_id) do nothing
      `;
    });
  }
}
