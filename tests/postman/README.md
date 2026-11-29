# Pruebas de API con Postman — SIGO Autorepuestos

Colección de Postman con **54 peticiones** y verificaciones automáticas (`pm.test`).

| Carpeta | Qué hace | ¿Escribe datos? |
|---|---|---|
| `1 - Supabase local` (39) | RLS, Auth, checkout, roles de administrador. Limpia lo que crea. | **Sí, solo en el Supabase local (Docker)** |
| `2 - Produccion (solo lectura y rechazos)` (8) | Lecturas públicas y escrituras que **deben ser rechazadas** | No (si una fuera aceptada, la prueba falla) |
| `3 - Netlify (cabeceras)` (7) | Cabeceras de seguridad, CSP, rutas públicas | No |

## Usarla en la aplicación de Postman
1. **Import** → `SIGO.postman_collection.json`.
2. Crea un **Environment** con estas variables (los valores locales los muestra `supabase start`):

   | Variable | Valor |
   |---|---|
   | `baseUrl` | `http://127.0.0.1:54321` |
   | `anonKey` | clave *publishable* **local** |
   | `secretKey` | clave *secret* **local** (solo para preparar y limpiar) |
   | `prodUrl` | URL de tu proyecto Supabase de producción |
   | `prodKey` | clave *publishable* de producción (la misma que va en el navegador) |
   | `siteUrl` | `https://sigoautorepuestos.netlify.app` |

3. Selecciona el entorno y usa **Run collection** (puedes ejecutar una carpeta sola).

> **Nunca** pongas claves de producción en `baseUrl` ni `secretKey`: la carpeta 1 escribe y borra datos. La primera petición comprueba que `baseUrl` sea local.

## Generar informes con Newman (opcional)
Newman es la versión de línea de comandos. **No está en el `package.json` del repositorio a propósito:** sus dependencias tienen vulnerabilidades conocidas (21 en el momento de la prueba; `npm audit`), y es una herramienta de uso local. Instálalo fuera del repositorio principal o en esta carpeta sin versionarlo:

```powershell
cd tests/postman
npm install newman@6.2.3 newman-reporter-htmlextra@1.23.1 --no-save
node node_modules\newman\bin\newman.js run SIGO.postman_collection.json -e <tu-entorno>.json --folder "1 - Supabase local" --reporters cli,htmlextra --reporter-htmlextra-export reports\informe.html --reporter-htmlextra-skipSensitiveData --reporter-htmlextra-skipEnvironmentVars "anonKey,secretKey,prodKey" --reporter-htmlextra-skipHeaders "apikey,Authorization"
```

**Los informes de Newman incluyen por defecto las cabeceras y cuerpos de cada petición, es decir, tus claves y tokens.** Las tres opciones `skip...` de arriba generan una versión compartible; comprueba el resultado antes de entregarlo.

## Editar la colección
`SIGO.postman_collection.json` se genera con `node generar-coleccion.mjs` (sin dependencias). Edita el generador, no el JSON. La colección no contiene claves.

## Límites
- La carpeta 2 solo demuestra que la API pública **rechaza** ciertas escrituras; no sustituye una revisión de las políticas RLS.
- Los resultados de la carpeta 1 valen para el Supabase local, que no tiene CAPTCHA ni Google OAuth como producción.
- No se prueba la interfaz (para eso están las pruebas de Playwright en `tests/e2e/`).
