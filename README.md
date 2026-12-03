# Parámetros Dragur Florida — con registro de uso

App estática (HTML + JS) lista para Vercel. Registra quién la usa **sin correo ni contraseña**, con usuarios anónimos de Supabase.

```
index.html        la app (con el aviso y "Cambiar usuario")
registro.js       registro anónimo: nombre, primer ingreso, último uso
admin.html        panel privado (tu-sitio.vercel.app/admin)
config.js         URL y clave pública de Supabase  ← completar
supabase/schema.sql  tablas, permisos y reglas de seguridad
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

- **Primer ingreso:** pide solo el nombre, muestra el aviso y crea un usuario anónimo con un ID único.
- **Siguientes veces:** el navegador recuerda la sesión, no pide nada y actualiza el *último uso* (también si vuelve a la app después de 30 min). La fecha la pone el servidor, no el celular.
- **Sin señal:** la app funciona igual; el registro se envía cuando vuelve la conexión.
- **Cambiar usuario:** botón arriba a la derecha. Cierra la sesión y pide otro nombre (para celulares compartidos). Las tareas guardadas quedan en el celular.
- **Privacidad:** cada visitante solo puede leer su propio registro y no puede escribir directo en la tabla; solo vos (cuenta en `admins`, con email y contraseña) ves todos. Aunque alguien cree una cuenta con email, no ve nada si no está en `admins`.

## Recomendado

- **Authentication → Attack Protection**: activá CAPTCHA (Cloudflare Turnstile) si ves registros falsos en masa. Supabase ya limita los ingresos anónimos por IP.
- Si borrás usuarios en **Authentication → Users**, su registro se borra solo.
- Los usuarios anónimos viejos se pueden limpiar desde el SQL Editor cuando quieras.
