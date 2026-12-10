import { Suspense, type ReactNode } from "react";
import { Esqueleto } from "@/components/ui/esqueleto";
import { PanelPorRol } from "@/modulos/acceso/panel-por-rol";
import { ChatbotGlobal } from "@/modulos/plataforma/chatbot-global";

export default function LayoutPanelGlobal({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Esqueleto className="m-auto mt-40 h-10 w-48" />}>
      <PanelPorRol roles={["admin_global"]}>{children}</PanelPorRol>
      <ChatbotGlobal />
    </Suspense>
  );
}
