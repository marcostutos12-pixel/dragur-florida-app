// Cuentas con email y contraseña (Supabase Auth).
// - Primer ingreso: "Crear cuenta" (nombre, email y contraseña) o "Ingresar".
// - Un email = una sola cuenta: la misma persona no se duplica aunque cambie de celular.
// - La sesión queda guardada en el celular: no vuelve a pedir la contraseña.
// - Cada vez que se abre la app (o se vuelve a ella tras 30 min) actualiza "último uso".
// - "¿Olvidaste tu contraseña?" manda un email con un enlace para crear una nueva.
// - Sin señal: si ya ingresó antes, la app funciona igual y el registro se envía al volver la conexión.

const CFG = window.DG_CONFIG || {};
const K_USER = "dgU";              // { nombre, email } copia local para mostrar sin internet
const K_AUTH = "dg-app-auth";      // sesión de Supabase
const VUELTA_MS = 30 * 60 * 1000;  // volver a la app tras 30 min cuenta como un nuevo uso
const configurado = CFG.SUPABASE_URL && !CFG.SUPABASE_URL.includes("TU-PROYECTO") &&
                    CFG.SUPABASE_ANON_KEY && !CFG.SUPABASE_ANON_KEY.includes("TU_CLAVE");

const $ = (id) => document.getElementById(id);
const leer = () => { try { return JSON.parse(localStorage.getItem(K_USER) || "null"); } catch { return null; } };
const guardar = (u) => { try { u ? localStorage.setItem(K_USER, JSON.stringify(u)) : localStorage.removeItem(K_USER); } catch {} };

// ¿Hay una cuenta con email guardada en este celular? (se mira sin internet)
function sesionGuardada() {
  try {
    const s = JSON.parse(localStorage.getItem(K_AUTH) || "null");
    return !!(s && s.user && !s.user.is_anonymous && s.user.email);
  } catch { return false; }
}

let sb = null, enviando = false, ultimoEnvio = 0, modo = "crear", recuperando = false;

async function cliente() {
  if (sb || !configurado) return sb;
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
    auth: { storageKey: K_AUTH, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit" }
  });
  sb.auth.onAuthStateChange((ev) => {
    if (ev === "PASSWORD_RECOVERY") { recuperando = true; abrir("nueva"); }
    else if (ev === "SIGNED_OUT" && leer()) { guardar(null); pintarChip(); abrir("entrar"); document.dispatchEvent(new CustomEvent("dg:salir")); }
  });
  return sb;
}

// ---------- Ventana de ingreso ----------
const MODOS = {
  crear:     { tit: "Creá tu cuenta", txt: "Se hace una sola vez. Después entrás con tu email desde cualquier celular.",
               btn: "Crear cuenta", campos: ["fNombre", "fEmail", "fPw"], pw: "Contraseña (mínimo 6 caracteres)", tabs: true },
  entrar:    { tit: "Ingresá", txt: "Con el email y la contraseña de tu cuenta.",
               btn: "Entrar", campos: ["fEmail", "fPw"], pw: "Contraseña", tabs: true },
  recuperar: { tit: "Recuperar contraseña", txt: "Te mandamos un email con un enlace para crear una contraseña nueva.",
               btn: "Enviar email", campos: ["fEmail"] },
  nueva:     { tit: "Contraseña nueva", txt: "Escribí la contraseña nueva para tu cuenta.",
               btn: "Guardar contraseña", campos: ["fPw"], pw: "Contraseña nueva (mínimo 6 caracteres)" }
};

function msg(texto, ok) {
  $("uErr").hidden = $("uOk").hidden = true;
  if (!texto) return;
  const el = ok ? $("uOk") : $("uErr");
  el.textContent = texto; el.hidden = false;
}

