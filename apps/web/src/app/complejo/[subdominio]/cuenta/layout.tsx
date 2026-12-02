import { Suspense, type ReactNode } from "react";
import { Esqueleto } from "@/components/ui/esqueleto";
import { PanelPorRol } from "@/modulos/acceso/panel-por-rol";

export default function LayoutCuenta({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Esqueleto className="m-auto mt-40 h-10 w-48" />}>
      <PanelPorRol roles={["cliente"]}>{children}</PanelPorRol>
    </Suspense>
  );
}
