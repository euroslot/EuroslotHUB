// ============================================================
// DASHBOARD PERSONALE E MACCHINE (per reparto)
// Fogli del reparto (nel foglio dati): Macchine, Stato macchina, Operatori, Log_Fermi, Log_Calendario.
// ============================================================

// colonna: 0 = A, 1 = B, ...
function leggiElenco_(ss, nomeFoglio, colonna) {
  const col = colonna || 0;
  try {
    const sh = ss.getSheetByName(nomeFoglio);
    if (!sh) return [];
    return sh.getDataRange().getValues().slice(1)
      .map(r => (r[col] === null || r[col] === undefined) ? "" : r[col].toString().trim())
      .filter(v => v !== "");
  } catch (e) {
    Logger.log("Errore lettura foglio '" + nomeFoglio + "': " + e.toString());
    return [];
  }
}

function getDashboard(reparto) {
  const cfg = repartoCfg_(reparto);
  const cache = CacheService.getScriptCache();
  const ssLocale = apriFoglioDati_(cfg);

  const stati = leggiElenco_(ssLocale, NOMI_FOGLI.stati);
  const operatori = leggiElenco_(ssLocale, NOMI_FOGLI.operatori);
  // Personale di qualità: colonna B del foglio Operatori (usato per l'email di benestare CQ non approvato)
  const operatoriQualita = leggiElenco_(ssLocale, NOMI_FOGLI.operatori, 1);

  const sheetMacchine = ssLocale.getSheetByName(NOMI_FOGLI.macchine);
  if (!sheetMacchine) throw new Error('Foglio "' + NOMI_FOGLI.macchine + '" non trovato');
  const rowsMacchine = sheetMacchine.getDataRange().getValues().slice(1);

  let dizionarioOdp = {};
  let odpOk = true;
  const chiaveCacheOdp = cfg.chiave + ":dati_odp_esterni";
  const cacheOdp = cache.get(chiaveCacheOdp);

  if (cacheOdp != null) {
    dizionarioOdp = JSON.parse(cacheOdp);
  } else {
    try {
      const ssEsterno = SpreadsheetApp.openById(cfg.idFoglioOdp);
      const sheetOdp = ssEsterno.getSheetByName(cfg.nomeFoglioOdp);
      const rowsOdp = sheetOdp.getDataRange().getValues().slice(1);

      rowsOdp.forEach(row => {
        const idMacchina = row[0] ? row[0].toString().trim() : "";
        if (idMacchina) {
          dizionarioOdp[idMacchina] = {
            odp: row[1] || "-",
            stampo: row[2] || "-",
            cliente: row[3] || "-",
            qtaRichiesta: Number(row[4]) || 0,
            qtaProcessata: Number(row[5]) || 0,
            oreProduzione: row[6] || 0,
            oreFermo: row[7] || 0,
            stimaTermine: row[8] || 0
          };
        }
      });
      try {
        cache.put(chiaveCacheOdp, JSON.stringify(dizionarioOdp), 60);
      } catch (eCache) {
        // Cache non scrivibile (es. oltre 100 KB): i dati sono comunque validi
        Logger.log("Cache OdP non scritta: " + eCache.toString());
      }
    } catch (e) {
      odpOk = false;
      Logger.log("Errore lettura file OdP esterno (" + cfg.chiave + "): " + e.toString());
    }
  }

  const macchine = rowsMacchine.map(row => {
    const idMacchina = row[0] ? row[0].toString().trim() : "";
    const infoOdp = dizionarioOdp[idMacchina] || {
      odp: "-", stampo: "-", cliente: "-", qtaRichiesta: 0, qtaProcessata: 0,
      oreProduzione: 0, oreFermo: 0, stimaTermine: 0
    };

    return {
      id: idMacchina,
      descrizione: row[1] || "",
      stato: row[3] ? row[3].toString().trim() : "",
      operatore: row[4] || "Non assegnato",
      note: row[5] || "",
      odp: infoOdp
    };
  }).filter(m => m.id !== "")
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: "base" }));

  // Stato del calendario (turno in corso o impianto chiuso). Se non è leggibile la dashboard funziona comunque.
  let calendario;
  try {
    calendario = statoCalendario_(cfg, leggiCalendario_(cfg), adessoDate_());
  } catch (e) {
    calendario = { ok: false, errore: e.toString() };
  }

  // Messaggio globale per il ticker inferiore (uno per reparto)
  const avvisoGlobale = PropertiesService.getScriptProperties().getProperty(chiaveAvviso_(cfg)) || "";

  return {
    macchine: macchine,
    stati: stati,
    operatori: operatori,
    operatoriQualita: operatoriQualita,
    avvisoGlobale: avvisoGlobale,
    odpOk: odpOk,
    calendario: calendario
  };
}

