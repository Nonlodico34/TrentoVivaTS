# Audit Burocratico, Legale e Documentale — Trento Viva

**Data audit:** 29 dicembre 2026
**Ambito:** contratti flash lease (1–30 giorni), ricevute di pagamento, prospetto fiscale, firma telematica e motore di generazione PDF (`backend/src/services/documentRenderer.service.ts`).

> **Nota:** questa analisi ha finalità tecnico-normative per allineare il prototipo Trento Viva alla disciplina italiana vigente (fine 2026). Prima di un rilascio commerciale reale è comunque necessaria la revisione da parte di un legale e di un commercialista.

---

## 1. Stato attuale e criticità tecniche (`documentRenderer.service.ts`)

Dall'analisi del file `backend/src/services/documentRenderer.service.ts` (251 righe) sono emersi i seguenti difetti:

* **Layout PDF minimale e testo troncato fuori foglio:** `buildSimplePdfBuffer` (righe 90–130) genera una singola pagina A4 (`MediaBox [0 0 595 842]`) in Helvetica `11 pt` senza word-wrap né paginazione multi-pagina. Titoli e righe lunghe — es. `renderTaxReceipt730Pdf` (riga 235), `Locale: ...` (riga 176) e nota `RF-12` (riga 247) — possono superare il margine destro o scendere oltre il bordo inferiore.
* **Accenti italiani e simboli rimossi:** `sanitizePdfText` (righe 76–88) rimuove i diacritici con normalizzazione NFD (`Società` → `Societa`, `Validità` → `Validita`) e converte in spazio ogni carattere fuori dall'ASCII 32–126 (inclusi `€`, `—`, `–`, `°`).
* **Incoerenza HTML vs PDF sulle organizzazioni:** `renderContractHtml` (righe 149–150) include `landlordOrganization` e `creatorOrganization`; `renderContractPdf` (righe 174–175) li omette.
* **Commissioni hardcodate:** le percentuali `+10%` e `-5%` sono scritte manualmente in più punti (righe 157, 159, 179, 181, 208, 227, 245) anziché lette da `backend/src/constants/fees.ts` (`CREATOR_SERVICE_FEE_RATE = 0.1`, `LANDLORD_PLATFORM_FEE_RATE = 0.05`).
* **Campi non utilizzati in `ReceiptTemplateData`:** `landlordFeeEur` (riga 36) e `netPayoutToLandlordEur` (riga 38) sono nell'interfaccia ma non vengono renderizzati né in HTML né in PDF. Verificare se l'omissione è intenzionale (riservatezza della trattenuta lato proprietario rispetto al creatore).
* **HTML privo di stile e sanitizzazione migliorabile:** `escapeHtml` (righe 64–74) usa `String.fromCharCode`, compila quattro `new RegExp` a ogni chiamata e non esegue escape dell'apice singolo (`&#39;`). Riga 163 contiene `\x27`. Gli HTML di contratto e ricevuta mancano di CSS / `@media print`.

---

## 2. Validità della firma "con un clic" e clausole vessatorie

* **Contratto in sé (1–30 giorni):** secondo l'**art. 1350 n. 8 c.c.**, la forma scritta *a pena di nullità* è richiesta solo per locazioni **ultranovennali** (oltre 9 anni). Sotto tale soglia vige la libertà delle forme e il contratto si conclude validamente online (**art. 13 D.Lgs. 70/2003**) o con **Firma Elettronica Semplice (FES)** ai sensi del Regolamento **eIDAS (UE 910/2014)**.
* **Clausole vessatorie (art. 1341, c. 2 c.c.) — criticità rilevante:** con l'**Ordinanza n. 20945 del 20 giugno 2026**, la **Corte di Cassazione** ha stabilito che la sola spunta *point-and-click* — **anche se doppia** — non integra una firma elettronica e non prova imputabilità e consapevolezza del consenso per clausole vessatorie (foro esclusivo, limitazioni di responsabilità, esclusioni di recesso, penali). In prospettiva post-MVP (fuori perimetro attuale per scelta di progetto), la tutela rafforzata richiederebbe firme di livello superiore (FEA/FEQ) o verifiche dedicate.
* **Lacuna probatoria attuale:** oggi il documento registra unicamente `isSigned` e `signedAt`. Per garantire tracciabilità in caso di contestazione sono registrati **hash SHA-256 del documento accettato**, **timestamp UTC**, **indirizzo IP** e **ID account autenticato**.

---

## 3. Criticità fiscali (PDF "Modello 730", Bollo e DAC7)

