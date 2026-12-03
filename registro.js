// Registro anónimo de uso con Supabase (sin correo ni contraseña).
// - Primer ingreso: pide solo el nombre y crea un usuario anónimo con ID único.
// - La sesión queda guardada en este navegador: no vuelve a pedir el nombre.
// - Cada vez que se abre la app (o se vuelve a ella tras 30 min) actualiza "último uso".
// - "Cambiar usuario" cierra la sesión y pide un nombre nuevo (dispositivos compartidos).
// Si no hay señal, la app funciona igual y el registro se envía cuando vuelva la conexión.

const CFG = window.DG_CONFIG || {};
const K_USER = "dgU";              // { nombre, id, pendiente }
const VUELTA_MS = 30 * 60 * 1000;  // volver a la app tras 30 min cuenta como un nuevo uso
const configurado = CFG.SUPABASE_URL && !CFG.SUPABASE_URL.includes("TU-PROYECTO") &&
                    CFG.SUPABASE_ANON_KEY && !CFG.SUPABASE_ANON_KEY.includes("TU_CLAVE");

const $ = (id) => document.getElementById(id);
const leer = () => { try { return JSON.parse(localStorage.getItem(K_USER) || "null"); } catch { return null; } };
const guardar = (u) => { try { u ? localStorage.setItem(K_USER, JSON.stringify(u)) : localStorage.removeItem(K_USER); } catch {} };

let sb = null, enviando = false, ultimoEnvio = 0;

async function cliente() {
  if (sb || !configurado) return sb;
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
    auth: { storageKey: "dg-app-auth", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });
  return sb;
}

// Crea la sesión anónima si falta y registra el uso.
async function sincronizar() {
  const u = leer();
  if (!u || enviando || !navigator.onLine) return;
  enviando = true;
  try {
    const c = await cliente();
    if (!c) return;
    let { data: { session } } = await c.auth.getSession();
    if (!session) {
      const { data, error } = await c.auth.signInAnonymously();
      if (error) throw error;
      session = data.session;
    }
    const { data, error } = await c.rpc("registrar_uso", { p_nombre: u.nombre });
    if (error) throw error;
    guardar({ nombre: data?.nombre || u.nombre, id: session.user.id, pendiente: false });
    ultimoEnvio = Date.now();
  } catch (e) {
    console.warn("[registro] queda pendiente:", e?.message || e);
  } finally {
    enviando = false;
  }
}

function pintarChip() {
  const u = leer();
  $("uNombre").textContent = u ? u.nombre : "";
  $("uChip").hidden = !u;
}

function pedirNombre() {
  const dlg = $("uDlg"), inp = $("uIn");
  inp.value = "";
  $("uErr").hidden = true;
  dlg.showModal();
  setTimeout(() => inp.focus(), 50);
}

$("uForm").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const nombre = $("uIn").value.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!nombre) { $("uErr").hidden = false; return; }
  guardar({ nombre, id: null, pendiente: true });
  $("uDlg").close();
  pintarChip();
  sincronizar();
});
// No se puede cerrar con Escape sin poner nombre.
$("uDlg").addEventListener("cancel", (ev) => { if (!leer()) ev.preventDefault(); });

$("uCambiar").addEventListener("click", () => {
  const u = leer();
  $("cNombre").textContent = u ? u.nombre : "este usuario";
  $("cDlg").showModal();
});
$("cNo").addEventListener("click", () => $("cDlg").close());
$("cSi").addEventListener("click", async () => {
  $("cDlg").close();
  try { const c = await cliente(); if (c) await c.auth.signOut({ scope: "local" }); } catch {}
  try { localStorage.removeItem("dg-app-auth"); } catch {}
  guardar(null);
  pintarChip();
  pedirNombre();
});

// Arranque
pintarChip();
if (!leer()) pedirNombre(); else sincronizar();

window.addEventListener("online", sincronizar);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && Date.now() - ultimoEnvio > VUELTA_MS) sincronizar();
});
