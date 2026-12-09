// ============================================================
// EUROSLOTHUB - CONFIGURAZIONE DEI REPARTI (ESEMPIO)
// Copia questo file in src/Config.gs e inserisci gli ID dei fogli e i destinatari reali. src/Config.gs NON va su GitHub.
// Tutto ciò che cambia da un reparto all'altro sta qui.
// Il codice delle pagine è unico e riceve sempre la chiave del reparto.
// ============================================================

// Valori che iniziano con "INSERISCI" sono segnaposto: il reparto risulta "da configurare".
const REPARTI = {

  tranceria: {
    chiave: "tranceria",
    nome: "Tranceria",
    icona: "⚙️",
    descrizione: "Presse linea 4K",

    // Testi della dashboard
    titoloDashboard: "Pannello Avanzamento Presse & Reparto",
    sottotitoloDashboard: "Toccare una pressa per variare lo stato o riassegnare il personale di presidio",

    // Foglio con i fogli: "Macchine", "Stato macchina", "Operatori", "Log_Fermi", "Log_Calendario"
    // (è il foglio a cui era collegato lo script della dashboard: apri il foglio e copia l'ID dall'indirizzo)
    idFoglioDati: "INSERISCI_ID_FOGLIO_DATI_TRANCERIA",

    // File esterno degli OdP (foglio "ODP")
    idFoglioOdp: "INSERISCI_ID_FOGLIO",
    nomeFoglioOdp: "ODP",

    // Calendario di apertura impianti (una riga per giorno: Data, Lavorativo SI/NO, Turni 0-3)
    idFoglioCalendario: "INSERISCI_ID_FOGLIO",
    nomeFoglioCalendario: "Calendario",

    // Schede del foglio dati usate dalla pagina Produzione e KPI
    nomeFoglioProduzione: "PRODUZIONE",
    nomeFoglioProgetti: "Progetti",

    // Destinatari dell'email "Benestare CQ non approvato" (se vuoto vengono usati quelli del guasto)
    destinatariCq: [],

    // Destinatari della segnalazione guasto
    destinatariGuasto: [
      "nome.cognome@esempio.it",
      "nome.cognome@esempio.it",
      "nome.cognome@esempio.it",
      "nome.cognome@esempio.it",
      "nome.cognome@esempio.it",
      "nome.cognome@esempio.it",
      "nome.cognome@esempio.it",
      "nome.cognome@esempio.it",
      "nome.cognome@esempio.it"
    ],

    // Orari dei turni. Il numero di turni del giorno (colonna "Turni") dice quanti sono aperti.
    // Il terzo turno (22-06) appartiene al giorno in cui inizia.
    turniFeriali: [
      { inizio: "06:00", durataMin: 480 },
      { inizio: "14:00", durataMin: 480 },
      { inizio: "22:00", durataMin: 480 }
    ],
    turniSabato: [
      { inizio: "06:00", durataMin: 360 },
      { inizio: "12:00", durataMin: 360 }
    ]
  },

  punzonatura: {
    chiave: "punzonatura",
    nome: "Punzonatura",
    icona: "🔩",
    descrizione: "Punzonatrici",

    titoloDashboard: "Pannello Avanzamento Macchine & Reparto",
    sottotitoloDashboard: "Toccare una macchina per variare lo stato o riassegnare il personale di presidio",

    idFoglioDati: "INSERISCI_ID_FOGLIO_DATI_PUNZONATURA",
    idFoglioOdp: "INSERISCI_ID_FOGLIO_ODP_PUNZONATURA",
    nomeFoglioOdp: "ODP",
    idFoglioCalendario: "INSERISCI_ID_FOGLIO",
    nomeFoglioCalendario: "Calendario",

    destinatariGuasto: [],
    destinatariCq: [],

    turniFeriali: [
      { inizio: "06:00", durataMin: 480 },
      { inizio: "14:00", durataMin: 480 },
      { inizio: "22:00", durataMin: 480 }
    ],
    turniSabato: [
      { inizio: "06:00", durataMin: 360 },
      { inizio: "12:00", durataMin: 360 }
    ]
  }
};

// Pagine di ciascun reparto (ordine del menu)
const PAGINE = [
  { chiave: "calendario", etichetta: "Calendario e turni",            icona: "📅", descrizione: "Giorni di apertura e numero di turni" },
  { chiave: "dashboard",  etichetta: "Personale e macchine",          icona: "🏭", descrizione: "Stato impianti, operatori e avanzamento OdP" },
  { chiave: "kpi",        etichetta: "Produzioni e KPI",              icona: "📊", descrizione: "Analisi delle produzioni e indicatori" }
];

// ------------------------------------------------------------
// Parametri comuni (uguali per tutti i reparti)
// ------------------------------------------------------------

const NOMI_FOGLI = {
  macchine: "Macchine",
  stati: "Stato macchina",
  operatori: "Operatori",
  // Il nome "Log_Fermi" resta così per non perdere le righe già scritte
  logFermi: "Log_Fermi",
  logCalendario: "Log_Calendario"
};

const INTESTAZIONI_LOG = ["Inizio", "Macchina", "Descrizione", "Evento", "Operatore", "Note", "Fine", "Durata (min)", "Stato successivo", "Turno inizio", "Durata in apertura (min)"];
const FORMATO_DATA_LOG = "dd/MM/yyyy HH:mm:ss";
const GIORNI_IT = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];

const MAX_GIORNI_MODIFICA = 62;   // giorni modificabili in una sola operazione
const MAX_GIORNI_AGGIUNTA = 90;   // giorni che si possono aggiungere in coda al foglio Calendario in una volta

// Stati con nome "canonico" nel log (colonna Evento). L'ordine conta: è lo stesso usato dalla dashboard.
// "contiene" = frammenti (minuscolo) cercati nel nome dello stato scritto nel foglio "Stato macchina".
// Ogni altro stato viene registrato comunque, con il proprio nome in maiuscolo (es. "IN PRODUZIONE", "PAUSA").
const EVENTI_TRACCIATI = [
  { chiave: "BENESTARE CQ",          contiene: ["benestare cq", "benestare c.q."] },
  { chiave: "GUASTO",                contiene: ["guasto"] },
  { chiave: "STAMPO IN ATTREZZERIA", contiene: ["attrezzeria"] },
  { chiave: "ATTREZZAGGIO",          contiene: ["attrezzaggio"] }
];
