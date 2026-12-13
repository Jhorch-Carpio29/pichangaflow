# PichangaFlow

SaaS multi-tenant para complejos deportivos, desarrollado con Spec Kit (SDD) para el curso de Arquitectura de Software.

```text
.specify/    Spec Kit: reglas, requisitos, tecnologías, base de datos y arquitectura
.claude/     Skills de Spec Kit para Claude Code
apps/web     Front (Next.js en Cloudflare)
apps/api     Back (Cloudflare Workers, arquitectura limpia)
packages/    Código compartido
db/          Migraciones y datos de ejemplo
tests/       Las 4 pruebas: unitarias, de integración, end-to-end y de carga
infra/       Configuración de Cloudflare, Neon y Redis, y el script de respaldo
specs/       Especificación, plan y tareas de cada funcionalidad
```

## Empezar

Necesitas Node.js 24 o superior.

1. Instala las dependencias: `npm install`
2. Copia `apps/api/.dev.vars.example` como `apps/api/.dev.vars` y pega la cadena de conexión de `pf_control`.
3. Crea las tablas: `npm run migrar`
4. Crea el Admin Global: `npm run crear-admin`
5. Levanta el front y el back: `npm run dev`
6. Abre `http://localhost:3000/estado`: los tres servicios deben estar operativos.

| Dirección local | Qué es |
|---|---|
| `localhost:3000` | Portada |
| `admin.localhost:3000` | Panel del Admin Global |
| `<subdominio>.localhost:3000` | Página de cada empresa y acceso de su personal y clientes |
| `<subdominio>.localhost:3000/panel` | Panel del Admin de empresa, Cajero y Garitero |

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta el front y el back |
| `npm run verificar` | Revisa estilo, tipos y regla de capas |
| `npm run test:unit` | Pruebas unitarias con cobertura |
| `npm run test:integracion` | Pruebas de integración; necesita `TEST_DATABASE_URL` |
| `npm run test:e2e` | Pruebas end-to-end y de accesibilidad |
| `npm run build` | Compila el front |
| `npm run migrar` | Aplica las migraciones pendientes en todas las bases |
| `npm run crear-admin` | Crea un Admin Global |
| `npm run carga -- preparar carga 150` | Crea 150 clientes de prueba con sesión en el complejo `carga` |
| `npm run carga -- revisar carga` | Comprueba que ninguna reserva activa se cruce con otra |
| `npm run carga -- limpiar carga` | Borra los clientes de prueba, sus sesiones y sus reservas |
| `k6 run tests/pruebas-de-carga/reservas.js` | Prueba de carga: hasta 150 clientes reservando a la vez |

## Prueba de carga

Hasta 150 clientes separan turnos a la vez en el complejo de prueba `carga`, y se mira en vivo en el panel de k6, el mapa de turnos y los paneles de Cloudflare, Upstash y Neon. Usa los planes gratis (unas 20 000 peticiones). Pasos en [tests/pruebas-de-carga/README.md](tests/pruebas-de-carga/README.md).

## Publicación y respaldo

- Al unir un PR a `main`, GitHub Actions corre las pruebas y publica el back y el front en Cloudflare.
- Cada día a las 03:00 de Lima, el workflow **Respaldo** copia todas las bases a R2 y prueba que cada copia se restaura.
- La configuración de los paneles (Cloudflare, Neon, Upstash, Resend) está en [infra/README.md](infra/README.md).
