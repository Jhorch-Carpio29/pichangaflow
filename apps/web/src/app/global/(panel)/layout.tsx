import { Suspense, type ReactNode } from "react";
import { Esqueleto } from "@/components/ui/esqueleto";
import { PanelProtegido } from "@/modulos/acceso/panel-protegido";

export default function LayoutPanel({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-dvh place-items-center">
          <Esqueleto className="h-10 w-48" />
        </div>
      }
    >
      <PanelProtegido>{children}</PanelProtegido>
    </Suspense>
  );
}
