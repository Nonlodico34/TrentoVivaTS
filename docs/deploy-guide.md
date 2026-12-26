# Guida al Deploy in Produzione (MongoDB Atlas + Render + GitHub Actions)

Questa guida descrive passo per passo come mettere in produzione **Trento Viva** usando **MongoDB Atlas** (database Replica Set), **Render** (blueprint `render.yaml`) e i **Deploy Hook** collegati a GitHub Actions.

---

## Step 1 — MongoDB Atlas (Database)
1. Apri [MongoDB Atlas](https://cloud.mongodb.com) e crea (o seleziona) un cluster gratuito **M0** (include già un Replica Set nativo).
2. Vai in **Database Access → Add New Database User**, scegli username e password (solo caratteri alfanumerici, così non servono escape nell'URI) e salva.
3. Vai in **Network Access → Add IP Address** e seleziona **Allow Access from Anywhere (`0.0.0.0/0`)** così Render può connettersi al cluster.
4. Vai in **Database → Connect → Drivers**, seleziona Node.js e copia la connection string:
   `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/trentoviva?retryWrites=true&w=majority`

---

## Step 2 — Render (Blueprint `render.yaml`)
1. Apri [Render Dashboard](https://dashboard.render.com) e clicca su **New → Blueprint**.
2. Collega il repository GitHub `Nonlodico34/TrentoVivaTS` e seleziona il branch `main`.
3. Render rileverà automaticamente `render.yaml` creando due servizi:
   - **`trentoviva-backend`** (Web Service Node.js su `backend/`, healthcheck `/health`)
   - **`trentoviva-frontend`** (Static Site su `frontend/`, cartella `dist/`)
4. Compila le variabili d'ambiente richieste (`sync: false`):
   - **Backend:**
     - `MONGODB_URI`: la stringa copiata da MongoDB Atlas
     - `CORS_ORIGIN`: l'URL pubblico dello Static Site frontend (es. `https://trentoviva-frontend.onrender.com`)
     - `GOOGLE_CLIENT_ID`: Client ID Google OAuth (se abilitato)
   - **Frontend:**
     - `VITE_API_BASE_URL`: l'URL pubblico del Web Service backend (es. `https://trentoviva-backend.onrender.com`)
     - `VITE_GOOGLE_CLIENT_ID`: lo stesso Client ID Google OAuth
5. Clicca su **Apply** e attendi il primo deploy dei due servizi.

*(Se al primo giro non conosci ancora gli URL definitivi, metti un placeholder, completa la creazione dei servizi, recupera gli URL reali generati da Render, aggiorna `CORS_ORIGIN` e `VITE_API_BASE_URL` e rilancia il deploy manuale).*

---

## Step 3 — GitHub Secrets (Deploy automatico da `main`)
1. Su Render, per **ciascuno** dei due servizi, vai in **Settings → Deploy Hook** e copia il rispettivo URL.
2. Da terminale PowerShell, salva i due URL come GitHub Secrets su `Nonlodico34/TrentoVivaTS`:

```pwsh
gh secret set RENDER_BACKEND_DEPLOY_HOOK -R Nonlodico34/TrentoVivaTS
gh secret set RENDER_FRONTEND_DEPLOY_HOOK -R Nonlodico34/TrentoVivaTS
```

3. Verifica che siano stati registrati correttamente:

```pwsh
gh secret list -R Nonlodico34/TrentoVivaTS
```

Da questo momento, ogni `push` su `main` con test verdi attiverà automaticamente il deploy su Render tramite il job `deploy` in `.github/workflows/ci.yml`.

---

## Step 4 — Verifica live (`curl`)
Controlla lo stato dell'API e della connessione a MongoDB Atlas:

```pwsh
curl.exe -fsS -i "https://<backend-url>.onrender.com/health"
curl.exe -fsS -o NUL -w "HTTP %{http_code} - %{time_total}s`n" "https://<backend-url>.onrender.com/api/v1/events"
```