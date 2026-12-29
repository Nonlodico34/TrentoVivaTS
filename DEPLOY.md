# Guida al Deploy & Operazioni da Terminale — Trento Viva

Documento di riferimento per l'architettura di produzione di **Trento Viva** (`Nonlodico34/TrentoVivaTS`), le variabili d'ambiente, la pipeline CI/CD e i comandi PowerShell 7 (`pwsh`) per gestire e verificare tutto da terminale.

> **Sicurezza:** non inserire mai chiavi API, token o password in questo file o in Git. Le credenziali operative locali vanno tenute esclusivamente in `.env.deploy.local` (già incluso in `.gitignore`).

---

## 1. Architettura di Produzione

| Componente | Servizio | Branch | Auto-Deploy | ID / URL |
| --- | --- | --- | --- | --- |
| **Frontend** | Render Static Site (`frontend/dist`) | `main` | `yes` | `https://trentoviva-frontend.onrender.com` (`srv-dco493sipgvc73e8lmi0`) |
| **Backend** | Render Web Service (`backend/`) | `main` | `yes` | `https://trentoviva-backend.onrender.com` (`srv-dco493sipgvc73e8lmig`) |
| **Database** | MongoDB Atlas (Cluster M0, Replica Set) | — | — | Configurato via `MONGODB_URI` su Render e `.env.deploy.local` |
| **Blueprint** | `render.yaml` nella root del repo | `main` | — | Definisce i due servizi Render |

- **Healthcheck Backend:** `GET https://trentoviva-backend.onrender.com/health`
- **Risposta attesa:** HTTP `200 OK` con JSON contenente `"status":"ok"` e `"database":"connected"`.
- **Nota sul piano gratuito Render:** se il backend era in sleep, la prima richiesta può richiedere fino a ~60 secondi.

---

## 2. Come Funziona la Pubblicazione (Push → Produzione)

1. **GitHub Actions (`.github/workflows/ci.yml`):**
   - Si attiva su `push` e `pull_request` verso `main` e `develop`.
   - Esegue in parallelo `backend-verify` (build TypeScript, ESLint, test Jest su Replica Set in-memory) e `frontend-verify` (typecheck `vue-tsc`, build Vite).
   - Il job finale `deploy` chiama i Deploy Hook (`RENDER_BACKEND_DEPLOY_HOOK`, `RENDER_FRONTEND_DEPLOY_HOOK`) se configurati come GitHub Secrets; se assenti, esegue uno skip senza errori.
2. **Auto-Deploy nativo Render (`autoDeploy: yes`):**
   - Sia `trentoviva-backend` sia `trentoviva-frontend` sono collegati direttamente al branch `main` con `autoDeploy: yes`.
   - Ogni `git push origin main` avvia automaticamente il rebuild e la pubblicazione su Render, anche senza Deploy Hook su GitHub.

---

## 3. Variabili d'Ambiente

### 3.1 Backend (`trentoviva-backend` su Render)
- `NODE_ENV`: `production`
- `MONGODB_URI`: stringa di connessione `mongodb+srv://...` di MongoDB Atlas (assicurati che includa il nome del database `/trentoviva?retryWrites=true&w=majority`, altrimenti il driver punta di default a `test`)
- `CORS_ORIGIN`: `https://trentoviva-frontend.onrender.com` (se servono più origini, separarle con virgola)
- `JWT_SECRET`: chiave segreta JWT di produzione (minimo 32 caratteri)
- `JWT_EXPIRES_IN`: durata del token (es. `1d`)
- `GOOGLE_CLIENT_ID`: Client ID OAuth Google
- `FRONTEND_URL`: URL pubblico del frontend per i redirect di Stripe Checkout (es. `https://trentoviva-frontend.onrender.com`)
- `STRIPE_SECRET_KEY`: chiave segreta Stripe (`sk_test_...` in Test Mode)
- `STRIPE_PUBLISHABLE_KEY`: chiave pubblicabile Stripe (`pk_test_...` in Test Mode, esposta via `GET /api/v1/payments/config`)
- `STRIPE_WEBHOOK_SECRET`: signing secret del webhook Stripe (`whsec_...`) generato dalla Dashboard Stripe per Render

