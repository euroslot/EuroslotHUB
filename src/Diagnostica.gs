// ============================================================
// DIAGNOSTICA - da lanciare a mano dall'editor (non fa parte dell'app)
// Seleziona "diagnostica" nel menu delle funzioni, premi Esegui e leggi il "Log di esecuzione".
// Prova: file HTML presenti, rendering di ogni pagina, lettura dei fogli del reparto.
// ============================================================

function diagnostica() {
  const reparto = "tranceria";
  const cfg = REPARTI[reparto];
  const baseUrl = ScriptApp.getService().getUrl();
  const righe = [];
  const prova = (nome, fn) => {
    try {
      const esito = fn();
      righe.push("OK      " + nome + (esito ? "  ->  " + esito : ""));
    } catch (e) {
      righe.push("ERRORE  " + nome + "  ->  " + (e && e.message ? e.message : e));
    }
  };

  // 1. File HTML richiamati dal codice
  ["Stili", "ScriptComune"].forEach(f => prova("file " + f, () => include(f).length + " caratteri"));

  // 2. Rendering di ogni pagina
  const vars = {
    baseUrl: baseUrl, cfg: cfg, configurato: true,
    nav: navHtml_(cfg, "", baseUrl),
    repartoJson: jsonPerScript_(reparto),
    reparti: elencoReparti_(baseUrl),
    iconaReparto: "gear",
    pagine: PAGINE.map(p => ({ etichetta: p.etichetta, icona: p.icona, descrizione: p.descrizione, url: "#" }))
  };
  ["Home", "Reparto", "PaginaCalendario", "PaginaDashboard", "PaginaKpi"].forEach(f => {
    prova("pagina " + f, () => {
      const t = HtmlService.createTemplateFromFile(f);
      Object.keys(vars).forEach(k => { t[k] = vars[k]; });
      return t.evaluate().getContent().length + " caratteri";
    });
  });

  // 3. Lettura dei fogli
  prova("foglio dati (" + cfg.idFoglioDati + ")", () => apriFoglioDati_(cfg).getName());
  prova("foglio calendario", () => SpreadsheetApp.openById(cfg.idFoglioCalendario).getName());
  prova("getDashboard", () => { const d = getDashboard(reparto); return d.macchine.length + " macchine, " + d.operatori.length + " operatori, OdP " + (d.odpOk ? "ok" : "NON raggiungibile"); });
  prova("getCalendarioMese", () => { const oggi = new Date(); const r = getCalendarioMese(reparto, oggi.getFullYear(), oggi.getMonth() + 1); return r.success ? "ok" : "ERRORE: " + r.error; });

  Logger.log("\n" + righe.join("\n"));
}
