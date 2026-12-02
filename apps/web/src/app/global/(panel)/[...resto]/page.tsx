import { Hammer } from "lucide-react";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Tarjeta } from "@/components/ui/tarjeta";

export default function PaginaProximamente() {
  return (
    <Tarjeta>
      <EstadoVacio icono={Hammer} titulo="Próximamente" descripcion="Esta sección estará disponible en una próxima versión." />
    </Tarjeta>
  );
}
