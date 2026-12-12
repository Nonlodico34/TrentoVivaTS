# Intent — Epica 3.2: Back-Office Validazione Tecnica (Amministratore) & Notifiche

## Obiettivo di Business e Valore
Garantire che ogni locale commerciale inserito da un Proprietario (`PENDING_VALIDATION`) venga esaminato da un Amministratore autorizzato prima della pubblicazione nel catalogo pubblico dei Creatori (`FREE`), assicurando conformità tecnica, completezza documentale e tracciabilità delle comunicazioni tra Proprietario e Back-Office (`RF-03`, `UC-03`, `UC-04`, `US-05`).

## Attori Coinvolti
- **Amministratore (`ADMIN`):** consulta la coda dei locali in attesa di validazione, verifica dettagli, foto, planimetrie e certificazioni tecniche (`TECHNICAL_DOC`), e approva (`FREE`) o rifiuta con motivazione obbligatoria (`REJECTED`) ciascun annuncio.
- **Proprietario (`LANDLORD`):** riceve notifiche in-app sull'esito della validazione (approvazione con pubblicazione oppure rifiuto con motivazione dettagliata per poter correggere e reinviare l'annuncio).

## Requisiti e Criteri di Accettazione Coperti
- **RF-03:** Validazione tecnica degli annunci da parte dell'Amministratore con motivazione obbligatoria in caso di rifiuto e sistema di notifiche bidirezionale (inserimento -> Admin; esito -> Proprietario).
- **UC-03 (Passo 3):** Alla creazione di un nuovo spazio da parte del Proprietario, il sistema genera automaticamente una notifica per gli utenti `ADMIN`.
- **UC-04 / US-05 (`AC-US05-01..04`):**
  - `AC-US05-01`: Lista dei locali in stato `PENDING_VALIDATION` ordinati cronologicamente (FIFO) con dettagli del Proprietario e allegati completi.
  - `AC-US05-02`: Operazioni atomiche di approvazione (`POST /api/v1/admin/spaces/:id/approve`) e rifiuto (`POST /api/v1/admin/spaces/:id/reject`).
  - `AC-US05-03`: L'approvazione imposta `status = FREE`, valorizza `validatedBy` e `validatedAt`, rende visibile l'immobile nel catalogo Creatori (`GET /api/v1/spaces`) e invia una notifica al Proprietario titolare.
  - `AC-US05-04`: Il rifiuto imposta `status = REJECTED`, salva `rejectionReason` (obbligatoria, minimo 5 caratteri), mantiene l'immobile nascosto dal catalogo pubblico e invia una notifica al Proprietario contenente l'esito e la motivazione.