L'attuale `renderTaxReceipt730Pdf` (righe 233–250) genera una *"RICEVUTA FISCALE LOCAZIONE BREVE / MODELLO 730"* con riferimento al *"Quadro B / RL"*. Tale dicitura è giuridicamente imprecisa per gli spazi commerciali pop-up:

1. **Disciplina delle "locazioni brevi" inapplicabile ai negozi (C/1):** il **D.L. 50/2017 art. 4** (cedolare secca 21% sul primo immobile / 26% sul secondo; dal 2026 soglia massima di 2 appartamenti fuori dall'attività d'impresa) riguarda esclusivamente **immobili abitativi**.
2. **Niente cedolare secca per nuovi contratti commerciali:** la cedolare secca per locali C/1 (**art. 1 c. 59 L. 145/2018**) era limitata ai contratti stipulati nel 2019 (ribadito dall'Agenzia delle Entrate con **Risp. n. 34 dell'11 febbraio 2026**).
   * Locatore privato: dichiara il canone a **IRPEF ordinaria**.
   * Locatore con P.IVA: deve emettere **fattura elettronica tramite SdI**.
3. **Imposta di bollo (2 €):** su ricevute o fatture senza IVA di importo superiore a **77,47 €** va applicato il bollo da **2,00 €** (**DPR 642/1972**, Tariffa All. A art. 13; dal 1° gennaio 2027 confluisce nel **D.Lgs. 123/2025**).
4. **Rendicontazione DAC7:** la normativa DAC7 (che confluisce nel testo unico dal 2027 con **D.Lgs. 141/2026 art. 219**, scadenza annuale **31 gennaio**, slittata al **1° febbraio 2027**) si applica **anche alla locazione di immobili commerciali** e **senza soglia minima** (è sufficiente una sola prenotazione). È necessario prevedere la raccolta di CF/TIN, P.IVA, indirizzo di residenza/sede e IBAN.

---

## 4. Disciplina della locazione commerciale temporanea e adempimenti locali (Trento)

* **Soglia dei 30 giorni cumulativi l'anno tra le stesse parti:** se la durata complessiva nell'anno tra lo stesso locatore e lo stesso conduttore è **≤ 30 giorni**, la scrittura privata non autenticata è soggetta a registrazione solo in caso d'uso (**DPR 131/1986**, Tariffa Parte II art. 2-bis; dal 1° gennaio 2027 **D.Lgs. 123/2025**, Tariffa Parte II art. 3). Superati i 30 giorni cumulativi annui tra le stesse parti scatta l'obbligo di registrazione entro 30 giorni (imposta minima **67 €**, pena la nullità ex **L. 311/2004 art. 1 c. 346**).
* **Motivo specifico di transitorietà (essenziale):** in assenza di una legge ad hoc sui temporary store si ricade nell'**art. 27 della L. 392/1978**. Il contratto deve esplicitare un **motivo concreto** (es. *"vendita temporanea collezione/mostra dal X al Y"*), evitando formule generiche come *"esigenze temporanee"*, per scongiurare il rischio di riqualificazione in contratto commerciale **6+6**. Opportuno inserire anche l'esclusione espressa di **rinnovo tacito** (**art. 28 L. 392/1978**) e di **prelazione/riscatto** (**artt. 35 e 41 L. 392/1978**).
* **Clausola SCIA al Comune di Trento:** per la vendita temporanea al dettaglio serve la **SCIA tramite SUAP** prima dell'apertura (diritti di istruttoria **27,00 €** per imprese; comunicazione gratuita via PEC per associazioni/non-profit; notifica sanitaria preventiva **APSS** in caso di somministrazione/vendita alimenti). Il contratto deve attribuire esplicitamente tali oneri al Creatore/Conduttore.
* **Esclusione APE:** per contratti di durata **≤ 30 giorni** non sussiste obbligo di consegna/informativa né allegazione dell'Attestato di Prestazione Energetica (**art. 6 D.Lgs. 192/2005**). Conviene citarlo espressamente come esclusione di legge.
* **Dati e clausole operative mancanti nel contratto attuale:**
  * Codici Fiscali e/o P.IVA delle parti (oggi non presenti nel contratto);
  * Indirizzo di residenza / sede legale delle parti;
  * Riferimenti catastali e destinazione d'uso dell'immobile;
  * Orari di allestimento, apertura e riconsegna;
  * Deposito cauzionale, responsabilità danni e copertura assicurativa RC;
  * Gestione utenze e spese accessorie (incluse/escluse);
  * Divieto di sublocazione;
  * Penali e politica di cancellazione.

---

## 5. Documenti di piattaforma attualmente assenti

