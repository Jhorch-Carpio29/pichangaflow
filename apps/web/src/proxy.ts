import { extraerSubdominio, SUBDOMINIO_ADMIN } from "@pichangaflow/shared";
import { NextResponse, type NextRequest } from "next/server";

const SECCIONES_INTERNAS = ["/global", "/complejo"];

/** Dirige cada dirección a su sección: `admin.` al panel global y el resto a la página de su empresa. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const subdominio = extraerSubdominio(request.headers.get("host") ?? "");
  const url = request.nextUrl.clone();

  if (!subdominio) {
    if (!SECCIONES_INTERNAS.some((seccion) => pathname.startsWith(seccion))) return NextResponse.next();

    url.pathname = "/no-encontrado";
    return NextResponse.rewrite(url);
  }

  const seccion = subdominio === SUBDOMINIO_ADMIN ? "/global" : `/complejo/${subdominio}`;

  url.pathname = pathname === "/" ? seccion : `${seccion}${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/((?!api|_next|favicon.ico).*)"],
};
