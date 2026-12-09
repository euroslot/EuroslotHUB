// ============================================================
// EMAIL DI SISTEMA (guasto segnalato, guasto risolto)
// Grafica EGLA 2025: font Montserrat (dove il client di posta lo permette, altrimenti Segoe UI / Arial),
// logo Euroslot in PNG allegato "in linea", striscia di colori del marchio.
// ============================================================

// Se true, la mail "guasto risolto" parte solo se per quel guasto era stata inviata la mail di segnalazione.
// Se false, parte ogni volta che un guasto viene chiuso.
const GUASTO_RISOLTO_SOLO_SE_AVVISATO = true;

const EMAIL_COLORI = {
  blu: "#28367F", bluSec: "#2F76B8", grigio: "#b6c0c6", verde: "#3CB4A5", verdeSec: "#008B92", verdeScuro: "#007878",
  rosso: "#e10019", testo: "#1f2937", testoSec: "#5A5A5A", bordo: "#DADADA", sfondo: "#eef1f5"
};
const EMAIL_FONT = "'Montserrat','Segoe UI',Helvetica,Arial,sans-serif";

function chiaveGuastoAvvisato_(cfg, id) {
  return "GUASTO_AVVISATO_" + String(cfg.chiave).toUpperCase() + "_" + id;
}

function formatDataEmail_(d) {
  return Utilities.formatDate(d, "Europe/Rome", "dd/MM/yyyy 'alle' HH:mm");
}

function formatDurataEmail_(ms) {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 60) return min + " min";
  const h = Math.floor(min / 60), m = min % 60;
  return h + " h" + (m ? " " + m + " min" : "");
}

function linkDashboard_(cfg) {
  try {
    return ScriptApp.getService().getUrl() + "?reparto=" + encodeURIComponent(cfg.chiave) + "&pagina=dashboard";
  } catch (e) {
    return "";
  }
}

function riquadroNotaEmail_(titolo, testo, colore) {
  const t = String(testo || "").trim();
  return '<tr><td style="padding:0 32px 18px 32px;">' +
    '<div style="background:#f6f8fb;border-left:4px solid ' + colore + ';padding:12px 16px;">' +
    '<div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:' + EMAIL_COLORI.blu + ';margin-bottom:6px;">' + escHtml_(titolo) + '</div>' +
    '<div style="font-size:14px;line-height:1.5;color:' + (t ? EMAIL_COLORI.testo : "#8a94a3") + ';' + (t ? "" : "font-style:italic;") + '">' +
    (t ? escHtml_(t).replace(/\n/g, "<br/>") : "Nessuna nota inserita.") + '</div></div></td></tr>';
}

// Layout comune. opz: { colore, etichetta, titolo, testoIntro, righe:[[etichetta, valore]], blocchi: html, link, linkTesto }
function costruisciEmailHtml_(cfg, opz) {
  const C = EMAIL_COLORI;
  const striscia = [C.blu, C.bluSec, C.grigio, C.verde, C.verdeSec, C.verdeScuro]
    .map(c => '<td width="16.66%" height="5" style="background:' + c + ';font-size:0;line-height:0;">&nbsp;</td>').join("");
  const righe = opz.righe.map((r, i) =>
    '<tr><td style="padding:9px 14px;font-size:11px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:' + C.testoSec + ';background:' + (i % 2 ? "#ffffff" : "#f6f8fb") + ';width:38%;">' + escHtml_(r[0]) + '</td>' +
    '<td style="padding:9px 14px;font-size:14px;font-weight:600;color:' + C.testo + ';background:' + (i % 2 ? "#ffffff" : "#f6f8fb") + ';">' + escHtml_(r[1]) + '</td></tr>').join("");
  const bottone = opz.link
    ? '<tr><td style="padding:6px 32px 28px 32px;"><a href="' + escHtml_(opz.link) + '" style="display:inline-block;background:' + C.blu + ';color:#ffffff;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;padding:13px 26px;border-bottom:3px solid ' + C.verde + ';">' + escHtml_(opz.linkTesto || "Apri la dashboard") + '</a></td></tr>'
    : "";

  return '<!DOCTYPE html><html lang="it"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;600;700;800&display=swap" rel="stylesheet">' +
    '<title>' + escHtml_(opz.titolo) + '</title></head>' +
    '<body style="margin:0;padding:0;background:' + C.sfondo + ';font-family:' + EMAIL_FONT + ';color:' + C.testo + ';">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + C.sfondo + ';"><tr><td align="center" style="padding:24px 12px;">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid ' + C.bordo + ';">' +
    '<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' + striscia + '</tr></table></td></tr>' +
    '<tr><td style="padding:22px 32px 18px 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
    '<td align="left"><img src="cid:logoEuroslot" alt="Euroslot" width="150" style="display:block;border:0;width:150px;height:auto;"></td>' +
    '<td align="right" style="font-family:' + EMAIL_FONT + ';font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:' + C.testoSec + ';">Reparto ' + escHtml_(cfg.nome) + '</td>' +
    '</tr></table></td></tr>' +
    '<tr><td style="background:' + opz.colore + ';padding:20px 32px;">' +
    '<div style="font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#ffffff;opacity:.85;">' + escHtml_(opz.etichetta) + '</div>' +
    '<div style="font-size:24px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;color:#ffffff;margin-top:4px;">' + escHtml_(opz.titolo) + '</div></td></tr>' +
    '<tr><td style="padding:24px 32px 16px 32px;font-size:15px;line-height:1.55;color:' + C.testo + ';">' + opz.testoIntro + '</td></tr>' +
    '<tr><td style="padding:0 32px 18px 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ' + C.bordo + ';">' + righe + '</table></td></tr>' +
    opz.blocchi + bottone +
    '<tr><td style="padding:16px 32px;background:#f6f8fb;border-top:1px solid ' + C.bordo + ';font-size:11px;line-height:1.5;color:#8a94a3;">Messaggio automatico generato da EuroslotHUB &middot; Euroslot EGLA Group. Non rispondere a questa email.</td></tr>' +
    '<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' + striscia + '</tr></table></td></tr>' +
    '</table></td></tr></table></body></html>';
}

