# Verifica CI/CD, Environment e Deploy (PowerShell + `gh` CLI + `curl`)

Questa guida descrive come controllare lo stato dei test su GitHub Actions, la configurazione di environment/secret e il corretto funzionamento del deploy in produzione usando esclusivamente PowerShell 7, GitHub CLI (`gh`) e `curl`.

## 1. Verifica account `gh` CLI
Prima di interrogare il repository, verificare che la sessione attiva appartenga a `nonlodico34`:

```pwsh
gh auth status
```

## 2. Verifica esecuzione test su GitHub Actions
Elencare gli ultimi run della workflow CI/CD e ispezionare l'esito del più recente:

```pwsh
gh run list -R Nonlodico34/TrentoVivaTS --limit 5
gh run view -R Nonlodico34/TrentoVivaTS <RUN_ID>
# Solo in caso di errore:
gh run view -R Nonlodico34/TrentoVivaTS <RUN_ID> --log-failed
```

Per attendere il completamento di un run in corso:

```pwsh
gh run watch <RUN_ID> -R Nonlodico34/TrentoVivaTS --exit-status
```

## 3. Verifica Environment, Secrets e Variables su GitHub
Controllare che i Deploy Hook di Render siano presenti (i valori restano cifrati, viene mostrato solo il nome e la data):

```pwsh
gh secret list -R Nonlodico34/TrentoVivaTS
gh variable list -R Nonlodico34/TrentoVivaTS
```

Secret attesi per il job `deploy` in `.github/workflows/ci.yml`:
- `RENDER_BACKEND_DEPLOY_HOOK`
- `RENDER_FRONTEND_DEPLOY_HOOK`

## 4. Verifica deploy e healthcheck (`curl`)
Una volta ottenuto l'URL del Web Service su Render, verificare lo stato dell'API e del database MongoDB Atlas:

```pwsh
curl.exe -fsS -i "https://<backend-url>.onrender.com/health"
curl.exe -fsS -o NUL -w "HTTP %{http_code} - %{time_total}s`n" "https://<backend-url>.onrender.com/api/v1/events"
```

Per attivare manualmente un deploy su Render via webhook (se necessario):

```pwsh
curl.exe -fsS -X POST "<RENDER_DEPLOY_HOOK_URL>"
```