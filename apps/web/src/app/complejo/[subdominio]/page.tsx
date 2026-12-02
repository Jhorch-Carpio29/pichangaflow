import { ProveedorDatos } from "@/lib/proveedor-datos";
import { PaginaComplejo } from "@/modulos/complejo/pagina-complejo";

/** La empresa se resuelve en el back por el subdominio, no por esta ruta interna. */
export default function PaginaEmpresa() {
  return (
    <ProveedorDatos>
      <PaginaComplejo />
    </ProveedorDatos>
  );
}
