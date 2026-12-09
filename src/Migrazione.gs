// ============================================================
// MIGRAZIONE A UN SOLO FOGLIO - da lanciare a mano dall'editor (non fa parte dell'app)
// Non cancella e non modifica nulla nei fogli di origine: copia soltanto.
//
// 1) elencaSchede()  -> mostra nel Log tutte le schede dei tre file, con righe, colonne e formule
// 2) migraSchede()   -> copia Calendario, Progetti e ODP dentro il foglio dati
// ============================================================

const SCHEDE_DA_MIGRARE = [
  // "origini" = file in cui cercare la scheda, nell'ordine
  { scheda: "Calendario", origini: ["idFoglioCalendario"] },
  { scheda: "Progetti",   origini: ["idFoglioCalendario", "idFoglioOdp"] },
  { scheda: "ODP",        origini: ["idFoglioOdp"] }
];

function elencaSchede() {
  const cfg = REPARTI.tranceria;
  const file = [
    { etichetta: "FOGLIO DATI (destinazione)", id: cfg.idFoglioDati },
    { etichetta: "FILE CALENDARIO", id: cfg.idFoglioCalendario },
    { etichetta: "FILE OdP ESTERNO", id: cfg.idFoglioOdp }
  ];
  const out = [];
  file.forEach(f => {
    try {
      const ss = SpreadsheetApp.openById(f.id);
      out.push("== " + f.etichetta + ": " + ss.getName());
      ss.getSheets().forEach(sh => {
        const r = sh.getLastRow(), c = sh.getLastColumn();
        let formule = 0, riferimenti = 0;
        if (r > 0 && c > 0) {
          sh.getRange(1, 1, r, c).getFormulas().forEach(riga => riga.forEach(x => {
            if (x) { formule++; if (/IMPORT|!/i.test(x)) riferimenti++; }
          }));
        }
        out.push("   - " + sh.getName() + ": " + r + " righe x " + c + " colonne, formule: " + formule +
          (riferimenti ? " (di cui " + riferimenti + " con riferimenti ad altre schede o file)" : ""));
      });
    } catch (e) {
      out.push("== " + f.etichetta + ": ERRORE " + (e && e.message ? e.message : e));
    }
  });
  Logger.log("\n" + out.join("\n"));
}

function migraSchede() {
  const cfg = REPARTI.tranceria;
  const dest = SpreadsheetApp.openById(cfg.idFoglioDati);
  const out = [];

  SCHEDE_DA_MIGRARE.forEach(m => {
    try {
      if (dest.getSheetByName(m.scheda)) {
        out.push("SALTATA   " + m.scheda + ": esiste già nel foglio dati (non sovrascrivo)");
        return;
      }
      let sorgente = null;
      let nomeFile = "";
      for (let i = 0; i < m.origini.length && !sorgente; i++) {
        const id = cfg[m.origini[i]];
        if (!id || id === cfg.idFoglioDati) continue;
        const ss = SpreadsheetApp.openById(id);
        sorgente = ss.getSheetByName(m.scheda);
        if (sorgente) nomeFile = ss.getName();
      }
      if (!sorgente) {
        out.push("NON TROVATA " + m.scheda + " nei file di origine");
        return;
      }
      const copia = sorgente.copyTo(dest);
      copia.setName(m.scheda);
      SpreadsheetApp.flush();
      out.push("COPIATA   " + m.scheda + "  (da \"" + nomeFile + "\", " + copia.getLastRow() + " righe x " + copia.getLastColumn() + " colonne)");
    } catch (e) {
      out.push("ERRORE    " + m.scheda + ": " + (e && e.message ? e.message : e));
    }
  });

  Logger.log("\n" + out.join("\n") + "\n\nOriginali non toccati. Controlla le schede copiate prima di cambiare Config.gs.");
}

// ============================================================
// 3) confrontaSchede() -> confronta le schede già presenti nel foglio unico con gli originali
//    (celle diverse, esempi e, per ODP, le intestazioni di colonna)
// ============================================================

function confrontaSchede() {
  const cfg = REPARTI.tranceria;
  const dest = SpreadsheetApp.openById(cfg.idFoglioDati);
  const coppie = [
    { scheda: "Calendario", id: cfg.idFoglioCalendario },
    { scheda: "Progetti",   id: cfg.idFoglioCalendario },
    { scheda: "ODP",        id: cfg.idFoglioOdp }
  ];
  const out = [];
  coppie.forEach(c => {
    try {
      const a = dest.getSheetByName(c.scheda);
      const b = SpreadsheetApp.openById(c.id).getSheetByName(c.scheda);
      if (!a || !b) { out.push("== " + c.scheda + ": scheda mancante (" + (!a ? "foglio unico" : "originale") + ")"); return; }
      const va = a.getDataRange().getDisplayValues();
      const vb = b.getDataRange().getDisplayValues();
      out.push("== " + c.scheda + ": foglio unico " + va.length + "x" + va[0].length + " | originale " + vb.length + "x" + vb[0].length);

      const nr = Math.max(va.length, vb.length);
      const nc = Math.max(va[0].length, vb[0].length);
      let diverse = 0;
      const esempi = [];
      for (let r = 0; r < nr; r++) {
        for (let k = 0; k < nc; k++) {
          const x = (va[r] && va[r][k]) || "";
          const y = (vb[r] && vb[r][k]) || "";
          if (x !== y) {
            diverse++;
            if (esempi.length < 3) esempi.push('riga ' + (r + 1) + ' col ' + (k + 1) + ': "' + x + '" diverso da "' + y + '"');
          }
        }
      }
      out.push("   celle diverse: " + diverse + (esempi.length ? "\n      " + esempi.join("\n      ") : ""));
      if (c.scheda === "ODP") {
        out.push("   intestazioni foglio unico: " + va[0].join(" | "));
        out.push("   intestazioni originale:    " + vb[0].join(" | "));
      }
    } catch (e) {
      out.push("== " + c.scheda + ": ERRORE " + (e && e.message ? e.message : e));
    }
  });
  Logger.log("\n" + out.join("\n"));
}
