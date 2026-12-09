// ============================================================
// EUROSLOT HUB - ROUTER E UTILITÀ COMUNI
//
// Indirizzi:
//   /exec                                    -> Home (scelta del reparto)
//   /exec?reparto=tranceria                  -> Pagina del reparto (3 sezioni)
//   /exec?reparto=tranceria&pagina=calendario|dashboard|kpi
// ============================================================

// Icone (id del set in Simboli.html). Sono qui, e non in Config.gs, per non dipendere dalla configurazione.
const ICONE_REPARTO = { tranceria: "gear", punzonatura: "punch" };
const ICONE_PAGINA = { calendario: "calendar", dashboard: "factory", kpi: "chart" };

function ico_(id) {
  return '<svg class="ico" aria-hidden="true"><use href="#i-' + id + '"/></svg>';
}

const FILE_PAGINA = { calendario: "PaginaCalendario", dashboard: "PaginaDashboard", kpi: "PaginaKpi" };

// Ogni indirizzo restituisce il "guscio" (Guscio.html): una cornice fissa che contiene la pagina richiesta.
// I cambi pagina avvengono dentro la cornice, senza ricaricare il documento: così lo schermo intero resta attivo.
function doGet(e) {
  const p = (e && e.parameter) || {};
  const baseUrl = ScriptApp.getService().getUrl();
  const pag = paginaHtml_(p, baseUrl);
  return render_("Guscio", { baseUrl: jsonPerScript_(baseUrl), prima: jsonPerScript_(pag.html) }, pag.titolo);
}

// Chiamata dalla cornice per cambiare pagina (restituisce l'HTML completo della pagina)
function getPaginaHtml(reparto, pagina) {
  const p = {};
  if (reparto) p.reparto = String(reparto);
  if (pagina) p.pagina = String(pagina);
  return paginaHtml_(p, ScriptApp.getService().getUrl()).html;
}

function paginaHtml_(p, baseUrl) {
  const d = costruisciPagina_(p, baseUrl);
  const t = HtmlService.createTemplateFromFile(d.file);
  Object.keys(d.vars).forEach(k => { t[k] = d.vars[k]; });
  return { html: t.evaluate().getContent(), titolo: d.titolo };
}

// Decide quale file mostrare e con quali variabili
function costruisciPagina_(p, baseUrl) {
  const home = { file: "Home", vars: { baseUrl: baseUrl, reparti: elencoReparti_(baseUrl) }, titolo: "EuroslotHUB" };
  if (!p.reparto) return home;

  let cfg;
  try {
    cfg = repartoEsistente_(p.reparto);
  } catch (err) {
    return home;
  }

  const pagina = String(p.pagina || "").toLowerCase();
  const configurato = repartoConfigurato_(cfg);

  // Senza pagina (o pagina sconosciuta) o con reparto non ancora configurato: menu del reparto
  if (!FILE_PAGINA[pagina] || !configurato) {
    return {
      file: "Reparto",
      titolo: cfg.nome + " - EuroslotHUB",
      vars: {
        baseUrl: baseUrl,
        cfg: cfg,
        configurato: configurato,
        nav: navHtml_(cfg, "", baseUrl),
        iconaReparto: ICONE_REPARTO[cfg.chiave] || "gear",
        pagine: PAGINE.map(pg => ({ etichetta: pg.etichetta, icona: ICONE_PAGINA[pg.chiave] || "gear", descrizione: pg.descrizione, url: urlPagina_(baseUrl, cfg.chiave, pg.chiave) }))
      }
    };
  }

  const pg = PAGINE.filter(x => x.chiave === pagina)[0];
  return {
    file: FILE_PAGINA[pagina],
    titolo: pg.etichetta + " - " + cfg.nome + " - EuroslotHUB",
    vars: { baseUrl: baseUrl, cfg: cfg, nav: navHtml_(cfg, pagina, baseUrl), repartoJson: jsonPerScript_(cfg.chiave) }
  };
}

// ------------------------------------------------------------
// Rendering
// ------------------------------------------------------------

// Icona della scheda del browser (favicon). Apps Script accetta solo un indirizzo https pubblico:
// ad esempio il file icona/icona-favicon-64.png caricato su GitHub (repository pubblico, link "Raw")
// oppure su Drive condiviso con "chiunque abbia il link". Lascia vuoto per non impostarla.
const FAVICON_URL = "";

function render_(file, variabili, titolo) {
  const t = HtmlService.createTemplateFromFile(file);
  Object.keys(variabili).forEach(k => { t[k] = variabili[k]; });
  const out = t.evaluate()
    .setTitle(titolo)
    .addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  if (FAVICON_URL) out.setFaviconUrl(FAVICON_URL);
  return out;
}

