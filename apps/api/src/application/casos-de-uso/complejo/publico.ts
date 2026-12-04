import { esquemaComplejoPublico, type CanchaPublica, type ComplejoPublico } from "@pichangaflow/shared";
import { urlDeArchivo } from "../../../domain/complejo/imagenes";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { Dependencias } from "../../dependencias";

type Deps = Pick<Dependencias, "complejoDe" | "canchasDe" | "horarioDe" | "cachePublica">;

const url = (clave: string) => urlDeArchivo(clave) as string;

/** Arma la vista pública desde la base de la empresa. Solo copia campos pensados para el público. */
async function armarVista(empresa: Empresa, deps: Deps): Promise<ComplejoPublico> {
  const [perfil, fotos, canchas, horario, tarifas] = await Promise.all([
    deps.complejoDe(empresa).obtenerPerfil(),
    deps.complejoDe(empresa).listarFotos(),
    deps.canchasDe(empresa).listar(),
    deps.horarioDe(empresa).obtenerHorario(),
    deps.horarioDe(empresa).todasLasTarifas(),
  ]);

  const visibles = canchas.filter((cancha) => cancha.estado !== "inactiva");

  return {
    nombre: empresa.nombre,
    descripcion: perfil.descripcion,
    direccion: perfil.direccion,
    latitud: perfil.latitud,
    longitud: perfil.longitud,
    telefono: perfil.telefono,
    whatsapp: perfil.whatsapp,
    horarioAtencion: perfil.horarioAtencion,
    servicios: perfil.servicios,
    colorMarca: empresa.colorMarca,
    logoUrl: urlDeArchivo(empresa.logoClave),
    fotos: fotos.map(({ id, clave }) => ({ id, url: url(clave) })),
    horario,
    canchas: visibles.map(({ id, nombre, deporte, superficie, techada, capacidad, estado, plano, fotos: fotosCancha }): CanchaPublica => {
      const precios = (tarifas.get(id)?.tarifas ?? []).map((tarifa) => tarifa.precio);
      return {
        id,
        nombre,
        deporte,
        superficie,
        techada,
        capacidad,
        estado: estado as CanchaPublica["estado"],
        plano,
        fotos: fotosCancha.map((foto) => ({ id: foto.id, url: url(foto.clave) })),
        precioDesde: precios.length > 0 ? Math.min(...precios) : null,
      };
    }),
  };
}

/**
 * La página pública del complejo (RF-RES-12). Se lee de la copia en KV; si no existe
 * (o un cambio del admin la borró), se arma desde la base y se guarda para las siguientes visitas.
 */
export async function obtenerVistaPublica(empresa: Empresa, deps: Deps): Promise<ComplejoPublico> {
  const guardada = esquemaComplejoPublico.safeParse(await deps.cachePublica.leer(empresa.id));
  if (guardada.success) return guardada.data;

  const vista = await armarVista(empresa, deps);
  await deps.cachePublica.guardar(empresa.id, vista);
  return vista;
}
