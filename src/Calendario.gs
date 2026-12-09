// ============================================================
// CALENDARIO APERTURA IMPIANTI (per reparto)
// Una riga per giorno nel foglio Calendario del reparto. Colonne lette per nome di intestazione:
// Data, Lavorativo (SI/NO), Turni (0-3), OreTurno (facoltativa).
// Usato sia dalla pagina "Calendario" sia dalla dashboard (turno in corso, log dei fermi).
// ============================================================

function aggiungiGiorni_(chiave, n) {
  const p = chiave.split("-").map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return d.getUTCFullYear() + "-" + pad2_(d.getUTCMonth() + 1) + "-" + pad2_(d.getUTCDate());
}

function giornoSettimana_(chiave) {
  const p = chiave.split("-").map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay(); // 0 = domenica, 6 = sabato
}

// Cella "Data" -> "yyyy-MM-dd" (accetta date vere o testo gg/mm/aaaa)
function chiaveData_(cella, tz) {
  if (cella instanceof Date) return Utilities.formatDate(cella, tz, "yyyy-MM-dd");
  const m = String(cella || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? m[3] + "-" + pad2_(Number(m[2])) + "-" + pad2_(Number(m[1])) : "";
}

// Righe del foglio Calendario (senza cache): servono sia alla lettura sia alle modifiche.
function leggiRigheCalendario_(cfg) {
  try {
    const ss = SpreadsheetApp.openById(cfg.idFoglioCalendario);
    const sh = ss.getSheetByName(cfg.nomeFoglioCalendario);
    if (!sh) throw new Error('Scheda "' + cfg.nomeFoglioCalendario + '" non trovata');
    const tz = ss.getSpreadsheetTimeZone();
    const ultimaRiga = sh.getLastRow();
    const nCol = sh.getLastColumn();
    if (ultimaRiga < 1 || nCol < 1) throw new Error('La scheda "' + cfg.nomeFoglioCalendario + '" è vuota');

    const valori = sh.getRange(1, 1, ultimaRiga, nCol).getValues();
    const intestazioni = valori[0].map(h => h.toString().trim().toLowerCase());
    const idx = {
      data: intestazioni.indexOf("data"),
      lav: intestazioni.indexOf("lavorativo"),
      turni: intestazioni.indexOf("turni"),
      ore: intestazioni.indexOf("oreturno")
    };
    if (idx.data < 0 || idx.lav < 0 || idx.turni < 0) throw new Error("Colonne Data, Lavorativo o Turni non trovate");

    // Le colonne Turni/OreTurno possono essere formule del foglio: in quel caso non vanno sovrascritte
    const nDati = ultimaRiga - 1;
    const formuleTurni = nDati > 0 ? sh.getRange(2, idx.turni + 1, nDati, 1).getFormulas() : [];
    const formuleOre = (nDati > 0 && idx.ore >= 0) ? sh.getRange(2, idx.ore + 1, nDati, 1).getFormulas() : [];

    const righe = {};
    let primoGiorno = "";
    let ultimoGiorno = "";
    let rigaUltima = 0;
    for (let r = 1; r < valori.length; r++) {
      const chiave = chiaveData_(valori[r][idx.data], tz);
      if (!chiave) continue;
      righe[chiave] = {
        riga: r + 1,
        lavorativo: valori[r][idx.lav].toString().trim().toUpperCase() === "SI",
        turni: Math.max(0, Math.floor(Number(valori[r][idx.turni]) || 0)),
        ore: idx.ore >= 0 ? (Number(valori[r][idx.ore]) || 0) : 0,
        turniFormula: !!(formuleTurni[r - 1] && formuleTurni[r - 1][0]),
        oreFormula: !!(formuleOre[r - 1] && formuleOre[r - 1][0])
      };
      if (!primoGiorno || chiave < primoGiorno) primoGiorno = chiave;
      if (chiave > ultimoGiorno) { ultimoGiorno = chiave; rigaUltima = r + 1; }
    }
    return { ok: true, sh: sh, tz: tz, nCol: nCol, idx: idx, righe: righe, primoGiorno: primoGiorno, ultimoGiorno: ultimoGiorno, rigaUltima: rigaUltima };
  } catch (e) {
    Logger.log("Errore lettura calendario " + cfg.chiave + ": " + e.toString());
    return { ok: false, errore: e.message || String(e) };
  }
}

// Calendario per la dashboard: giorno -> numero di turni aperti (in cache 5 minuti). {ok:false} se non leggibile.
function leggiCalendario_(cfg) {
  const cache = CacheService.getScriptCache();
  const chiaveCache = cfg.chiave + ":calendario_turni";
  const inCache = cache.get(chiaveCache);
  if (inCache) return JSON.parse(inCache);

  const dati = leggiRigheCalendario_(cfg);
  if (!dati.ok) return { ok: false, errore: dati.errore };

  const giorni = {};
  Object.keys(dati.righe).forEach(k => {
    const r = dati.righe[k];
    giorni[k] = r.lavorativo ? r.turni : 0;
  });
  const risultato = { ok: true, tz: dati.tz, giorni: giorni };
  try {
    cache.put(chiaveCache, JSON.stringify(risultato), 300);
  } catch (eCache) {
    Logger.log("Cache calendario non scritta: " + eCache.toString());
  }
  return risultato;
}

// Orari (solo testo) dei turni aperti in un giorno
function orariTurni_(cfg, chiave, turni) {
  const tabella = giornoSettimana_(chiave) === 6 ? cfg.turniSabato : cfg.turniFeriali;
  const n = Math.min(turni, tabella.length);
  const orari = [];
  for (let k = 0; k < n; k++) {
    const t = tabella[k];
    const hm = t.inizio.split(":").map(Number);
    const fineMin = hm[0] * 60 + hm[1] + t.durataMin;
    const resto = fineMin % 1440;
    orari.push({
      turno: k + 1,
      oraInizio: t.inizio,
      oraFine: pad2_(Math.floor(resto / 60)) + ":" + pad2_(resto % 60),
      giornoFine: aggiungiGiorni_(chiave, Math.floor(fineMin / 1440))
    });
  }
  return orari;
}

// Finestre orarie (in millisecondi assoluti) dei turni aperti in un giorno
function finestreGiorno_(cfg, chiave, turni, tz) {
  return orariTurni_(cfg, chiave, turni).map(o => ({
    turno: o.turno,
    oraInizio: o.oraInizio,
    oraFine: o.oraFine,
    inizio: Utilities.parseDate(chiave + " " + o.oraInizio, tz, "yyyy-MM-dd HH:mm").getTime(),
    fine: Utilities.parseDate(o.giornoFine + " " + o.oraFine, tz, "yyyy-MM-dd HH:mm").getTime()
  }));
}

// Turno in corso oppure impianto chiuso (con prossima apertura)
function statoCalendario_(cfg, cal, adesso) {
  if (!cal || !cal.ok) return { ok: false, errore: cal ? cal.errore : "Calendario non disponibile" };

  const t = adesso.getTime();
  const oggi = Utilities.formatDate(adesso, cal.tz, "yyyy-MM-dd");
  const ieri = aggiungiGiorni_(oggi, -1); // il turno di notte di ieri può essere ancora in corso

  const giorniDaControllare = [ieri, oggi];
  for (let i = 0; i < giorniDaControllare.length; i++) {
    const chiave = giorniDaControllare[i];
    if (!(chiave in cal.giorni)) continue;
    const finestre = finestreGiorno_(cfg, chiave, cal.giorni[chiave], cal.tz);
    for (let j = 0; j < finestre.length; j++) {
      if (t >= finestre[j].inizio && t < finestre[j].fine) {
        return { ok: true, aperto: true, turno: finestre[j].turno, oraInizio: finestre[j].oraInizio, oraFine: finestre[j].oraFine, prossimaApertura: "" };
      }
    }
  }

  if (!(oggi in cal.giorni)) return { ok: false, errore: "La data odierna non è presente nella scheda Calendario" };

  let prossima = "";
  let chiave = oggi;
  for (let i = 0; i < 21 && !prossima; i++) {
    if (chiave in cal.giorni) {
      const f = finestreGiorno_(cfg, chiave, cal.giorni[chiave], cal.tz).find(x => x.inizio > t);
      if (f) prossima = GIORNI_IT[giornoSettimana_(chiave)] + " " + chiave.slice(8, 10) + "/" + chiave.slice(5, 7) + " " + f.oraInizio;
    }
    chiave = aggiungiGiorni_(chiave, 1);
  }
  return { ok: true, aperto: false, turno: 0, oraInizio: "", oraFine: "", prossimaApertura: prossima };
}

function etichettaTurno_(cfg, cal, adesso) {
  const st = statoCalendario_(cfg, cal, adesso);
  if (!st.ok) return "";
  return st.aperto ? "T" + st.turno : "Chiuso";
}

// Minuti di sovrapposizione tra [inizio, fine] e i turni aperti del calendario (stringa vuota se calendario non leggibile)
function minutiInApertura_(cfg, cal, inizio, fine) {
  if (!cal || !cal.ok) return "";
  const a = inizio.getTime();
  const b = fine.getTime();
  if (!(b > a)) return 0;

  const ultimo = Utilities.formatDate(fine, cal.tz, "yyyy-MM-dd");
  let chiave = aggiungiGiorni_(Utilities.formatDate(inizio, cal.tz, "yyyy-MM-dd"), -1);
  let totale = 0;
  for (let i = 0; i < 400; i++) {
    if (chiave in cal.giorni) {
      finestreGiorno_(cfg, chiave, cal.giorni[chiave], cal.tz).forEach(f => {
        const sovrapposto = Math.min(b, f.fine) - Math.max(a, f.inizio);
        if (sovrapposto > 0) totale += sovrapposto;
      });
    }
    if (chiave >= ultimo) break;
    chiave = aggiungiGiorni_(chiave, 1);
  }
  return Math.round((totale / 60000) * 10) / 10;
}

// ============================================================
// GESTIONE CALENDARIO DALLA PAGINA
// ============================================================

// Ore turno attese per le righe scritte come valori (non formule): 6 il sabato, 7,5 gli altri giorni, 0 se chiuso
function oreTurnoAttese_(dow, turni) {
  return turni === 0 ? 0 : (dow === 6 ? 6 : 7.5);
}

function turniDefault_(dow) {
  return dow === 6 ? 1 : 2;
}

function fineTurnoTesto_(t) {
  const hm = t.inizio.split(":").map(Number);
  const f = (hm[0] * 60 + hm[1] + t.durataMin) % 1440;
  return pad2_(Math.floor(f / 60)) + ":" + pad2_(f % 60);
}

// Dati di un mese (anno, mese 1-12) per la vista a griglia
function getCalendarioMese(reparto, anno, mese) {
  try {
    const cfg = repartoCfg_(reparto);
    anno = Number(anno);
    mese = Number(mese);
    if (!(anno >= 2000 && anno <= 2100 && mese >= 1 && mese <= 12)) return { success: false, error: "Mese non valido." };

    const dati = leggiRigheCalendario_(cfg);
    if (!dati.ok) return { success: false, error: dati.errore };

    const nGiorni = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
    const giorni = [];
    for (let g = 1; g <= nGiorni; g++) {
      const chiave = anno + "-" + pad2_(mese) + "-" + pad2_(g);
      const r = dati.righe[chiave];
      const voce = { chiave: chiave, giorno: g, dow: giornoSettimana_(chiave), presente: !!r };
      if (r) {
        voce.lavorativo = r.lavorativo;
        voce.turni = r.lavorativo ? r.turni : 0;
        voce.turniFormula = r.turniFormula;
        voce.finestre = orariTurni_(cfg, chiave, voce.turni).map(o => ({ turno: o.turno, oraInizio: o.oraInizio, oraFine: o.oraFine }));
      }
      giorni.push(voce);
    }

    const fmt = t => t.inizio + "-" + fineTurnoTesto_(t);
    return {
      success: true,
      anno: anno,
      mese: mese,
      giorni: giorni,
      oggi: Utilities.formatDate(adessoDate_(), dati.tz, "yyyy-MM-dd"),
      primoGiorno: dati.primoGiorno,
      ultimoGiorno: dati.ultimoGiorno,
      tabellaTurni: { feriali: cfg.turniFeriali.map(fmt), sabato: cfg.turniSabato.map(fmt) }
    };
  } catch (e) {
    return { success: false, error: e.message || String(e) };
  }
}

// Aggiunge in coda al foglio Calendario i giorni mancanti fino a chiaveFinale, copiando l'ultima riga
// (così restano formule, formati e menu a tendina). Giorni feriali aperti con 2 turni, sabato e domenica chiusi.
function estendiCalendario_(dati, chiaveFinale) {
  const da = aggiungiGiorni_(dati.ultimoGiorno, 1);
  let nuove = 0;
  for (let c = da; c <= chiaveFinale; c = aggiungiGiorni_(c, 1)) nuove++;
  if (nuove > MAX_GIORNI_AGGIUNTA) {
    throw new Error("Posso aggiungere al massimo " + MAX_GIORNI_AGGIUNTA + " giorni oltre l'ultimo del foglio (" + dati.ultimoGiorno + ").");
  }

  const sh = dati.sh;
  const necessarie = dati.rigaUltima + nuove;
  if (necessarie > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), necessarie - sh.getMaxRows());

  const modello = sh.getRange(dati.rigaUltima, 1, 1, dati.nCol);
  const modelloRiga = dati.righe[dati.ultimoGiorno];
  const dataFormula = !!sh.getRange(dati.rigaUltima, dati.idx.data + 1).getFormula();

  let riga = dati.rigaUltima;
  for (let chiave = da; chiave <= chiaveFinale; chiave = aggiungiGiorni_(chiave, 1)) {
    riga++;
    modello.copyTo(sh.getRange(riga, 1, 1, dati.nCol));
    if (!dataFormula) sh.getRange(riga, dati.idx.data + 1).setValue(Utilities.parseDate(chiave + " 00:00", dati.tz, "yyyy-MM-dd HH:mm"));

    const dow = giornoSettimana_(chiave);
    const lavorativo = dow >= 1 && dow <= 5;
    const turni = lavorativo ? 2 : 0;
    sh.getRange(riga, dati.idx.lav + 1).setValue(lavorativo ? "SI" : "NO");
    if (!modelloRiga.turniFormula) sh.getRange(riga, dati.idx.turni + 1).setValue(turni);
    if (dati.idx.ore >= 0 && !modelloRiga.oreFormula && !modelloRiga.turniFormula) {
      sh.getRange(riga, dati.idx.ore + 1).setValue(oreTurnoAttese_(dow, turni));
    }
    dati.righe[chiave] = { riga: riga, lavorativo: lavorativo, turni: modelloRiga.turniFormula ? 0 : turni, turniFormula: modelloRiga.turniFormula, oreFormula: modelloRiga.oreFormula };
    dati.ultimoGiorno = chiave;
    dati.rigaUltima = riga;
  }
  return nuove;
}

