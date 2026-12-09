# Epiche e Sprint in EasyLib

Riferimento: slide *Specification Driven Development* (Software Engineering 2026/2027, M. Robol), progetto EasyLib.

## 1. Epiche

### Da RF a Use Case a User Story

Ogni Requisito Funzionale (RF) del D1 è un'**epic**. Ogni Use Case (UC) genera una o più User Story (US). I legami reali sono molti-a-molti e si tengono con gli identificatori (RFxx, UCxx, USxx, ACxx).

```
EasyLib/
├── RF1-accesso-al-sistema/
│   └── US-02-login-operatore
├── RF3-consultazione-catalogo/
│   └── UC-03-ricercare-libri/
│       └── US-01-ricerca-libri
└── RF4-gestione-prestiti/
    ├── UC-04-registrare-prestito/
    │   └── US-03-registrazione-prestito
    └── UC-05-registrare-restituzione/
        └── US-04-registrazione-restituzione
```

RF2, RF5, RF6 e RF7 restano nel D1, fuori da questo percorso. Priorità, stime e dipendenze stanno nel Product Backlog.

### Requisiti di partenza

| RF | Nome |
|----|------|
| RF1 | Accesso al sistema |
| RF2 | Registrazione e profilo utente |
| RF3 | Consultazione del catalogo |
| RF4 | Gestione dei prestiti |
| RF5 | Consultazione dei prestiti |
| RF6 | Proroghe |
| RF7 | Consultazione delle biblioteche |

Si parte da **RF3** perché non dipende da nulla: niente login, niente prestiti. Su un repo vuoto è il primo passo naturale.

### Product Backlog

Il backlog è un indice: priorità ordinata per valore (Product Owner), stima in Story Point (SP) e dipendenze. I dettagli stanno nella scheda di ogni US.

| Prio | ID | User Story | SP | Riferimenti | Dipende da |
|------|-------|----------------------------|----|-------------|--------------|
| 1 | US-01 | Ricerca libri | 3 | RF3, UC-03 | – |
| 2 | US-02 | Login operatore | 3 | RF1 | – |
| 3 | US-03 | Registrazione prestito | 5 | RF4, UC-04 | US-01, US-02 |
| 4 | US-04 | Registrazione restituzione | 3 | RF4, UC-05 | US-03 |

### Struttura di un'epic nel repo (Lezione 2)

Nella Lezione 2 il contesto passa dal PDF e dalle Issue al repo, versionato accanto al codice. Ogni epic ha il proprio `intent.md`; ogni US ha `spec.md` e `plan.md`.

```
EasyLib/
├── AGENTS.md
├── docs/
│   ├── requirements.md
│   ├── architecture.md
│   └── data-model.md
├── specs/
│   ├── catalogo/
│   │   ├── intent.md
│   │   └── us-01-ricerca/
│   ├── accesso/
│   │   ├── intent.md
│   │   ├── us-02-login/
│   │   └── us-xx-ruolo-operatore/
│   └── gestione-prestiti/
│       ├── intent.md
│       ├── us-03-prestito/
│       └── us-04-restituzione/
│           ├── spec.md
│           └── plan.md
├── oas3.yaml
└── .github/workflows/ci.yml
```

`us-xx-ruolo-operatore` nasce dal concern emerso in US-04.

### intent.md (uno per epic, just-in-time)

Sezioni: **Problema · Risultato atteso · Attori · Riferimenti (RF, UC, US) · Vincoli · Domande aperte**.

- Non si compila a mano: si descrive l'epic a OpenCode a voce.
- OpenCode legge `docs/requirements.md` e fa domande solo su ciò che RF e UC non dicono.
- Lo si rilegge, si corregge ciò che non è vero e si imposta lo stato su *approvato*.

Esempio (epic *Gestione prestiti*, US-04):

- **Problema**: gli operatori si autenticano (US-02) e registrano i prestiti (US-03), ma non possono registrarne la restituzione.
- **Risultato atteso**: l'operatore registra la restituzione di un prestito attivo; il prestito risulta concluso e resta nello storico; il libro torna disponibile.
- **Vincoli**: storico dei prestiti conclusi mantenuto (RF4), autenticazione JWT esistente (RNF1), penalità per ritardo fuori scope (nuova US).
- **Domande aperte**: gli operatori hanno un ruolo distinto dagli utenti?

### Il ciclo di un'epic, artefatto per artefatto

```
intent.md ──gate──► spec.md ──gate──► oas3.yaml ──gate──► plan.md ──gate──► codice
 (epic)              (US)              (contratto)          (task)
```

