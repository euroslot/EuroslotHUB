// ============================================================
// EUROSLOT HUB - PAGINA PRODUZIONE E KPI
// Legge dal foglio dati del reparto le schede PRODUZIONE e Progetti,
// e il calendario dal calendario del HUB (lo stesso della pagina Calendario).
// ============================================================

const KPI_COLONNE = 43;

// Data di cella -> numero seriale Excel (giorno intero), nel fuso del foglio
function serialeGiorno_(d, tz) {
  const p = Utilities.formatDate(d, tz, "yyyy-MM-dd").split("-");
  return Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])) / 86400000 + 25569;
}

// Chiamata dal browser. Restituisce {ok, database, progetti, calendario, updated} oppure {ok:false, errore}
function getKpiDati(reparto) {
  try {
    const cfg = repartoCfg_(reparto);
    const ss = apriFoglioDati_(cfg);
    const tz = ss.getSpreadsheetTimeZone();

    const nomeProd = cfg.nomeFoglioProduzione || "PRODUZIONE";
    const shProd = ss.getSheetByName(nomeProd);
    if (!shProd) throw new Error('Scheda "' + nomeProd + '" non trovata nel foglio dati');
    const nRighe = shProd.getLastRow();
    if (nRighe < 2) throw new Error('La scheda "' + nomeProd + '" non contiene dati');
    const nCol = Math.min(KPI_COLONNE, shProd.getLastColumn());
    const valori = shProd.getRange(1, 1, nRighe, nCol).getValues();

    const intestazioni = valori[0].map(h => String(h).trim());
    const obbligatorie = ["DataOraInizio", "CodCDL", "Riga", "QtaProdotta", "OreMacchina"];
    const mancanti = obbligatorie.filter(h => intestazioni.indexOf(h) < 0);
    if (mancanti.length) throw new Error("Colonne non trovate nella scheda " + nomeProd + ": " + mancanti.join(", "));

    const idxData = intestazioni.indexOf("DataOraInizio");
    const idxProg = intestazioni.indexOf("Progressivo");
    let ultimoProgressivo = 0;
    const database = [intestazioni];
    for (let r = 1; r < valori.length; r++) {
      const riga = valori[r];
      if (!riga[idxData] && !riga[intestazioni.indexOf("CodCDL")]) continue;
      const out = riga.map(v => (v instanceof Date) ? serialeGiorno_(v, tz) : v);
      if (idxProg >= 0 && Number(out[idxProg]) > ultimoProgressivo) ultimoProgressivo = Number(out[idxProg]);
      database.push(out);
    }

    // Progetti: colonna A = stampo (CodRisorsa), colonna B = nome progetto
    let progetti = [];
    const shPrj = ss.getSheetByName(cfg.nomeFoglioProgetti || "Progetti");
    if (shPrj && shPrj.getLastRow() >= 1) {
      progetti = shPrj.getRange(1, 1, shPrj.getLastRow(), Math.min(2, shPrj.getLastColumn())).getValues()
        .map(r => [String(r[0]).trim(), String(r[1] === undefined ? "" : r[1]).trim()]);
    }

    // Calendario: quello del HUB (Data, Lavorativo SI/NO, Turni, OreTurno)
    const calendario = [];
    const cal = leggiRigheCalendario_(cfg);
    if (cal.ok) {
      Object.keys(cal.righe).sort().forEach(k => {
        const r = cal.righe[k];
        const p = k.split("-");
        const ser = Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])) / 86400000 + 25569;
        calendario.push([ser, r.lavorativo ? "SI" : "NO", r.lavorativo ? r.turni : 0, r.lavorativo ? r.ore : 0]);
      });
    }

    return {
      ok: true,
      database: database,
      progetti: progetti,
      calendario: calendario,
      calendarioOk: cal.ok,
      updated: new Date().toISOString()
    };
  } catch (e) {
    Logger.log("getKpiDati " + reparto + ": " + e.toString());
    return { ok: false, errore: e.message || String(e) };
  }
}