function chiaveAvviso_(cfg) {
  return "AVVISO_GLOBALE_TICKER_" + cfg.chiave.toUpperCase();
}

// ============================================================
// UTILITÀ
// ============================================================

// Restituisce il nome dell'evento da scrivere nel log per lo stato dato ("" solo se lo stato è vuoto)
function categoriaEvento_(stato) {
  const originale = (stato || "").toString().trim();
  if (!originale) return "";
  const s = originale.toLowerCase();
  for (let i = 0; i < EVENTI_TRACCIATI.length; i++) {
    if (EVENTI_TRACCIATI[i].contiene.some(frammento => s.includes(frammento))) {
      return EVENTI_TRACCIATI[i].chiave;
    }
  }
  return originale.toUpperCase();
}

// ============================================================
// SALVATAGGIO CAMBIO STATO
// ============================================================

// extra (facoltativo): { tipo: "cq", articolo, impianto, operatoreQualita, motivo } per l'email di benestare CQ non approvato
function salvaCambioMacchina(reparto, idMacchina, nuovoStato, nuovoOperatore, nuovaNota, inviaEmail, oggettoEmail, extra) {
  let cfg;
  try {
    cfg = repartoCfg_(reparto);
  } catch (e) {
    return { success: false, error: e.message };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (e) {
    return { success: false, error: "Sistema occupato da un altro salvataggio. Riprova tra qualche secondo." };
  }

  const id = (idMacchina === null || idMacchina === undefined) ? "" : String(idMacchina).trim();
  const stato = pulisciTesto_(nuovoStato);
  const operatore = pulisciTesto_(nuovoOperatore) || "Non assegnato";
  const nota = pulisciTesto_(nuovaNota);

  let esito;
  try {
    if (!id || !stato) {
      return { success: false, error: "Dati incompleti: macchina o stato mancanti." };
    }
    esito = applicaCambioMacchina_(cfg, id, stato, operatore, nota);
    SpreadsheetApp.flush();
  } catch (e) {
    return { success: false, error: e.toString() };
  } finally {
    lock.releaseLock();
  }

  if (!esito.success) return esito;

  // Email fuori dal lock: non deve bloccare gli altri terminali
  const avvisi = esito.avvisi.slice();
  let emailInviata = false;
  if (inviaEmail === true && stato.toLowerCase().includes("guasto")) {
    const oggetto = String(oggettoEmail || "").replace(/[\r\n]+/g, " ").trim() || ("⚠️ SEGNALAZIONE GUASTO: IMPIANTO " + id);
    const r = inviaEmailGuasto_(cfg, oggetto, nota, id, esito.descrizione, operatore);
    emailInviata = r.success === true;
    if (!emailInviata) avvisi.push("Stato salvato ma email NON inviata (" + (r.error || "errore sconosciuto") + ").");
  }

  // Benestare CQ non approvato: email facoltativa. Codice articolo, impianto e operatore di qualità sono obbligatori.
  if (inviaEmail === true && extra && extra.tipo === "cq" && /benestare c\.?q/i.test(stato)) {
    const d = {
      articolo: pulisciTesto_(extra.articolo).slice(0, 40),
      impianto: pulisciTesto_(extra.impianto).slice(0, 40),
      operatoreQualita: pulisciTesto_(extra.operatoreQualita).slice(0, 60),
      motivo: pulisciTesto_(extra.motivo).slice(0, 500)
    };
    const oggCq = "🔬 BENESTARE CQ NON APPROVATO: ARTICOLO " + (d.articolo || "?") + " - IMPIANTO " + (d.impianto || id);
    // L'operatore di qualità deve essere uno di quelli elencati nella colonna B del foglio Operatori
    let valido = false;
    try { valido = leggiElenco_(apriFoglioDati_(cfg), NOMI_FOGLI.operatori, 1).indexOf(d.operatoreQualita) !== -1; } catch (eQ) {}
    if (!valido) {
      avvisi.push("Stato salvato ma email NON inviata: operatore di qualità non presente nell'elenco.");
    } else {
      const rc = inviaEmailCqNonApprovato_(cfg, d, oggCq);
      emailInviata = rc.success === true;
      if (!emailInviata) avvisi.push("Stato salvato ma email NON inviata (" + (rc.error || "errore sconosciuto") + ").");
    }
  }

  // Guasto risolto: la macchina esce dallo stato di guasto -> email ai responsabili
  let emailRisoltoInviata = false;
  const chiusi = esito.guastiChiusi || [];
  if (chiusi.length) {
    const r2 = inviaEmailGuastoRisolto_(cfg, id, esito.descrizione, chiusi[chiusi.length - 1], stato, operatore, nota);
    emailRisoltoInviata = r2.success === true && r2.inviata === true;
    if (!r2.success) avvisi.push("Stato salvato ma email di guasto risolto NON inviata (" + (r2.error || "errore sconosciuto") + ").");
  }

  return { success: true, emailInviata: emailInviata, emailRisoltoInviata: emailRisoltoInviata, avviso: avvisi.join(" ") };
}

// Da chiamare con il lock già acquisito
function applicaCambioMacchina_(cfg, id, stato, operatore, nota) {
  const ss = apriFoglioDati_(cfg);
  const sheet = ss.getSheetByName(NOMI_FOGLI.macchine);
  if (!sheet) return { success: false, error: 'Foglio "' + NOMI_FOGLI.macchine + '" non trovato.' };

  const ultimaRiga = sheet.getLastRow();
  if (ultimaRiga < 2) return { success: false, error: "Nessuna macchina presente nel foglio." };

  const dati = sheet.getRange(2, 1, ultimaRiga - 1, 2).getValues();
  let riga = 0;
  let descrizione = "";
  for (let i = 0; i < dati.length; i++) {
    if (dati[i][0].toString().trim() === id) {
      riga = i + 2;
      descrizione = dati[i][1] || "";
      break;
    }
  }
  if (!riga) return { success: false, error: 'Macchina "' + id + '" non trovata nel foglio.' };

  // Stato, operatore e nota in un'unica scrittura
  sheet.getRange(riga, 4, 1, 3).setValues([[stato, operatore, nota]]);

  const avvisi = [];
  let guastiChiusi = [];
  try {
    guastiChiusi = registraEventoFermo_(cfg, ss, id, descrizione, stato, operatore, nota);
  } catch (e) {
    Logger.log("Errore scrittura " + NOMI_FOGLI.logFermi + ": " + e.toString());
    avvisi.push("Stato salvato ma registrazione nel foglio " + NOMI_FOGLI.logFermi + " non riuscita (" + e.message + ").");
  }

  return { success: true, descrizione: descrizione, avvisi: avvisi, guastiChiusi: guastiChiusi };
}

// ============================================================
// LOG DEGLI STATI (tutti: produzione, pausa, guasto, attrezzaggio, attrezzeria, CQ, ecc.)
// Una riga per ogni periodo in uno stato: "Fine" e "Durata" restano vuoti finché lo stato è in corso.
// "Operatore" è quello assegnato all'inizio del periodo. "Turno inizio" (T1/T2/T3/Chiuso) e
// "Durata in apertura" (solo i minuti caduti dentro i turni aperti del Calendario) servono per leggere
// i fermi senza contare notti, domeniche e chiusure.
// ============================================================

function ottieniFoglioLog_(ss) {
  let sh = ss.getSheetByName(NOMI_FOGLI.logFermi);
  if (sh) {
    // Foglio creato dalla versione precedente: aggiunge le intestazioni delle colonne nuove
    const colonne = sh.getLastColumn();
    if (colonne < INTESTAZIONI_LOG.length) {
      sh.getRange(1, colonne + 1, 1, INTESTAZIONI_LOG.length - colonne)
        .setValues([INTESTAZIONI_LOG.slice(colonne)]).setFontWeight("bold");
      sh.getRange("K:K").setNumberFormat("0.0");
    }
    return sh;
  }

  sh = ss.insertSheet(NOMI_FOGLI.logFermi);
  sh.getRange(1, 1, 1, INTESTAZIONI_LOG.length).setValues([INTESTAZIONI_LOG]).setFontWeight("bold");
  sh.setFrozenRows(1);
  sh.getRange("A:A").setNumberFormat(FORMATO_DATA_LOG);
  sh.getRange("G:G").setNumberFormat(FORMATO_DATA_LOG);
  sh.getRange("H:H").setNumberFormat("0.0");
  sh.getRange("K:K").setNumberFormat("0.0");
  return sh;
}

function registraEventoFermo_(cfg, ss, id, descrizione, nuovoStato, operatore, nota) {
  const nuovaCategoria = categoriaEvento_(nuovoStato);
  const sh = ottieniFoglioLog_(ss);
  const adesso = adessoDate_();
  const cal = leggiCalendario_(cfg);
  const ultimaRiga = sh.getLastRow();

  let rigaMantenuta = 0;     // evento già aperto della stessa categoria: resta aperto
  let noteMantenute = "";
  const guastiChiusi = [];   // eventi GUASTO chiusi da questo cambio di stato

  if (ultimaRiga > 1) {
    const valori = sh.getRange(2, 1, ultimaRiga - 1, 7).getValues(); // colonne A-G: bastano per trovare gli eventi aperti
    for (let r = valori.length - 1; r >= 0; r--) {
      const v = valori[r];
      const aperto = v[1].toString().trim() === id && v[6] === "";
      if (!aperto) continue;

      if (nuovaCategoria && v[3] === nuovaCategoria && !rigaMantenuta) {
        rigaMantenuta = r + 2;
        noteMantenute = v[5].toString();
        continue;
      }

      // Qualsiasi altro evento aperto per questa macchina viene chiuso adesso
      const durataMin = Math.round(((adesso - new Date(v[0])) / 60000) * 10) / 10;
      sh.getRange(r + 2, 7, 1, 3).setValues([[adesso, durataMin, nuovoStato]]);
      sh.getRange(r + 2, 11).setValue(minutiInApertura_(cfg, cal, new Date(v[0]), adesso));
      if (v[3] === "GUASTO") guastiChiusi.push({ inizio: new Date(v[0]), operatore: v[4].toString(), nota: v[5].toString() });
    }
  }

  if (!nuovaCategoria) return guastiChiusi; // stato vuoto: nessun nuovo evento

  // Benestare CQ approvato: l'evento si chiude subito, non resta aperto fino al cambio di stato
  const approvato = nuovaCategoria === "BENESTARE CQ" && /^\s*CQ APPROVATO/i.test(nota || "");

  if (!rigaMantenuta) {
    sh.appendRow([adesso, id, descrizione, nuovaCategoria, operatore, nota, "", "", "", etichettaTurno_(cfg, cal, adesso), ""]);
    if (approvato) chiudiEventoLog_(cfg, cal, sh, sh.getLastRow(), adesso, "CQ APPROVATO");
    return guastiChiusi;
  }

  // Stesso stato ancora in corso: accoda la nota se è cambiata (es. rifiuto CQ poi approvazione)
  if (nota) {
    const ultimoSegmento = noteMantenute.split(" | ").pop().replace(/^\[[^\]]*\]\s*/, "");
    if (ultimoSegmento !== nota) {
      const ora = Utilities.formatDate(adesso, ss.getSpreadsheetTimeZone(), "dd/MM HH:mm");
      const nuove = noteMantenute ? (noteMantenute + " | [" + ora + "] " + nota) : nota;
      sh.getRange(rigaMantenuta, 6).setValue(nuove);
    }
  }
  if (approvato) chiudiEventoLog_(cfg, cal, sh, rigaMantenuta, adesso, "CQ APPROVATO");
  return guastiChiusi;
}

