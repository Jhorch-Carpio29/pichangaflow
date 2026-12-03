import { Suspense, type ReactNode } from "react";
import { Esqueleto } from "@/components/ui/esqueleto";
import { PanelDelComplejo } from "@/modulos/complejo/panel-del-complejo";

export default function LayoutPanelPersonal({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Esqueleto className="m-auto mt-40 h-10 w-48" />}>
      <PanelDelComplejo roles={["admin_empresa", "cajero", "garitero"]}>{children}</PanelDelComplejo>
    </Suspense>
  );
}
