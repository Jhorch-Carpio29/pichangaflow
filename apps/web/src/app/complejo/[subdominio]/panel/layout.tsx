import { Suspense, type ReactNode } from "react";
import { Esqueleto } from "@/components/ui/esqueleto";
import { PanelPorRol } from "@/modulos/acceso/panel-por-rol";

export default function LayoutPanelPersonal({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Esqueleto className="m-auto mt-40 h-10 w-48" />}>
      <PanelPorRol roles={["admin_empresa", "cajero", "garitero"]}>{children}</PanelPorRol>
    </Suspense>
  );
}