// Chiude la riga di log indicata: Fine, Durata, Stato successivo e minuti caduti nei turni aperti
function chiudiEventoLog_(cfg, cal, sh, riga, adesso, statoSuccessivo) {
  const inizio = new Date(sh.getRange(riga, 1).getValue());
  const durataMin = Math.max(0, Math.round(((adesso - inizio) / 60000) * 10) / 10);
  sh.getRange(riga, 7, 1, 3).setValues([[adesso, durataMin, statoSuccessivo]]);
  sh.getRange(riga, 11).setValue(minutiInApertura_(cfg, cal, inizio, adesso));
}

// ============================================================
// RESET E AVVISI
// ============================================================

function resetUniversaleOperatori(reparto) {
  let cfg;
  try {
    cfg = repartoCfg_(reparto);
  } catch (e) {
    return { success: false, error: e.message };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (e) {
    return { success: false, error: "Sistema occupato. Riprova tra qualche secondo." };
  }
  try {
    const sheet = apriFoglioDati_(cfg).getSheetByName(NOMI_FOGLI.macchine);
    if (!sheet) return { success: false, error: 'Foglio "' + NOMI_FOGLI.macchine + '" non trovato.' };
    const ultimaRiga = sheet.getLastRow();
    if (ultimaRiga > 1) {
      const rangeOperatori = sheet.getRange(2, 5, ultimaRiga - 1, 1);
      const valoriSvuotati = Array(ultimaRiga - 1).fill(["Non assegnato"]);
      rangeOperatori.setValues(valoriSvuotati);
    }
    SpreadsheetApp.flush();
    return { success: true };
  } catch (e) {
    return { success: false, error: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

function salvaAvvisoGlobale(reparto, nuovoTesto) {
  try {
    const cfg = repartoCfg_(reparto);
    const props = PropertiesService.getScriptProperties();
    const testo = (nuovoTesto === null || nuovoTesto === undefined) ? "" : String(nuovoTesto).trim().slice(0, 300);
    if (testo !== "") {
      props.setProperty(chiaveAvviso_(cfg), testo);
    } else {
      props.deleteProperty(chiaveAvviso_(cfg));
    }
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message || String(e) };
  }
}