function scriviLogCalendario_(cfg, inizio, fine, aperto, turni, modificati, aggiunti) {
  const ss = apriFoglioDati_(cfg);
  let sh = ss.getSheetByName(NOMI_FOGLI.logCalendario);
  if (!sh) {
    sh = ss.insertSheet(NOMI_FOGLI.logCalendario);
    sh.getRange(1, 1, 1, 7).setValues([["Quando", "Dal giorno", "Al giorno", "Impianto", "Turni", "Giorni modificati", "Giorni aggiunti"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
    sh.getRange("A:A").setNumberFormat(FORMATO_DATA_LOG);
  }
  sh.appendRow([adessoDate_(), inizio, fine, aperto ? "APERTO" : "CHIUSO", turni === null ? "" : turni, modificati, aggiunti]);
}

// Imposta aperto/chiuso (e numero di turni) per un giorno o un intervallo di giorni.
// turni = null: lascia i turni come sono (o usa il valore predefinito per i giorni che passano da chiuso ad aperto).
function salvaCalendario(reparto, chiaveInizio, chiaveFine, aperto, turni) {
  let cfg;
  try {
    cfg = repartoCfg_(reparto);
  } catch (e) {
    return { success: false, error: e.message };
  }

  const formatoData = /^\d{4}-\d{2}-\d{2}$/;
  if (!formatoData.test(String(chiaveInizio)) || !formatoData.test(String(chiaveFine))) return { success: false, error: "Date non valide." };
  if (chiaveFine < chiaveInizio) return { success: false, error: "La data finale è precedente a quella iniziale." };

  let nGiorni = 0;
  for (let c = chiaveInizio; c <= chiaveFine && nGiorni <= MAX_GIORNI_MODIFICA; c = aggiungiGiorni_(c, 1)) nGiorni++;
  if (nGiorni > MAX_GIORNI_MODIFICA) return { success: false, error: "Si possono modificare al massimo " + MAX_GIORNI_MODIFICA + " giorni per volta." };

  aperto = aperto === true;
  const turniScelti = (turni === null || turni === undefined || turni === "") ? null : Math.max(0, Math.min(3, Math.floor(Number(turni) || 0)));
  if (aperto && turniScelti === 0) return { success: false, error: "Per un giorno aperto indica da 1 a 3 turni." };

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (e) {
    return { success: false, error: "Sistema occupato da un altro salvataggio. Riprova tra qualche secondo." };
  }

  try {
    const dati = leggiRigheCalendario_(cfg);
    if (!dati.ok) return { success: false, error: dati.errore };
    if (!dati.primoGiorno) return { success: false, error: "Il foglio Calendario non contiene date." };
    if (chiaveInizio < dati.primoGiorno) return { success: false, error: "Il giorno " + chiaveInizio + " è precedente al primo giorno del foglio (" + dati.primoGiorno + ")." };

    let aggiunti = 0;
    if (chiaveFine > dati.ultimoGiorno) aggiunti = estendiCalendario_(dati, chiaveFine);

    const sh = dati.sh;
    let modificati = 0;
    let saltati = 0;
    let turniDaFormula = 0;
    for (let chiave = chiaveInizio; chiave <= chiaveFine; chiave = aggiungiGiorni_(chiave, 1)) {
      const r = dati.righe[chiave];
      if (!r) { saltati++; continue; }  // buco nel foglio, non si inventa una riga in mezzo

      const dow = giornoSettimana_(chiave);
      let turniFinali;
      if (!aperto) turniFinali = 0;
      else if (turniScelti !== null) turniFinali = turniScelti;
      else turniFinali = r.turni > 0 ? r.turni : turniDefault_(dow);

      sh.getRange(r.riga, dati.idx.lav + 1).setValue(aperto ? "SI" : "NO");
      if (r.turniFormula) {
        turniDaFormula++;
      } else {
        sh.getRange(r.riga, dati.idx.turni + 1).setValue(turniFinali);
        if (dati.idx.ore >= 0 && !r.oreFormula) sh.getRange(r.riga, dati.idx.ore + 1).setValue(oreTurnoAttese_(dow, turniFinali));
      }
      modificati++;
    }
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove(cfg.chiave + ":calendario_turni"); // la dashboard deve vedere subito il cambio

    const avvisi = [];
    if (turniDaFormula > 0 && aperto && turniScelti !== null) {
      avvisi.push("Turni non modificati su " + turniDaFormula + " giorni: nel foglio sono calcolati da una formula.");
    }
    if (saltati > 0) avvisi.push(saltati + " giorni non presenti nel foglio sono stati saltati.");
    try {
      scriviLogCalendario_(cfg, chiaveInizio, chiaveFine, aperto, aperto ? turniScelti : 0, modificati, aggiunti);
    } catch (eLog) {
      Logger.log("Errore scrittura Log_Calendario: " + eLog.toString());
      avvisi.push("Calendario aggiornato ma registrazione in " + NOMI_FOGLI.logCalendario + " non riuscita.");
    }
    return { success: true, modificati: modificati, aggiunti: aggiunti, saltati: saltati, avviso: avvisi.join(" ") };
  } catch (e) {
    return { success: false, error: e.message || String(e) };
  } finally {
    lock.releaseLock();
  }
}