// Utilità manuale (menu Esegui): scrive nel log le intestazioni della scheda PRODUZIONE e le confronta con quelle attese.
function verificaProduzione() {
  const reparto = "tranceria";
  const cfg = repartoCfg_(reparto);
  const ss = apriFoglioDati_(cfg);
  const sh = ss.getSheetByName(cfg.nomeFoglioProduzione || "PRODUZIONE");
  if (!sh) { Logger.log("Scheda PRODUZIONE non trovata"); return; }
  const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim());
  Logger.log("Righe: " + (sh.getLastRow() - 1) + " - Colonne: " + h.length);
  Logger.log("Intestazioni: " + h.join(" | "));
  const attese = ["CodReparto","DataOraInizio","NroTurno","CodCDL","AnnoODP","CodODP","Cliente","CodRisorsa","Riga","CodArticolo","Progressivo",
    "QtaDaProdurre","QtaProdotta","QtaConforme","QtaNonConforme","OreMacchina","TotFermo","Ore Non Dichiarate","Target Colpi Ora",
    "Media Colpi Ora","Velocita Ideale Colpi Minuto","Media Colpi Minuto","Check Colpi"];
  for (let i = 1; i <= 10; i++) { attese.push("Fermo" + i); attese.push("OreFermo" + i); }
  const mancanti = attese.filter(a => h.indexOf(a) < 0);
  Logger.log(mancanti.length ? "COLONNE MANCANTI: " + mancanti.join(", ") : "Tutte le colonne attese sono presenti.");
}

// ============================================================
// EVENTI (Log_Fermi): tutte le causali registrate (il filtro si fa nel pannello Eventi della dashboard)
// Gli orari vengono restituiti come "ora di parete" nel fuso del foglio, espressa in millisecondi
// come se fosse UTC: così il browser li confronta direttamente con i giorni dei filtri.
// ============================================================
const EVENTI_MAX_RIGHE = 8000;

function oraParete_(d, tz) {
  const p = Utilities.formatDate(d, tz, "yyyy-MM-dd-HH-mm-ss").split("-").map(Number);
  return Date.UTC(p[0], p[1] - 1, p[2], p[3], p[4], p[5]);
}

// Chiamata dal browser. Restituisce {ok, eventi:[[inizio, macchina, descrizione, evento, operatore, note, fine|null, durataMin, statoSucc, turno, durataAperturaMin]], adesso}
function getLogEventi(reparto) {
  try {
    const cfg = repartoCfg_(reparto);
    const ss = apriFoglioDati_(cfg);
    const tz = ss.getSpreadsheetTimeZone();
    const sh = ss.getSheetByName(NOMI_FOGLI.logFermi);
    const eventi = [];
    const ultima = sh ? sh.getLastRow() : 0;
    if (ultima >= 2) {
      const da = Math.max(2, ultima - EVENTI_MAX_RIGHE + 1);
      const valori = sh.getRange(da, 1, ultima - da + 1, 11).getValues();
      valori.forEach(v => {
        const ev = String(v[3]).trim().toUpperCase();
        if (!ev || !(v[0] instanceof Date)) return;
        const num = x => (x === "" || x === null || isNaN(Number(x))) ? null : Number(x);
        eventi.push([
          oraParete_(v[0], tz), String(v[1]).trim(), String(v[2]).trim(), ev, String(v[4]).trim(), String(v[5]).trim(),
          v[6] instanceof Date ? oraParete_(v[6], tz) : null,
          num(v[7]), String(v[8]).trim(), String(v[9]).trim(), num(v[10])
        ]);
      });
    }
    return { ok: true, eventi: eventi, adesso: oraParete_(new Date(), tz) };
  } catch (e) {
    Logger.log("getLogEventi " + reparto + ": " + e.toString());
    return { ok: false, errore: e.message || String(e) };
  }
}
