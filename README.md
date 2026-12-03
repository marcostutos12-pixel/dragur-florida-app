# Takeoff — Parámetros de dron · Dragur Florida

App estática (HTML + JS) lista para Vercel. Cada cliente entra con **email y contraseña** (Supabase Auth): un email = una cuenta, sin usuarios repetidos.

```
index.html        la app (ventana de cuenta y botón "Salir")
registro.js       cuentas (crear, ingresar, recuperar contraseña) y registro de uso
admin.html        panel privado (tu-sitio.vercel.app/admin)
config.js         URL y clave pública de Supabase  ← completar
supabase/schema.sql  tablas, permisos y reglas de seguridad (instalación nueva)
supabase/cuentas.sql actualización a cuentas con email (si ya estaba instalado)
supabase/consejos.sql sección de consejos de pilotos
consejos.js       consejos: publicar, leer, filtrar por tema, borrar
sw.js             funciona sin internet (subir VERSION con cada cambio)
manifest.webmanifest + icons/  instalar en la pantalla de inicio
img/logo-dragur.png  logo del encabezado
vercel.json       configuración de Vercel
img/              fotos de los tornillos sinfín
```

## 1. Supabase (una sola vez, ~10 min)

1. Entrá a <https://supabase.com>, creá una cuenta y un proyecto nuevo (región: São Paulo).
2. **Authentication → Sign In / Providers** → activá **Allow anonymous sign-ins** y guardá.
3. **SQL Editor → New query** → pegá todo `supabase/schema.sql` → **Run**.
4. Creá tu usuario administrador: **Authentication → Users → Add user → Create new user**. Poné tu email y una contraseña fuerte, marcá **Auto Confirm User**.
5. En el **SQL Editor** ejecutá (con tu email):
   ```sql
   insert into public.admins (user_id)
     select id from auth.users where email = 'TU_EMAIL@ejemplo.com';
   ```
6. **Project Settings → API Keys**: copiá la **Project URL** y la clave **publishable / anon** a `config.js`.
   ⚠️ Nunca pongas la clave `service_role` / `secret`.

## 2. Vercel

**Opción A — sin programas:** subí la carpeta a un repositorio de GitHub → en <https://vercel.com> → **Add New → Project** → elegí el repo → *Framework Preset: Other* → **Deploy**.

**Opción B — desde la compu:** `npm i -g vercel` y, dentro de la carpeta, `vercel --prod`.

Después:
- App para clientes: `https://tu-sitio.vercel.app`
- Tu panel: `https://tu-sitio.vercel.app/admin`

## Cómo funciona

- **Primer ingreso:** ventana "Crear cuenta" (nombre, email, contraseña) o "Ingresar". No se puede usar la app sin cuenta.
- **Un email = una cuenta:** si alguien intenta crear otra con el mismo email, le pide ingresar.
- **Siguientes veces:** el celular recuerda la sesión y no pide nada. Actualiza el *último uso* (también si vuelve tras 30 min). La fecha la pone el servidor.
- **Otro celular:** entra con el mismo email y contraseña; sigue siendo el mismo usuario.
- **¿Olvidaste tu contraseña?:** manda un email con un enlace para crear una nueva (Supabase → Authentication → URL Configuration → *Site URL* tiene que ser el link de Vercel).
- **Sin señal:** si ya ingresó antes, la app funciona igual; el registro se envía cuando vuelve la conexión. La primera vez necesita internet.
- **Salir:** botón arriba a la derecha. Las tareas guardadas quedan en el celular.
- **Privacidad:** cada usuario solo puede leer su propio registro y no puede escribir directo en la tabla; solo vos (cuenta en `admins`) ves todos.
- **Usuarios viejos** (de solo nombre): quedan en el panel como "sin cuenta (viejo)".

## Sin internet
- La primera vez que se abre con internet guarda todo en el celular; después abre y calcula sin señal ("📡 Sin señal").
- Aviso "Instalá Takeoff" (Android: botón Instalar; iPhone: Compartir → Agregar a inicio).
- ⚠️ Con cada cambio subí el número `VERSION` de `sw.js` (v1 → v2…).

## Consejos de pilotos
- Los usuarios con cuenta publican consejos por tema (General, Líquidos, Sólidos, Mantenimiento, Clima, Otro), máx. 1000 letras y 10 por día.
- El nombre lo pone el servidor (nadie publica con el nombre de otro). Cada uno borra los suyos; vos, ingresando a la app con tu cuenta de admin, podés borrar cualquiera y los tuyos salen con "✔ Dragur Florida".
- Sin señal se ven los últimos consejos guardados.

## Recomendado

- **Authentication → Attack Protection**: activá CAPTCHA (Cloudflare Turnstile) si ves registros falsos en masa. Supabase ya limita los ingresos anónimos por IP.
- Si borrás usuarios en **Authentication → Users**, su registro se borra solo.
- Los usuarios anónimos viejos se pueden limpiar desde el SQL Editor cuando quieras.