1. **Termini e Condizioni / Mandato di intermediazione:** giustificano contrattualmente le commissioni `+10%` e `-5%` e manlevano Trento Viva rispetto ad agibilità dei locali e presentazione della SCIA.
2. **Informativa Privacy (GDPR):** deve includere la finalità di adempimento fiscale e comunicazione **DAC7**.
3. **Verbale di consegna e riconsegna (check-in / check-out):** per attestare stato del locale, dotazioni, letture contatori e consegna chiavi.

---

## 6. Scelta tecnica del motore PDF

Dall'audit di ambiente e deploy (`render.yaml`, `.github/workflows/ci.yml`, `backend/package.json`):

* **Binari locali assenti:** `pdflatex`, `xelatex`, `lualatex`, `latexmk` e `typst` non sono installati (presente solo `docker`).
* **Hosting e CI:** backend su Render con `plan: free`, `runtime: node` e `rootDir: backend`; CI su `ubuntu-latest` con Node.js 22.
* **Decisione:** adottare **PDFKit** (libreria Node pura, zero binari esterni, zero rischi di LaTeX injection, millisecondi di generazione, supporto nativo PNG e palette colori).
  * *Nota deploy:* dato che su Render il servizio backend ha `rootDir: backend`, copiare `frontend/src/assets/logo_trento_viva.png` (`205012 byte`) in una cartella interna al backend (es. `backend/src/assets/logo_trento_viva.png`) in modo che sia sempre disponibile in produzione.
  * *Palette di riferimento (`frontend/src/styles/_variables.scss`):* `#3B6666` (`$primary`), `#2C4E4E` (`$primary-dark`), `#236B43` (`$success`), `#637070` (`$secondary`), `#1E2424` (`$body-color`), `#EEF2F2` (`$body-bg`).
  * *Compatibilità test esistenti:* `backend/tests/contractsFlash.test.ts:139` verifica `toContain("%PDF-1.4")` e `backend/tests/reviewsTaxReceipt.test.ts:162` verifica prefisso `"%PDF-"`. Configurare PDFKit con **`pdfVersion: "1.4"`**.

---

## 7. TODO prioritizzato

