import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ProveedorDatos } from "@/lib/proveedor-datos";

export const metadata: Metadata = {
  title: { default: "Panel global", template: "%s · Panel global" },
  robots: { index: false },
};

export default function LayoutGlobal({ children }: { children: ReactNode }) {
  return <ProveedorDatos>{children}</ProveedorDatos>;
}