| # | Artefatto | Chi lo produce | Gate | Commit |
|---|-----------|----------------|------|--------|
| 0 | requirements.md | OpenCode, da D1 e Issue | Nessun requisito inventato | `docs: add requirements` |
| 1 | intent.md (epic) | OpenCode, con domande | Stato → approvato | `docs: intent …` |
| 2 | spec.md (US) | OpenCode, da intent e AC | Risolvi ogni concern | `docs: spec US-04` |
| 3 | oas3.yaml | OpenCode, dalla spec | Rileggi il contratto | `docs: openapi US-04` |
| 4 | plan.md | OpenCode, plan mode | Test prima, dipendenze | `docs: plan US-04` |
| 5 | Codice | OpenCode, task per task | Test + diff a ogni passo | per task |
| 6–7 | Verifica, confronto | Tu | AC ↔ scenario ↔ test | – |

## 2. Sprint

### Ruoli

| Ruolo | Chi | Cosa fa |
|-------|-----|---------|
| Stakeholder (cliente) | Il docente | Possiede il D1; risponde alle domande che il team non sa risolvere |
| Product Owner | Uno studente, a rotazione | Ordina il backlog per valore, porta le domande aperte allo stakeholder, accetta le US in demo |
| Scrum Master | Uno studente, a rotazione | Facilita refinement, planning e retrospective; tiene d'occhio DoR e DoD |
| Developers | Tutto il team | Stimano, scompongono in task, scrivono test e codice, fanno review |

Il PO non è il cliente: lo rappresenta nel team.

### Il ciclo completo

```
0. Prima         D1: RF ──► Use Case ──► US + AC + SP ──► Product Backlog (Issue)
                 Team: accordi DoR e DoD (template di Issue e PR)
1. Refinement    Issue ──► AC rivisti + How to Demo ──► US "pronta" (DoR)
2. Planning      Sprint Goal ──► US selezionate (capacità) + task in ore
                 ──► Sprint Backlog (milestone)
3. Sprint        Assegna + branch ──► Test (rossi) ──► Implementazione ──► Verifica
                 ──► Pull Request ──► Review ──► Merge (DoD)
4. Fine sprint   Sprint Review (Demo) ──► Retrospective
```

### Prima dello sprint

- **Product Backlog** a cura del PO (inizialmente il PDF del D1).
- **Setup del repo** a cura del team, una volta, su `main`, prima di aprire i branch: README scritto a mano (cosa e con quale stack) e scheletro minimo (`package.json`, `index.js`, `.env.example`, `.gitignore`).
- **Gate**: l'app parte su `main` (`npm start`) e `GET /` risponde `{ "status": "ok" }`.
- **Accordi del team**: Definition of Ready e Definition of Done.

| | Quando si usa | Checklist per EasyLib |
|---|---------------|-----------------------|
| **Definition of Ready** | Refinement e Sprint Planning: entra nello sprint solo se è ready | INVEST · AC con ID e scenario · stima in SP · dipendenze chiuse |
| **Definition of Done** | Pull request e merge: è done solo se… | test verdi per ogni AC · review approvata · `oas3.yaml` aggiornato |

La DoR protegge lo sprint da US ambigue; la DoD protegge il prodotto da US a metà. Sono accordi del team, si rivedono nella retrospective.

### Refinement

Prima dello Sprint Planning il team, con il PO, riprende la scheda della US e la rende pronta. Le domande aperte vanno allo stakeholder; i criteri **INVEST** guidano il controllo:

- **I**ndependent: dipende da altre US?
- **N**egotiable: cosa si può negoziare?
- **V**aluable: perché serve? (la parte "in modo da")
- **E**stimable: la stima regge ancora?
- **S**mall: sta in uno sprint o va scomposta?
- **T**estable: ogni comportamento ha un criterio verificabile?

Esempio US-01: gli AC del D1 (titolo, autore, titolo/autore/disponibilità) vengono integrati con quelli del refinement (AC-US01-04 nessun risultato; AC-US01-05 ricerca parziale, senza maiuscole). Casa editrice e ISBN restano fuori scope → nuova US.

Gli scenari degli AC sono anche il **How to Demo**.

### Sprint Planning

- **Perché?** → lo Sprint Goal.
- **Cosa?** → le US pronte che stanno nella capacità del team.
- **Come?** → i Developers scompongono ogni US in task, in ordine di dipendenza, stimati in ore.

Esempio Sprint 1:

```
# Sprint 1
Goal: catalogo consultabile e accesso degli operatori

## US-01 Ricerca libri (3 SP)
- AC-01…03 dal D1
- AC-04 nessun risultato → lista vuota (refinement)
- AC-05 ricerca parziale, senza maiuscole (refinement)
- T1 modello Book e dati di prova (2h) · T2 ricerca (3h) · T3 route (1h)

## US-02 Login operatore (3 SP)
- AC-01…03 dal D1
- T0 test (2h) · T1 modello Operator (2h) · T2 login (3h) · T3 tokenChecker (2h)
```