function abrir(m, email) {
  modo = m;
  const M = MODOS[m];
  $("uTit").textContent = M.tit;
  $("uTxt").textContent = M.txt;
  $("uBtn").textContent = M.btn;
  $("uBtn").disabled = false;
  ["fNombre", "fEmail", "fPw"].forEach((id) => { $(id).hidden = !M.campos.includes(id); });
  $("uPwL").textContent = M.pw || "Contraseña";
  $("uPw").autocomplete = m === "entrar" ? "current-password" : "new-password";
  $("uPw").value = "";
  $("uTabs").hidden = !M.tabs;
  document.querySelectorAll("#uTabs button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === m)));
  $("uAviso").hidden = m !== "crear";
  $("uOlvide").hidden = m !== "entrar";
  $("uVolver").hidden = m !== "recuperar";
  if (email) $("uEm").value = email;
  msg(navigator.onLine ? null : "Necesitás conexión a internet para ingresar la primera vez.");
  const dlg = $("uDlg");
  if (!dlg.open) dlg.showModal();
}

function ocupado(si) {
  $("uBtn").disabled = si;
  $("uBtn").textContent = si ? "Un momento…" : MODOS[modo].btn;
}

function traducir(e) {
  const c = e?.code || "", m = String(e?.message || "").toLowerCase();
  if (c === "invalid_credentials" || m.includes("invalid login")) return "Email o contraseña incorrectos.";
  if (c === "email_not_confirmed") return "Todavía no confirmaste tu email. Buscá el enlace que te mandamos (mirá también en correo no deseado).";
  if (c === "user_already_exists" || c === "email_exists" || m.includes("already registered")) return "Ese email ya tiene una cuenta. Ingresá con tu contraseña.";
  if (c === "weak_password") return "Esa contraseña es muy fácil. Probá con una más larga.";
  if (c === "same_password") return "La contraseña nueva tiene que ser distinta a la anterior.";
  if (c === "email_address_invalid") return "Ese email no es válido.";
  if (c === "signup_disabled") return "Por ahora no se pueden crear cuentas nuevas.";
  if (c.startsWith("over_") || e?.status === 429) return "Demasiados intentos. Esperá unos minutos y probá de nuevo.";
  if (m.includes("fetch") || m.includes("network")) return "No hay conexión. Probá de nuevo.";
  return "No se pudo completar. Probá de nuevo en un momento.";
}

// Sesión lista: guarda nombre/email, cierra la ventana y registra el uso.
function listo(session) {
  const u = session.user, prev = leer();
  const nombre = (u.user_metadata && u.user_metadata.nombre) || (prev && prev.nombre) || u.email.split("@")[0];
  guardar({ nombre, email: u.email });
  pintarChip();
  if ($("uDlg").open && !recuperando) $("uDlg").close();
  sincronizar();
  document.dispatchEvent(new CustomEvent("dg:sesion"));
}

$("uForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  msg(null);
  const nombre = $("uIn").value.replace(/\s+/g, " ").trim().slice(0, 60);
  const email = $("uEm").value.trim().toLowerCase();
  const pw = $("uPw").value;
  if (modo === "crear" && !nombre) return msg("Escribí tu nombre.");
  if (modo !== "nueva" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return msg("Revisá el email: parece que está mal escrito.");
  if (modo !== "recuperar" && pw.length < 6) return msg("La contraseña tiene que tener al menos 6 caracteres.");
  if (!navigator.onLine) return msg("Necesitás conexión a internet para esto.");

  ocupado(true);
  try {
    const c = await cliente();
    if (!c) throw new Error("La app no está configurada.");

    if (modo === "crear") {
      const { data, error } = await c.auth.signUp({
        email, password: pw,
        options: { data: { nombre }, emailRedirectTo: location.origin + "/" }
      });
      if (error) throw error;
      // Con "confirmar email" activado, un email repetido vuelve sin identidades.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        abrir("entrar", email);
        return msg("Ese email ya tiene una cuenta. Ingresá con tu contraseña.");
      }
      if (data.session) return listo(data.session);
      abrir("entrar", email);
      return msg("¡Listo! Te mandamos un email a " + email + ". Tocá el enlace para activar la cuenta y después ingresá.", true);
    }

    if (modo === "entrar") {
      const { data, error } = await c.auth.signInWithPassword({ email, password: pw });
      if (error) throw error;
      return listo(data.session);
    }

    if (modo === "recuperar") {
      const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/" });
      if (error) throw error;
      return msg("Si ese email tiene cuenta, te llegó un enlace. Revisá también correo no deseado.", true);
    }

    if (modo === "nueva") {
      const { error } = await c.auth.updateUser({ password: pw });
      if (error) throw error;
      recuperando = false;
      const { data: { session } } = await c.auth.getSession();
      if (session) listo(session);
    }
  } catch (e) {
    console.warn("[cuenta]", e?.code || "", e?.message || e);
    const t = traducir(e);
    if (modo === "crear" && t.startsWith("Ese email ya tiene")) abrir("entrar", email);
    msg(t);
  } finally {
    ocupado(false);
    $("uPw").value = "";
  }
});

