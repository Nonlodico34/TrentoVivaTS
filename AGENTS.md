# AGENTS.md — Contesto di progetto

## Struttura dei percorsi

- **Nuovo progetto (target di sviluppo):**
  `C:\Users\Nonlodico34\Stuff\Coding\JS\TrentoViva`
  Attualmente **vuoto**: è la destinazione della migrazione e lo spazio in cui verrà
  sviluppata la nuova applicazione JavaScript/TypeScript.

- **Vecchia versione (sorgente della migrazione):**
  `C:\Users\Nonlodico34\Stuff\Coding\Java\TrentoViva`
  Implementazione **in Java, non finita**, da **migrare** verso il nuovo progetto JS.
  Va consultata come riferimento funzionale e di dominio, non come codice da riutilizzare
  direttamente.

## Materiale di riferimento

- **`./AGENTS_METHOD.md`**
  Definisce il **metodo di comunicazione uomo–macchina** per lo sviluppo
  (workflow esecutivo, blocchi PowerShell 7 auto-contenuti, cattura reale
  dell'output, regole su here-string e tripli backtick, validazione con i comandi
  del repository, promemoria di rilettura del contesto). Va considerato vincolante
  per ogni interazione.

- **`./docs/slides/`**
  Contiene le **slide del corso universitario** da consultare come riferimento
  teorico/istruttivo durante lo sviluppo e la migrazione.

- **`./docs/decisions/`**
  Contiene le **decisioni progettuali** prese durante lo sviluppo, da rispettare
  per non introdurre regressioni o incoerenze.

## Indicazioni operative

- Prima di modificare codice, verificare lo stato del nuovo progetto (vuoto) e
  consultare la vecchia versione Java per capire cosa migrare.
- Seguire sempre le regole di `./AGENTS_METHOD.md` per formato dei blocchi,
  logging dell'output e verifica delle modifiche.
- Consulare `./docs/slides/` per mantenere il progetto in linea con i requisiti didattici
- Il progetto EasyLib è l'esempio visto in aula durante le lezioni, il nostro progetto è TrentoViva. Non confondere i due progetti: il primo è un esempio, il secondo è il target di sviluppo.
- Consultare spesso la cartella `./docs/decisions/` siccome contiene le decisioni prese con la massima attenzione durante lo sviluppo del progetto, e che vanno rispettate per non introdurre regressioni o incoerenze.

## Esclusioni di Scope Attuali (MVP / Core)

- **Gamification (RF-07, UC-06, US-04) ESCLUSA per ora:** non includere check-in, QR code premio, punti o badge in nessuna documentazione tecnica, specifica (intent.md, spec.md), contratto OpenAPI (oas3.yaml), schema DB o codice. Eventuale reintroduzione solo alla fine completa del progetto, se richiesta.
- **Reportistica sgravi fiscali TARI/IMU (RF-11, UC-08) ESCLUSA per ora:** non includere calcolo giorni incentivabili o generazione attestati fiscali comunali in nessuna documentazione, specifica, API o UI fino a eventuale riapertura finale del perimetro.

## Stack Tecnologico Vincolante (./docs/decisions/stack-tecnologico.md)

- **Linguaggio:** TypeScript (strict) — *nota: motivare nel D2 perché TypeScript e non JS puro*
- **Backend:** Node.js + Express
- **Database:** MongoDB con Mongoose
- **Frontend & Styling:** Vue.js (Vue 3 + Vite) + SCSS
- **Contratto API:** OpenAPI 3 (oas3.yaml)
- **Testing:** Jest