Lo Sprint Backlog vive nella **milestone** "Sprint 1", che raccoglie le Issue dello sprint con il loro avanzamento.

### Durante lo sprint (Lezione 1)

Due US, due modi di lavorare. Ogni US chiude il suo ciclo con PR, review e merge.

| | US-01 – code first, senza Issue | US-02 – test first, con Issue |
|---|---|---|
| AC e decisioni | Alla lavagna, poi copiati nel prompt | Nella Issue #2, collegata a commit e PR |
| Bug trovato | In review, da un compagno | Dai test, prima della PR |
| Test | Scritti dopo, per correggere | Scritti prima, per guidare |
| PR | "AC-04…05: ?" | Ogni AC ha il suo test |
| Review | "Dove sono scritti gli AC?" | Diff contro la Issue |

**US-01** (branch `feature/us-01`): task T1 (modello e seed), T2 (route di ricerca), T3 (registrazione e prova manuale), un prompt e un commit ciascuno. La PR fa emergere che AC-04 e AC-05 non sono verificati; in review si scopre il confronto esatto sul titolo. Si installa il runner, si scrivono i test (3/5), si corregge la ricerca (5/5).

**US-02** (branch `feature/us-02`): ciclo TDD *red → green → refactor*.

| Task | Cosa | Commit |
|------|------|--------|
| T0 | Test di accettazione, uno per AC: tutti rossi | `test: US-02 acceptance tests (#2)` |
| T1 | Modello Operator + operatore di prova | `feat: operator model (#2)` |
| T2 | `POST /api/v1/authentications` → token JWT | `feat: login (#2)` |
| T3 | Middleware `tokenChecker` + `GET /api/v1/operators/me` | `feat: token checker (#2)` |

T0 viene prima di tutto: i test definiscono quando la US è finita. `(#2)` collega ogni commit alla Issue; la PR la chiude con `Closes #2`.

Scenario Given-When-Then (AC-US02-02):

```
Given operatore "mario@easylib.it" con password "secret"
When  POST /api/v1/authentications { email, password: "sbagliata" }
Then  401 Unauthorized
```

### Pull request e merge

Si fa merge solo se la PR rispetta la DoD: test verdi, ognuno legato a un AC; review approvata da almeno un compagno; `oas3.yaml` aggiornato. Il template della PR (`.github/pull_request_template.md`) contiene US, cosa cambia, tabella AC ↔ verifica e checklist DoD.

### Fine sprint

**Demo (Sprint Review)**: il team mostra le US funzionanti a PO e stakeholder seguendo gli scenari How to Demo. Essendo backend, la demo usa Swagger UI generato da `oas3.yaml` o Postman.

| | Chi | Cosa dimostra |
|---|-----|---------------|
| Test | La macchina | Il codice rispetta gli AC |
| Review | Un compagno | Il diff è corretto e leggibile |
| Demo | Il Product Owner | La US porta il valore promesso |

**Retrospective**: cosa è andato bene, cosa migliorare, miglioramenti concordati.

| Cose fatte bene | Cose da migliorare | Miglioramenti |
|-----------------|--------------------|---------------|
| Task piccoli, un prompt e un commit ciascuno | US-01: bug trovato solo in review | Test first per tutte le US |
| US-02: test verdi prima della PR | AC-04/05 rimasti su una foto della lavagna | Una Issue per ogni US, dal template |

Il PO applica subito il secondo miglioramento: le US rimaste diventano Issue (#4 US-03, #5 US-04). Il Product Backlog ora vive nelle Issue.

### Sprint successivi

| Sprint | US | Cosa porta nel repo |
|--------|----|---------------------|
| 1 | US-01 Ricerca libri | modello Book, `GET /api/v1/books` |
| 1 | US-02 Login operatore | tokenChecker (JWT), `POST /api/v1/authentications` |
| 2 | US-03 Registrazione prestito | modello Booklending, `POST /api/v1/booklendings` |

La Lezione 2 parte da qui con **US-04 – Registrare una restituzione** (RF4, UC-05): stessi passi, ma con artefatti generati da OpenCode e approvati dal team.

## 3. Epiche e sprint a confronto

| | Lezione 1 | Lezione 2 | Prossimi passi |
|---|-----------|-----------|----------------|
| Artefatti | Decisi nel team, poi nella Issue | Generati, validati da te | Generati da agenti specialistici |
| Contesto | Fuori dal repo (team, Issue) | `AGENTS.md` + `specs/` | Catene di dipendenza esplicite |
| Errori intercettati | Nel codice, in review | Nella spec e nel piano | In CI, prima del merge |
| Il tuo ruolo | Autore | Validatore | Responsabile dei gate |

L'automazione cresce, la responsabilità delle decisioni resta umana.