document.querySelectorAll("#uTabs button").forEach((b) => b.addEventListener("click", () => abrir(b.dataset.m)));
$("uOlvide").addEventListener("click", () => abrir("recuperar"));
$("uVolver").addEventListener("click", () => abrir("entrar"));
$("uVer").addEventListener("click", () => {
  const ver = $("uPw").type === "password";
  $("uPw").type = ver ? "text" : "password";
  $("uVer").textContent = ver ? "Ocultar" : "Ver";
  $("uVer").setAttribute("aria-pressed", String(ver));
});
// No se puede cerrar con Escape sin haber ingresado.
$("uDlg").addEventListener("cancel", (ev) => { if (!leer() || recuperando) ev.preventDefault(); });

// ---------- Registro de uso ----------
async function sincronizar() {
  const u = leer();
  if (!u || enviando || !navigator.onLine) return;
  enviando = true;
  try {
    const c = await cliente();
    if (!c) return;
    const { data: { session } } = await c.auth.getSession();
    if (!session || session.user.is_anonymous) return;
    const { data, error } = await c.rpc("registrar_uso", { p_nombre: u.nombre });
    if (error) throw error;
    if (data && data.nombre && data.nombre !== u.nombre) { guardar({ ...u, nombre: data.nombre }); pintarChip(); }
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

// ---------- Salir ----------
$("uCambiar").addEventListener("click", () => {
  const u = leer();
  $("cNombre").textContent = u ? u.nombre : "esta cuenta";
  $("cDlg").showModal();
});
$("cNo").addEventListener("click", () => $("cDlg").close());
$("cSi").addEventListener("click", async () => {
  $("cDlg").close();
  const email = leer()?.email;
  guardar(null);
  try { const c = await cliente(); if (c) await c.auth.signOut({ scope: "local" }); } catch {}
  try { localStorage.removeItem(K_AUTH); } catch {}
  pintarChip();
  abrir("entrar", email);
  document.dispatchEvent(new CustomEvent("dg:salir"));
});

// ---------- Arranque ----------
async function iniciar() {
  // Enlaces de los emails (confirmar cuenta o recuperar contraseña) traen datos en la URL.
  const hash = new URLSearchParams(location.hash.slice(1));
  const conEnlace = hash.has("access_token") || hash.has("error_description");
  if (!sesionGuardada()) guardar(null);   // limpia el usuario anónimo viejo (solo nombre)
  pintarChip();
  if (!leer() && !conEnlace) abrir("crear");
  if (!navigator.onLine && !conEnlace) return;

  try {
    const c = await cliente();
    if (!c) return;
    const { data: { session } } = await c.auth.getSession();
    if (hash.has("error_description")) {
      history.replaceState(null, "", location.pathname + location.search);
      abrir("entrar");
      return msg("El enlace venció o ya se usó. Pedí uno nuevo con “¿Olvidaste tu contraseña?”.");
    }
    if (recuperando) return;
    if (session && !session.user.is_anonymous) return listo(session);
    if (session) await c.auth.signOut({ scope: "local" });   // sesión anónima vieja
    guardar(null);
    pintarChip();
    if (!$("uDlg").open) abrir("crear");
  } catch (e) {
    console.warn("[cuenta] sin conexión con el servidor:", e?.message || e);
  }
}

// Para consejos.js: el mismo cliente y los datos del usuario.
window.DG = { cliente, usuario: leer };

iniciar();
window.addEventListener("online", sincronizar);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && Date.now() - ultimoEnvio > VUELTA_MS) sincronizar();
});