### 3.2 Frontend (`trentoviva-frontend` su Render)
- `VITE_API_BASE_URL`: URL pubblico del backend (es. `https://trentoviva-backend.onrender.com`)
- `VITE_CARTO_API_KEY`: chiave API mappe Carto
- `VITE_GOOGLE_CLIENT_ID`: stesso Client ID OAuth Google del backend
- *(Nota Stripe)*: nessuna chiave Stripe va aggiunta al frontend; `BookingCheckoutPage.vue` legge `stripeEnabled` e `publishableKey` da `GET /api/v1/payments/config` (conformità **RNF-07**).

### 3.3 Configurazione Webhook Stripe (Render & Locale)

#### Produzione su Render (Test Mode)
1. Apri la **Stripe Dashboard** (interruttore **Test mode** attivo) → **Developers → Webhooks → Add endpoint**.
2. Imposta l'URL pubblico del backend:
   `https://trentoviva-backend.onrender.com/api/v1/payments/webhook`
3. Seleziona gli eventi:
   - `checkout.session.completed`
   - `checkout.session.expired`
   - `checkout.session.async_payment_failed`
4. Copia il **Signing secret** (`whsec_...`) e salvalo come `STRIPE_WEBHOOK_SECRET` su `trentoviva-backend` (insieme a `FRONTEND_URL`, `STRIPE_SECRET_KEY` e `STRIPE_PUBLISHABLE_KEY`), quindi rilancia il deploy del backend.

#### Sviluppo locale (`npm run dev`, senza port forwarding)
1. Esegui una volta `stripe login` dal terminale per collegare la **Stripe CLI** al tuo account Test Mode.
2. Inserisci `STRIPE_SECRET_KEY=sk_test_...`, `STRIPE_PUBLISHABLE_KEY=pk_test_...` e `FRONTEND_URL=http://localhost:5173` in `backend/.env`.
3. Avvia `npm run dev` dalla root: `scripts/dev.mjs` lancerà automaticamente `stripe listen --forward-to http://localhost:3000/api/v1/payments/webhook` e inietterà il `STRIPE_WEBHOOK_SECRET` efimero al backend. Usa `npm run dev -- --no-stripe` per disabilitare il listener locale.

### 3.4 File `.env.deploy.local` (solo locale, non tracciato)
Usato dagli script da terminale per leggere credenziali senza scriverle nei comandi:
- `RENDER_API_KEY`
- `RENDER_BACKEND_ID`
- `RENDER_FRONTEND_ID`
- `MONGODB_USERNAME`
- `MONGODB_PASSWORD`
- `MONGODB_URI`

---

## 4. Verifiche Rapide da Terminale (`pwsh`)

### 4.1 Check Frontend, Backend Health e Header CORS
```pwsh
$feUrl = "https://trentoviva-frontend.onrender.com"
$beUrl = "https://trentoviva-backend.onrender.com"

Write-Host "=== FRONTEND ===" -ForegroundColor Cyan
curl.exe -sS -o NUL -w "HTTP %{http_code} (%{time_total}s)`n" -L "$feUrl/"

Write-Host "`n=== BACKEND /health + CORS ===" -ForegroundColor Cyan
curl.exe -sS -i --max-time 90 -H "Origin: $feUrl" "$beUrl/health"
```

Verifica nell'output:
- HTTP `200 OK`
- `access-control-allow-origin: https://trentoviva-frontend.onrender.com`
- `"database":"connected"`

### 4.2 Stato Servizi Render, Ultimi Deploy e Nomi Variabili (via API)
```pwsh
$deployEnv = @{}
Get-Content ".env.deploy.local" -Encoding utf8 | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line -match "^([A-Z0-9_]+)=(.*)$") {
        $deployEnv[$Matches[1]] = $Matches[2].Trim('"').Trim("'")
    }
}

$headers = @{
    Authorization = "Bearer $($deployEnv['RENDER_API_KEY'])"
    Accept        = "application/json"
}

foreach ($key in @("RENDER_BACKEND_ID", "RENDER_FRONTEND_ID")) {
    $svcId = $deployEnv[$key]
    Write-Host "`n=== $key ($svcId) ===" -ForegroundColor Cyan
    $svc = Invoke-RestMethod -Uri "https://api.render.com/v1/services/$svcId" -Headers $headers -Method Get
    [pscustomobject]@{
        name       = $svc.name
        type       = $svc.type
        branch     = $svc.branch
        autoDeploy = $svc.autoDeploy
        url        = $svc.serviceDetails.url
        suspended  = $svc.suspended
    } | Format-List

    $deploys = Invoke-RestMethod -Uri "https://api.render.com/v1/services/$svcId/deploys?limit=2" -Headers $headers -Method Get
    foreach ($d in $deploys) {
        $dep = $d.deploy
        "$($dep.createdAt) | $($dep.status) | $($dep.commit.id.Substring(0,7)) | $($dep.commit.message)"
    }

    $envVars = Invoke-RestMethod -Uri "https://api.render.com/v1/services/$svcId/env-vars" -Headers $headers -Method Get
    "ENV: " + (($envVars | ForEach-Object { $_.envVar.key } | Sort-Object) -join ", ")
}
```

### 4.3 Avvio Manuale di un Deploy su Render (via API)
Utile dopo aver modificato una variabile d'ambiente su Render senza fare un nuovo push:
```pwsh
$deployEnv = @{}
Get-Content ".env.deploy.local" -Encoding utf8 | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line -match "^([A-Z0-9_]+)=(.*)$") {
        $deployEnv[$Matches[1]] = $Matches[2].Trim('"').Trim("'")
    }
}

