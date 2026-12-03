// Consejos de pilotos: los usuarios con cuenta publican y leen consejos.
// - Cada uno puede borrar los suyos; el administrador (Marcos) puede borrar cualquiera.
// - Sin señal: muestra los últimos consejos guardados en el celular; para publicar hace falta internet.

const $ = (id) => document.getElementById(id);
const K_CACHE = "dgK";
const POR_PAGINA = 20;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rel = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
const fecha = new Intl.DateTimeFormat("es-UY", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Montevideo" });

let lista = [], tema = "", hayMas = false, miId = null, soyAdmin = false, cargando = false;

function cuando(iso) {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return "recién";
  if (s < 3600) return rel.format(-Math.floor(s / 60), "minute");
  if (s < 86400) return rel.format(-Math.floor(s / 3600), "hour");
  if (s < 7 * 86400) return rel.format(-Math.floor(s / 86400), "day");
  return fecha.format(new Date(iso));
}

function aviso(t, error) {
  $("kMsg").textContent = t || "";
  $("kMsg").className = "note" + (error ? " err" : "");
}

function pintar(sinSenal) {
  const vis = lista.filter((k) => !tema || k.tema === tema);
  $("kLista").innerHTML = vis.map((k) => `
    <article class="kc">
      <div class="kh"><b>${esc(k.autor)}</b>${k.oficial ? '<span class="of">✔ Dragur Florida</span>' : ""}
        <span class="tema">${esc(k.tema)}</span><span>${cuando(k.creado)}</span>
        ${(k.user_id === miId || soyAdmin) && !sinSenal ? `<button class="kdel" type="button" data-id="${k.id}">Borrar</button>` : ""}
      </div>
      <p>${esc(k.texto)}</p>
    </article>`).join("") ||
    `<p class="note">${sinSenal ? "Sin señal y sin consejos guardados todavía." : tema ? "Todavía no hay consejos de este tema." : "Todavía no hay consejos. ¡Sé el primero en compartir uno!"}</p>`;
  $("kMas").hidden = !hayMas || sinSenal;
}

function desdeCache() {
  try { lista = JSON.parse(localStorage.getItem(K_CACHE) || "[]"); } catch { lista = []; }
  hayMas = false;
  pintar(true);
}

async function cliente() {
  const c = window.DG && (await window.DG.cliente());
  if (!c) return null;
  const { data: { session } } = await c.auth.getSession();
  if (!session || session.user.is_anonymous) return null;
  miId = session.user.id;
  return c;
}

async function cargar(mas) {
  if (cargando) return;
  if (!navigator.onLine) return desdeCache();
  cargando = true;
  try {
    const c = await cliente();
    if (!c) return;
    if (!mas) {
      const { data } = await c.rpc("es_admin");
      soyAdmin = data === true;
    }
    let q = c.from("consejos").select("id,user_id,autor,tema,texto,oficial,creado")
      .order("creado", { ascending: false }).limit(POR_PAGINA + 1);
    if (tema) q = q.eq("tema", tema);
    if (mas && lista.length) q = q.lt("creado", lista[lista.length - 1].creado);
    const { data, error } = await q;
    if (error) throw error;
    hayMas = data.length > POR_PAGINA;
    const nuevos = data.slice(0, POR_PAGINA);
    lista = mas ? lista.concat(nuevos) : nuevos;
    if (!tema && !mas) { try { localStorage.setItem(K_CACHE, JSON.stringify(nuevos)); } catch {} }
    pintar(false);
  } catch (e) {
    console.warn("[consejos]", e?.message || e);
    if (!lista.length) desdeCache();
  } finally {
    cargando = false;
  }
}

$("kTxt").addEventListener("input", () => { $("kCnt").textContent = $("kTxt").value.length + " / 1000"; });

$("kForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const texto = $("kTxt").value.trim();
  if (texto.length < 3) return aviso("Escribí tu consejo (mínimo 3 letras).", true);
  if (!navigator.onLine) return aviso("Necesitás internet para publicar. Tu texto queda escrito.", true);
  $("kBtn").disabled = true; aviso("Publicando…");
  try {
    const c = await cliente();
    if (!c) throw new Error("Ingresá con tu cuenta para publicar.");
    const { data, error } = await c.rpc("publicar_consejo", { p_tema: $("kTema").value, p_texto: texto });
    if (error) throw error;
    $("kTxt").value = ""; $("kCnt").textContent = "0 / 1000";
    aviso("¡Gracias! Tu consejo ya está publicado.");
    if (!tema || tema === data.tema) { lista.unshift(data); pintar(false); }
    try { const cache = JSON.parse(localStorage.getItem(K_CACHE) || "[]"); cache.unshift(data); localStorage.setItem(K_CACHE, JSON.stringify(cache.slice(0, POR_PAGINA))); } catch {}
  } catch (e) {
    const m = String(e?.message || "");
    aviso(/máximo|corto|largo|Ingresá/.test(m) ? m : "No se pudo publicar. Probá de nuevo en un momento.", true);
  } finally {
    $("kBtn").disabled = false;
  }
});

$("kLista").addEventListener("click", async (ev) => {
  const b = ev.target.closest(".kdel");
  if (!b) return;
  if (!confirm("¿Borrar este consejo?")) return;
  b.disabled = true;
  try {
    const c = await cliente();
    const { error } = await c.from("consejos").delete().eq("id", b.dataset.id);
    if (error) throw error;
    const id = Number(b.dataset.id);
    lista = lista.filter((k) => k.id !== id);
    try { localStorage.setItem(K_CACHE, JSON.stringify(JSON.parse(localStorage.getItem(K_CACHE) || "[]").filter((k) => k.id !== id))); } catch {}
    pintar(false);
  } catch (e) {
    b.disabled = false;
    aviso("No se pudo borrar. Probá de nuevo.", true);
  }
});

$("kFiltro").addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  tema = b.dataset.t;
  document.querySelectorAll("#kFiltro button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  if (navigator.onLine) cargar(false); else pintar(true);
});
$("kMas").addEventListener("click", () => cargar(true));

document.addEventListener("dg:sesion", () => cargar(false));
document.addEventListener("dg:salir", () => { lista = []; miId = null; soyAdmin = false; try { localStorage.removeItem(K_CACHE); } catch {} pintar(true); });
window.addEventListener("online", () => cargar(false));

desdeCache();
