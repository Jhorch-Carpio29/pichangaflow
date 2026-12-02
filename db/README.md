# db

Base de datos en Neon, una por empresa más una de control.

| Carpeta | Contenido |
|---|---|
| `migrations/control/` | BD de control: empresas, planes y suscripciones |
| `migrations/tenant/` | BD de cada empresa: usuarios, canchas, reservas, ventas, cocheras |
| `seeds/` | Datos de ejemplo para desarrollo y pruebas |

Las migraciones son SQL versionado dentro de módulos TypeScript, porque el alta de una empresa corre en un Worker, que no puede leer archivos. Para agregar una, suma un elemento con la versión siguiente al arreglo de su `index.ts`. Nunca cambies una migración ya aplicada.

`npm run migrar` aplica lo pendiente en la base de control y en todas las empresas. Se puede repetir sin riesgo.
