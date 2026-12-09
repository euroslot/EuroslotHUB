# EuroslotHUB

Applicazione web in Google Apps Script per i reparti **Tranceria** e **Punzonatura**:
calendario e turni, pannello avanzamento presse, produzione e KPI (con eventi macchina e revisione cicli).
I dati stanno in un unico Google Sheet; lo stile è quello EGLA 2025 scuro con il logo Euroslot.

![Icona](icona/icona-192.png)

## Struttura

| Cartella | Contenuto |
|---|---|
| `src/` | Codice dell'applicazione (`.gs`, `.html`, `appsscript.json`): è quello che va su Apps Script |
| `config/Config.example.gs` | Esempio di configurazione dei reparti, senza dati reali |
| `icona/` | Icona dell'applicazione: `icona.svg` (originale), PNG 512/192/180, favicon |

`src/Config.gs` contiene ID dei fogli e indirizzi email: **non viene versionato** (è nel `.gitignore`).

## Prima installazione con clasp

```bash
npm install -g @google/clasp
clasp login
cp .clasp.json.example .clasp.json     # poi inserisci lo scriptId del progetto Apps Script
cp config/Config.example.gs src/Config.gs   # oppure copia il tuo Config.gs reale da Apps Script
clasp push
```

Dopo `clasp push` crea una nuova versione della distribuzione (Distribuisci → Gestisci distribuzioni → Modifica → Nuova versione).

> Attenzione: `clasp push` rende il progetto Apps Script identico alla cartella `src/`. Se manca `src/Config.gs`
> il file di configurazione remoto viene rimosso: copialo sempre in `src/` prima di fare push.

## Flusso di lavoro

1. Modifica i file in `src/`
2. `git add -A && git commit -m "descrizione" && git push`
3. `clasp push` e nuova versione della distribuzione

## Icona

L'icona (lamierino di statore con casetta e scritta HUB) è in `icona/`. Per mostrarla nella scheda del browser
imposta `FAVICON_URL` in `src/Code.gs` con l'indirizzo https pubblico di `icona/icona-favicon-64.png`
(per un repository pubblico: il link "Raw" del file su GitHub). Per la schermata del telefono usa `icona/icona-180.png`.