- [-] **1. Verifica OTP per clausole vessatorie (rimossa per MVP):** decisione di progetto di non implementare l'OTP in questo MVP; campi `otp*` rimossi da `ContractModel`.
- [x] **2. Passare alla generazione PDF con PDFKit:** installati `pdfkit@^0.17.2` e `@types/pdfkit@^0.17.7` in `backend/` (scelta serie `0.17.x` per compatibilità CommonJS con Jest 29 e `fontkit@2.0.4`), impostato `pdfVersion: "1.4"`, copiato `logo_trento_viva.png` in `backend/src/assets/` (con copia automatica in `dist/assets/` nello script `build`, compatibile con `rootDir: backend` su Render) e sostituito `buildSimplePdfBuffer`.
- [x] **3. Rifare i template grafici dei 3 PDF esistenti:** layout editoriale A4 con header brandizzato `#3B6666`/`#2C4E4E`, logo Trento Viva, griglia a 2 colonne con stripe laterale sagomata tramite `.clip()`, tabella split-fee con totale evidenziato, badge di stato, accenti italiani + simbolo `€`, word-wrap, paginazione multi-pagina con continuation header e footer numerato (verificato visivamente su anteprime reali).
- [x] **4. Collegare le percentuali dinamicamente e allineare HTML/PDF:** percentuali lette da `backend/src/constants/fees.ts`, aggiunte `landlordOrganization` e `creatorOrganization` nel PDF contratto e nella ricevuta, esplicitata nel codice l'omissione intenzionale di `landlordFeeEur` / `netPayoutToLandlordEur` nella ricevuta destinata al Creatore.
- [x] **5. Correggere il prospetto fiscale (`renderTaxReceipt730Pdf`):** rimossi i riferimenti a "locazione breve / Modello 730 / Quadro B / RL" dai testi resi; adottato registro formale "Prospetto fiscale riepilogativo" per locazioni commerciali temporanee (IRPEF ordinaria per privati, fatturazione elettronica per soggetti IVA), con note sobrie su imposta di bollo (`€ 2,00` oltre `€ 77,47`) e conservazione dati DAC7.
- [x] **6. Aggiornare le clausole legali del contratto di affitto temporaneo:** integrate in forma sobria L. 392/1978 (artt. 27, 28, 35, 41), soglia 30 giorni cumulativi annui (DPR 131/1986), adempimenti SCIA SUAP Comune di Trento / APSS, esclusione APE (art. 6 D.Lgs. 192/2005), sublocazione/custodia/riconsegna e sottoscrizione telematica (art. 13 D.Lgs. 70/2003; art. 1350 n. 8 c.c.). *(Nota: il motivo specifico di transitorietà per singola prenotazione resta legato al TODO 8; le annotazioni operative da audit restano in questo documento, fuori dai PDF.)*
- [x] **7. Implementare audit trail della firma elettronica:** aggiunti `signedByUserId` (ref `User`) e `integrityHash` (SHA-256 hex) su `ContractModel` e in `BookingContractDto`; calcolati e salvati in transazione alla firma insieme a `signedAt`, `signerIp` e `renderedHtml`. Aggiunto guard di immutabilità `pre("save")` sui campi di audit post-firma e test dedicati in `backend/tests/contractAuditTrail.test.ts`.
- [x] **8. Estendere i dati anagrafici e contrattuali su DB/form:** aggiunti `Space.contractDetails` con default puliti beta (`securityDepositEur: 0`, `rcInsuranceRequired: false`, `utilitiesIncluded: true`, oltre a `cadastralData`, `intendedUse`, `setupHours`, `openingHours`, `handoverHours`, `rcInsuranceMinCoverageEur`, `cancellationPenaltyPolicy`) e `Booking.transienceReason`. Propagati al contratto HTML/PDF e all'hash `SHA-256` insieme a `vatNumber`, `fiscalAddress` e `fiscalCountry` del TODO 10 (`iban` escluso dal contratto condiviso); aggiunti campi nei form `AddSpacePage.vue`, `EditSpacePage.vue` e Step 1 di `BookingCheckoutPage.vue`, più test dedicati in `backend/tests/contractDetails.test.ts`.
- [x] **9. Aggiungere controllo soglia 30 giorni cumulativi/anno tra le stesse parti:** aggiunte costanti `ANNUAL_CUMULATIVE_DAYS_THRESHOLD` (30) e `CONTRACT_REGISTRATION_MIN_TAX_EUR` (67) in `fees.ts`, indice composto `{ creatorId, landlordId, status, startDate, endDate }` su `BookingModel`, helper `computeDaysByCalendarYear` (split per anno solare UTC), query batch in `BookingRepository` e avviso non bloccante `annualThresholdWarning` su `BookingDetailDto` (escludendo `CANCELLED`/`EXPIRED`). Aggiunti banner di avviso in `LandlordBookingsPage.vue`, `CreatorBookingsPage.vue` e `BookingCheckoutPage.vue`, oltre ai test mirati in `backend/tests/annualThreshold.test.ts`.
- [x] **10. Predisporre i dati minimi per la rendicontazione DAC7:** aggiunti `vatNumber`, `fiscalAddress`, `fiscalCountry` e `iban` (`select: false`) su `UserModel` con validazioni dedicate in `backend/src/utils/fiscalValidators.ts` (P.IVA IT/UE con cifra di controllo, CF IT con carattere di controllo, ISO-2, IBAN ISO 13616 MOD 97-10), stato `dac7Compliance` su `/users/me`, anonimizzazione GDPR, sezione privata in `AccountSettingsPage.vue` e test mirati in `backend/tests/dac7Compliance.test.ts`.
- [x] **11. Creare i documenti di piattaforma mancanti:**
  - pagina `/termini` (`TermsPage.vue`) per **Termini e Condizioni / Mandato di intermediazione**;
  - pagina `/privacy` (`PrivacyPage.vue`) per **Informativa Privacy (GDPR)** con sezione dedicata **DAC7**;
  - template PDF `renderHandoverReportPdf` e route `GET /api/v1/bookings/:id/handover-report.pdf` per il **Verbale di consegna / riconsegna (check-in / check-out)**, con pulsanti di download in `LandlordBookingsPage.vue` e `CreatorBookingsPage.vue` e test dedicato in `backend/tests/handoverReport.test.ts`.
- [x] **12. Migliorare la parte HTML e la sanitizzazione in `documentRenderer.service.ts`:** `escapeHtml` semplificato con mappa statica che include `&#39;`, rimosso `\x27`, aggiunti stili condivisi CSS e regole `@media print` agli HTML di contratto e ricevuta.
- [x] **13. Aggiornare e ampliare i test automatici:** aggiunto `backend/tests/documentRenderer.test.ts` (PDF 1.4 multipagina/singola pagina, logo PNG incorporato `/Subtype /Image`, escape apice, percentuali da `fees.ts`, clausole formali prive di note da audit, soglia bollo `€ 77,47`, hash SHA-256); intera suite Jest backend verde (26/26 suite, 109/109 test).
- [ ] **14. Revisione legale e fiscale pre-produzione:** far validare i testi definitivi (contratto, T&C, privacy/DAC7, note fiscali) da un avvocato e da un commercialista prima del go-live commerciale.