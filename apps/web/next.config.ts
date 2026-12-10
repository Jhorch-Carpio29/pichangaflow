import type { NextConfig } from "next";

const urlDelBack = process.env.API_URL ?? "http://127.0.0.1:8787";

const cabecerasDeSeguridad = [
  // HSTS de un año con subdominios: el navegador ya no intenta entrar por http (en local lo ignora).
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
];

/*
 * Sin `cacheComponents`: en Cloudflare Workers todavía cuelga las páginas (aviso de OpenNext 1.20).
 * Se podrá activar cuando OpenNext lo soporte por completo.
 */
const nextConfig: NextConfig = {
  allowedDevOrigins: ["*.localhost"],
  // Abajo a la derecha va el robot del chatbot.
  devIndicators: { position: "bottom-left" },
  transpilePackages: ["@pichangaflow/shared"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: cabecerasDeSeguridad }];
  },
  // En producción, las rutas de Workers envían /api al back. Esto solo aplica en local.
  async rewrites() {
    if (process.env.NODE_ENV !== "development") return [];
    return [{ source: "/api/:path*", destination: `${urlDelBack}/api/:path*` }];
  },
};

export default nextConfig;
