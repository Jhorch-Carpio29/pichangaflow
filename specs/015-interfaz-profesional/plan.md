# Implementation Plan: Interfaz profesional · Parte 1, base visual

**Branch**: `015-interfaz-profesional` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

## Summary

El estilo toma lo mejor de las referencias del usuario: el menú claro con la opción activa en degradado de Materio, las tarjetas limpias con sombra suave de TailAdmin y los indicadores con ícono en pastilla de Argon. Todo sale de los tokens de `globals.css`, así que el color de cada complejo sigue mandando.

## Technical Context

**Language/Version**: TypeScript 5 estricto, React 19, Next 16
**Primary Dependencies**: Tailwind 4, Radix UI y lucide-react (ya instalados); nada nuevo.
**Testing**: Playwright con axe (las 275 pruebas actuales) y una prueba nueva del buscador rápido.
**Constraints**: contraste AA; el color de marca de cada complejo reemplaza al verde de PichangaFlow.

## Constitution Check

- Accesibilidad AA y navegación con teclado (el buscador se usa sin mouse). ✅
- Minimalismo: se cambian los componentes comunes, no cada pantalla por separado. ✅

## Project Structure

```text
apps/web/src/app/globals.css                    tokens nuevos
apps/web/src/components/panel/                  menú lateral, barra superior, encabezado y buscador
apps/web/src/components/ui/                     botones, campos, tablas, tarjetas y demás
apps/web/src/modulos/complejo/marca-del-complejo.tsx  tonos del color de marca
```