function opzioniInvioEmail_() {
  return {
    name: "EuroslotHUB",
    inlineImages: { logoEuroslot: Utilities.newBlob(Utilities.base64Decode(LOGO_EMAIL_PNG_B64), "image/png", "euroslot.png") }
  };
}

// Privata (finale "_"): non richiamabile dal browser. I destinatari vengono solo dalla configurazione del reparto.
function inviaEmailGuasto_(cfg, oggetto, corpoNota, idMacchina, descrizioneMacchina, operatore) {
  try {
    const destinatari = (cfg.destinatariGuasto || []).join(", ");
    if (!destinatari) return { success: false, error: "Nessun destinatario configurato per il reparto" };

    const adesso = adessoDate_();
    const html = costruisciEmailHtml_(cfg, {
      colore: EMAIL_COLORI.rosso,
      etichetta: "Segnalazione guasto",
      titolo: "Guasto impianto " + idMacchina,
      testoIntro: "L'impianto <b>" + escHtml_(idMacchina) + "</b>" + (descrizioneMacchina ? " (" + escHtml_(descrizioneMacchina) + ")" : "") +
        " del reparto <b>" + escHtml_(cfg.nome) + "</b> è stato contrassegnato in stato di <b style=\"color:" + EMAIL_COLORI.rosso + ";\">GUASTO</b>.",
      righe: [
        ["Impianto", idMacchina + (descrizioneMacchina ? " · " + descrizioneMacchina : "")],
        ["Reparto", cfg.nome],
        ["Segnalato il", formatDataEmail_(adesso)],
        ["Operatore", operatore || "Non assegnato"],
        ["Stato", "GUASTO"]
      ],
      blocchi: riquadroNotaEmail_("Dettagli ed osservazioni inserite a terminale", corpoNota, EMAIL_COLORI.rosso),
      link: linkDashboard_(cfg)
    });
    const testo = "SEGNALAZIONE GUASTO - Impianto " + idMacchina + " (" + (descrizioneMacchina || "") + "), reparto " + cfg.nome +
      ". Segnalato il " + formatDataEmail_(adesso) + ". Note: " + (String(corpoNota || "").trim() || "nessuna") + ".";

    const o = opzioniInvioEmail_();
    o.htmlBody = html;
    GmailApp.sendEmail(destinatari, oggetto, testo, o);
    try {
      PropertiesService.getScriptProperties().setProperty(chiaveGuastoAvvisato_(cfg, idMacchina), adesso.toISOString());
    } catch (eProp) {
      Logger.log("Impossibile memorizzare l'avviso guasto: " + eProp.toString());
    }
    return { success: true };
  } catch (e) {
    return { success: false, error: e.toString() };
  }
}

