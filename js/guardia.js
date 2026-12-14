// Guardia de carga. Script clásico (no módulo) que va antes que todo lo demás, así funciona aunque los
// módulos del juego no lleguen a ejecutarse. En la feria el juego tiene que cargar SIEMPRE:
//   · comprueba que el navegador puede (WebGL y módulos); si no, lo dice claro en vez de quedarse en negro
//   · si falla un script o hay un error antes de arrancar, recarga sola una vez (sin caché) y, si vuelve a
//     fallar, enseña «Reintentar»
//   · si la carga se queda parada (el porcentaje no avanza en 30 s), lo mismo
//   · si el móvil pierde el contexto gráfico a mitad de partida, pide un toque para seguir
//   · registra el service worker (sw.js): lo descargado se queda en el móvil y un reintento no empieza de cero
// El juego llama a window.__guardia.listo() cuando ya ha arrancado y actualiza window.__progreso al cargar.
(function () {
  var guion = document.currentScript;
  var PARADA = +(guion && guion.getAttribute("data-parada")) || 30000; // ms sin avanzar = carga atascada
  var CLAVE = "kampe-reintentos";
  var reintentos = +(sessionStorage.getItem(CLAVE) || 0);
  var arrancado = false, mostrado = false;
  var detalle = ""; // el primer error, para enseñarlo en pequeño (con una foto de la pantalla sabemos qué pasó)

  function caja(texto, conBoton) {
    if (mostrado) return;
    mostrado = true;
    var d = document.createElement("div");
    d.id = "guardia";
    d.setAttribute("role", "alert");
    d.style.cssText = "position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:28px;background:#060e28;color:#fff;font:600 17px/1.4 system-ui,sans-serif;text-align:center";
    var p = document.createElement("p"); p.textContent = texto; p.style.maxWidth = "320px"; d.appendChild(p);
    var info = document.createElement("p");
    info.textContent = (detalle ? detalle + " · " : "") + navigator.userAgent;
    info.style.cssText = "max-width:340px;font:400 11px/1.35 system-ui,sans-serif;color:#8d97b0;word-break:break-word";
    if (conBoton) {
      var b = document.createElement("button");
      b.textContent = "Reintentar";
      b.style.cssText = "border:3px solid #060e28;border-radius:999px;padding:12px 26px;font:800 17px system-ui,sans-serif;background:#edcd45;color:#060e28;box-shadow:3px 3px 0 rgba(0,0,0,.45)";
      b.onclick = function () { reintentar(true); };
      d.appendChild(b);
    }
    d.appendChild(info);
    (document.body || document.documentElement).appendChild(d);
  }

  function reintentar(aMano) {
    sessionStorage.setItem(CLAVE, String(aMano ? 0 : reintentos + 1));
    var u = new URL(location.href);
    u.searchParams.set("r", String(Date.now())); // URL nueva: el navegador no reutiliza la página rota
    location.replace(u.toString());
  }

  function fallo(motivo) {
    if (motivo && !detalle) { detalle = String(motivo).slice(0, 220); try { sessionStorage.setItem("kampe-ultimo-error", detalle); } catch (e) {} }
    if (arrancado || mostrado) return;
    if (!detalle) detalle = sessionStorage.getItem("kampe-ultimo-error") || "";
    if (reintentos < 1) { caja("Un momento, cargando de nuevo…", false); setTimeout(function () { reintentar(false); }, 1200); return; }
    caja("No se ha podido cargar el juego. Comprueba la conexión y vuelve a intentarlo.", true);
  }

  // ¿Puede este navegador?
  var lienzo = document.createElement("canvas");
  var gl = null;
  // three.js (r170) necesita WebGL 2: con solo WebGL 1 el juego no puede arrancar.
  try { gl = lienzo.getContext("webgl2"); } catch (e) { gl = null; }
  if (!gl) { detalle = "Sin WebGL 2"; caja("Este móvil o navegador no puede mostrar el juego en 3D. Prueba con Chrome o Safari actualizados.", false); return; }
  if (!("noModule" in HTMLScriptElement.prototype)) { caja("Actualiza el navegador para poder jugar.", false); return; }

  // Errores antes de arrancar: scripts u hojas de estilo que no llegan, excepciones y promesas sin capturar.
  addEventListener("error", function (e) {
    var t = e.target;
    if (t && t !== window && (t.tagName === "SCRIPT" || t.tagName === "LINK")) fallo("No carga " + (t.src || t.href || t.tagName).split("/").slice(-2).join("/"));
    else if (e.error || e.message) fallo((e.message || e.error) + (e.filename ? " (" + e.filename.split("/").pop().split("?")[0] + ":" + e.lineno + ")" : ""));
  }, true);
  addEventListener("unhandledrejection", function (e) { var r = e.reason; fallo("Promesa: " + (r && (r.message || r.type) || r)); });

  // Carga atascada: el porcentaje (window.__progreso) no cambia en PARADA ms.
  var ultimo = -1, desde = Date.now();
  var reloj = setInterval(function () {
    if (arrancado) { clearInterval(reloj); return; }
    var p = window.__progreso;
    if (p !== ultimo) { ultimo = p; desde = Date.now(); return; }
    if (Date.now() - desde > PARADA) { clearInterval(reloj); fallo("Carga parada en " + (p == null ? "el arranque (módulos)" : p + " %")); }
  }, 1000);

  window.__guardia = {
    // El juego ya se ve: a partir de aquí los errores no recargan la página.
    listo: function () { arrancado = true; sessionStorage.removeItem(CLAVE); sessionStorage.removeItem("kampe-ultimo-error"); },
    // El móvil ha perdido el contexto gráfico (memoria, segundo plano…): un toque recarga.
    perdido: function () {
      mostrado = false; arrancado = false;
      caja("El móvil ha pausado los gráficos. Toca «Reintentar» para seguir.", true);
    },
  };

  // Service worker: guarda lo descargado (en https; en local no, para no confundir las pruebas).
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
})();
