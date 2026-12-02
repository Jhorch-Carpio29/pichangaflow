import { Hammer } from "lucide-react";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Tarjeta } from "@/components/ui/tarjeta";

/** Lugar reservado para una pantalla que llega en un módulo próximo. */
export function Proximamente({ descripcion = "Esta sección estará disponible en una próxima versión." }: { descripcion?: string }) {
  return (
    <Tarjeta>
      <EstadoVacio icono={Hammer} titulo="Próximamente" descripcion={descripcion} />
    </Tarjeta>
  );
}