// guasto: { inizio: Date, nota: string, operatore: string }. Chiamata fuori dal lock.
function inviaEmailGuastoRisolto_(cfg, idMacchina, descrizioneMacchina, guasto, nuovoStato, operatore, notaRisoluzione) {
  try {
    const props = PropertiesService.getScriptProperties();
    const chiave = chiaveGuastoAvvisato_(cfg, idMacchina);
    const avvisato = props.getProperty(chiave) !== null;
    if (GUASTO_RISOLTO_SOLO_SE_AVVISATO && !avvisato) return { success: true, inviata: false };

    const destinatari = (cfg.destinatariGuasto || []).join(", ");
    if (!destinatari) return { success: false, error: "Nessun destinatario configurato per il reparto" };

    const adesso = adessoDate_();
    const durata = formatDurataEmail_(adesso - guasto.inizio);
    const html = costruisciEmailHtml_(cfg, {
      colore: EMAIL_COLORI.verdeScuro,
      etichetta: "Guasto risolto",
      titolo: "Impianto " + idMacchina + " di nuovo operativo",
      testoIntro: "Il guasto sull'impianto <b>" + escHtml_(idMacchina) + "</b>" + (descrizioneMacchina ? " (" + escHtml_(descrizioneMacchina) + ")" : "") +
        " del reparto <b>" + escHtml_(cfg.nome) + "</b> è stato <b style=\"color:" + EMAIL_COLORI.verdeScuro + ";\">RISOLTO</b>. L'impianto è tornato in stato <b>" + escHtml_(nuovoStato) + "</b>.",
      righe: [
        ["Impianto", idMacchina + (descrizioneMacchina ? " · " + descrizioneMacchina : "")],
        ["Reparto", cfg.nome],
        ["Guasto iniziato il", formatDataEmail_(guasto.inizio)],
        ["Risolto il", formatDataEmail_(adesso)],
        ["Durata del fermo", durata],
        ["Nuovo stato", nuovoStato],
        ["Operatore", operatore || "Non assegnato"]
      ],
      blocchi: riquadroNotaEmail_("Note alla risoluzione", notaRisoluzione, EMAIL_COLORI.verde) +
        (String(guasto.nota || "").trim() ? riquadroNotaEmail_("Note alla segnalazione del guasto", guasto.nota, EMAIL_COLORI.grigio) : ""),
      link: linkDashboard_(cfg)
    });
    const testo = "GUASTO RISOLTO - Impianto " + idMacchina + " (" + (descrizioneMacchina || "") + "), reparto " + cfg.nome +
      ". Guasto iniziato il " + formatDataEmail_(guasto.inizio) + ", risolto il " + formatDataEmail_(adesso) + " (durata " + durata + "). Nuovo stato: " + nuovoStato + ".";

    const o = opzioniInvioEmail_();
    o.htmlBody = html;
    GmailApp.sendEmail(destinatari, "✅ GUASTO RISOLTO: IMPIANTO " + idMacchina, testo, o);
    props.deleteProperty(chiave);
    return { success: true, inviata: true };
  } catch (e) {
    return { success: false, error: e.toString() };
  }
}

// Benestare CQ non approvato. Tutti i dati arrivano dalla finestra compilata dal capoturno (mai dalla card: potrebbe
// mostrare lo stampo/articolo precedente). Obbligatori: codice articolo, impianto, operatore di qualità.
function inviaEmailCqNonApprovato_(cfg, d, oggetto) {
  try {
    const articolo = String(d.articolo || "").trim();
    const impianto = String(d.impianto || "").trim();
    const operatoreQ = String(d.operatoreQualita || "").trim();
    const mancanti = [];
    if (!articolo) mancanti.push("codice articolo");
    if (!impianto) mancanti.push("impianto");
    if (!operatoreQ) mancanti.push("operatore di qualità");
    if (mancanti.length) return { success: false, error: "dati mancanti: " + mancanti.join(", ") };

    const destinatari = ((cfg.destinatariCq && cfg.destinatariCq.length) ? cfg.destinatariCq : (cfg.destinatariGuasto || [])).join(", ");
    if (!destinatari) return { success: false, error: "Nessun destinatario configurato per il reparto" };

    const adesso = adessoDate_();
    const viola = "#6D3FD6";
    const html = costruisciEmailHtml_(cfg, {
      colore: viola,
      etichetta: "Controllo qualità",
      titolo: "Benestare CQ non approvato",
      testoIntro: "Il benestare del controllo qualità per l'articolo <b>" + escHtml_(articolo) + "</b> sull'impianto <b>" + escHtml_(impianto) +
        "</b> del reparto <b>" + escHtml_(cfg.nome) + "</b> <b style=\"color:" + viola + ";\">non è stato approvato</b>.",
      righe: [
        ["Codice articolo", articolo],
        ["Impianto", impianto],
        ["Reparto", cfg.nome],
        ["Registrato il", formatDataEmail_(adesso)],
        ["Operatore di qualità", operatoreQ]
      ],
      blocchi: riquadroNotaEmail_("Motivo del mancato benestare", d.motivo, viola),
      link: linkDashboard_(cfg)
    });
    const testo = "BENESTARE CQ NON APPROVATO - Articolo " + articolo + ", impianto " + impianto + ", reparto " + cfg.nome +
      ". Operatore di qualità: " + operatoreQ + ". Motivo: " + (String(d.motivo || "").trim() || "non indicato") + ". Registrato il " + formatDataEmail_(adesso) + ".";

    const o = opzioniInvioEmail_();
    o.htmlBody = html;
    GmailApp.sendEmail(destinatari, oggetto, testo, o);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.toString() };
  }
}