// Inclusione di file HTML "statici" (stili, script comuni) dentro i template: <?!= include('Stili') ?>
function include(nome) {
  return HtmlService.createHtmlOutputFromFile(nome).getContent();
}

// JSON sicuro dentro un tag <script>
function jsonPerScript_(valore) {
  return JSON.stringify(valore).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

function urlPagina_(baseUrl, reparto, pagina) {
  return baseUrl + "?reparto=" + encodeURIComponent(reparto) + (pagina ? "&pagina=" + encodeURIComponent(pagina) : "");
}

function elencoReparti_(baseUrl) {
  return Object.keys(REPARTI).map(k => {
    const c = REPARTI[k];
    return { nome: c.nome, icona: ICONE_REPARTO[c.chiave] || "gear", descrizione: c.descrizione, configurato: repartoConfigurato_(c), url: urlPagina_(baseUrl, c.chiave, "") };
  });
}

// Barra di navigazione comune a tutte le pagine (HTML già escapato)
function navHtml_(cfg, paginaAttiva, baseUrl) {
  const h = escHtml_;
  let out = '<nav class="hub-nav">';
  out += '<a class="hub-brand" href="' + h(baseUrl) + '" target="_top">' + ico_("home") + 'EuroslotHUB</a>';
  out += '<a class="hub-rep" href="' + h(urlPagina_(baseUrl, cfg.chiave, "")) + '" target="_top">' + ico_(ICONE_REPARTO[cfg.chiave] || "gear") + h(cfg.nome) + '</a>';
  PAGINE.forEach(pg => {
    out += '<a class="hub-link' + (pg.chiave === paginaAttiva ? ' attivo' : '') + '" href="' + h(urlPagina_(baseUrl, cfg.chiave, pg.chiave)) + '" target="_top">' + ico_(ICONE_PAGINA[pg.chiave] || "gear") + h(pg.etichetta) + '</a>';
  });
  const altri = Object.keys(REPARTI).filter(k => k !== cfg.chiave);
  if (altri.length) {
    out += '<span class="hub-spazio"></span>';
    altri.forEach(k => {
      const pa = paginaAttiva && FILE_PAGINA[paginaAttiva] ? paginaAttiva : "";
      out += '<a class="hub-link hub-altro" href="' + h(urlPagina_(baseUrl, k, pa)) + '" target="_top">' + ico_("swap") + h(REPARTI[k].nome) + '</a>';
    });
  }
  return out + '</nav>';
}

// ------------------------------------------------------------
// Reparti: validazione. Ogni funzione chiamabile dal browser riceve la chiave
// del reparto e la passa da qui: un valore non previsto viene rifiutato.
// ------------------------------------------------------------

// Reparto esistente (anche se non ancora configurato): serve al router per mostrare il menu
function repartoEsistente_(chiave) {
  const k = String(chiave === null || chiave === undefined ? "" : chiave).toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(REPARTI, k)) throw new Error("Reparto non valido: " + chiave);
  return REPARTI[k];
}

// Reparto pronto all'uso: è quello che usano tutte le funzioni chiamate dalle pagine
function repartoCfg_(chiave) {
  const cfg = repartoEsistente_(chiave);
  if (!repartoConfigurato_(cfg)) throw new Error('Il reparto "' + cfg.nome + '" non è ancora configurato (vedi Config.gs).');
  return cfg;
}

function repartoConfigurato_(cfg) {
  // L'OdP è facoltativo: la dashboard funziona anche senza
  return [cfg.idFoglioDati, cfg.idFoglioCalendario].every(id => id && String(id).indexOf("INSERISCI") !== 0);
}

function apriFoglioDati_(cfg) {
  return SpreadsheetApp.openById(cfg.idFoglioDati);
}

// ------------------------------------------------------------
// Utilità
// ------------------------------------------------------------

// Testo scritto nel foglio: se inizia come una formula (= + - @) lo neutralizza con uno spazio,
// così chi usa il link non può inserire formule nelle celle.
function pulisciTesto_(valore) {
  const s = (valore === null || valore === undefined) ? "" : String(valore).trim();
  return /^[=+\-@]/.test(s) ? " " + s : s;
}

function adessoDate_() {
  return new Date();
}

function pad2_(n) {
  return (n < 10 ? "0" : "") + n;
}

function escHtml_(valore) {
  return String(valore === null || valore === undefined ? "" : valore)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