$headers = @{
    Authorization = "Bearer $($deployEnv['RENDER_API_KEY'])"
    Accept        = "application/json"
    "Content-Type" = "application/json"
}

foreach ($key in @("RENDER_BACKEND_ID", "RENDER_FRONTEND_ID")) {
    $svcId = $deployEnv[$key]
    $res = Invoke-RestMethod -Uri "https://api.render.com/v1/services/$svcId/deploys" -Headers $headers -Method Post -Body "{}"
    Write-Host "Deploy avviato per $key -> $($res.id) ($($res.status))" -ForegroundColor Green
}
```

---

## 5. MongoDB Atlas da Terminale (`mongosh`)

Per ispezionare database e collezioni su Atlas usando `.env.deploy.local` (senza stampare password):
```pwsh
$deployEnv = @{}
Get-Content ".env.deploy.local" -Encoding utf8 | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line -match "^([A-Z0-9_]+)=(.*)$") {
        $deployEnv[$Matches[1]] = $Matches[2].Trim('"').Trim("'")
    }
}

mongosh $deployEnv['MONGODB_URI'] --quiet --eval "printjson(db.adminCommand({ listDatabases: 1 }).databases.map(d => d.name))"
```

- In **MongoDB Atlas → Network Access** deve essere consentito l'accesso dagli IP di Render (oppure `0.0.0.0/0`).
- In **MongoDB Atlas → Database Access** usare password alfanumeriche per evitare problemi di URL-encoding in `MONGODB_URI`.

---

## 6. Gestione GitHub Actions & Secrets (Opzionale)

Se vuoi far gestire il trigger del deploy a GitHub Actions solo dopo che la CI è verde (disattivando eventualmente `autoDeploy` su Render):
```pwsh
# Elenca i secret presenti
gh secret list -R Nonlodico34/TrentoVivaTS

# Registra i Deploy Hook (da Render: Servizio -> Settings -> Deploy Hook)
gh secret set RENDER_BACKEND_DEPLOY_HOOK -R Nonlodico34/TrentoVivaTS
gh secret set RENDER_FRONTEND_DEPLOY_HOOK -R Nonlodico34/TrentoVivaTS
```

---

## 7. Checklist di Rilascio Standard

1. Verifica locale dalla root del repository:
```pwsh
npm run lint
npm run build
npm test
```
2. Commit e push su `main`:
```pwsh
git status -s
git --no-pager push origin main
```
3. Attendi che la pipeline GitHub Actions e i due deploy su Render passino a `live`.
4. Esegui il check rapido di sezione **4.1** per confermare `200 OK`, `CORS` e `"database":"connected"`.

---

## 8. Rotazione Credenziali

In caso di esposizione accidentale di file `.env` o chiavi API:
- **Render:** Account Settings → API Keys → revoca e rigenera `RENDER_API_KEY`.
- **MongoDB Atlas:** Database Access → modifica password dell'utente DB e aggiorna `MONGODB_URI` su Render e in `.env.deploy.local`.
- **Carto / Google OAuth:** rigenera `VITE_CARTO_API_KEY` o il client secret dalla rispettiva console e aggiorna le variabili su Render.
- **Stripe (Test Mode):** ruota `STRIPE_SECRET_KEY` / `STRIPE_PUBLISHABLE_KEY` da **Developers → API keys**, rigenera il signing secret del webhook (`STRIPE_WEBHOOK_SECRET`) su **Developers → Webhooks** e aggiorna le variabili su Render e in `backend/.env`.
