import type { AprovisionadorBases } from "../../application/puertos/empresas";
import type { Empresa } from "../../domain/empresa/empresa";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "./conexion";
import { migrarBaseEmpresa } from "./migrador";

const NOMBRE_SEGURO = /^pf_[a-z0-9_]+$/;
const BASE_YA_EXISTE = "42P04";

export class AprovisionadorPostgres implements AprovisionadorBases {
  constructor(
    private readonly cadenaControl: string,
    private readonly sqlControl: ConexionSql,
  ) {}

  async preparar(empresa: Empresa): Promise<void> {
    await this.crearBase(empresa.nombreBase);

    const sqlEmpresa = abrirConexion(cadenaParaBase(this.cadenaControl, empresa.nombreBase));

    try {
      await migrarBaseEmpresa(sqlEmpresa, this.sqlControl, empresa.id);
      await this.registrarComplejo(sqlEmpresa, empresa);
    } finally {
      await sqlEmpresa.end({ timeout: 5 });
    }
  }

  private async crearBase(nombre: string) {
    // El nombre va dentro del SQL porque CREATE DATABASE no acepta parámetros.
    if (!NOMBRE_SEGURO.test(nombre)) throw new Error("Nombre de base no permitido");

    try {
      await this.sqlControl.unsafe(`create database "${nombre}"`);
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
