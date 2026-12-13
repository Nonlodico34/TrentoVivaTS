# Intent — Epica 5.4: Cruscotto Analitico Anonimizzato per Ente Pubblico (Comune di Trento)

## Obiettivo di Dominio
Fornire all'Ente Pubblico (`PUBLIC_ENTITY`, es. Comune di Trento / Azienda per il Turismo) e agli Amministratori (`ADMIN`) un cruscotto di monitoraggio urbano in sola lettura per misurare la rigenerazione dei locali sfitti e la vitalità degli eventi pop-up sul territorio comunale (`RF-12`, `UC-09`, `US-06`, `MU-Fig.4`), nel pieno rispetto della privacy (`RNF-05` GDPR: nessuna esposizione di dati personali o finanziari nominativi).

## Perimetro D1 V1.6
- **Incluso:** numero locali riattivati e tasso/indice di occupazione nel periodo selezionato (`AC-US06-01`), densità geografica dei pop-up e locali attivi per quartiere/via (`AC-US06-03`), andamento temporale delle attivazioni/prenotazioni confermate (`AC-US06-04`), esportazione CSV/JSON anonimizzata (`AC-US06-05`).
- **Escluso:** `RF-07` (Gamification / check-in QR / badge) e relative heatmap di check-in (`AC-US06-02`).
