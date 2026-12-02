import type { ReactNode } from "react";
import { ProveedorDatos } from "@/lib/proveedor-datos";

export default function LayoutComplejo({ children }: { children: ReactNode }) {
  return <ProveedorDatos>{children}</ProveedorDatos>;
}
