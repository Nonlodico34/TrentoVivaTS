# AGENTS_METHOD.md

Regole operative per agenti AI che lavorano su questo repository.

## Workflow Esecutivo (PowerShell 7)
- Fornire **blocchi di codice PowerShell 7 (`pwsh`)** auto-contenuti per ogni step (ricognizione, modifica, verifica).
- **Cattura reale dell'output (`Tee-Object` + Clipboard):**
  - Ogni blocco deve inizializzare `$log = [System.Collections.Generic.List[string]]::new()` e incanalare l'output dei comandi reali tramite `2>&1 | Tee-Object -Variable cmdOut`, aggiungendo poi `$cmdOut` a `$log` (oppure `Tee-Object -Variable log` per singoli step), così sia lo stdout sia lo stderr compaiono in diretta in console e finiscono integralmente negli appunti tramite `$log -join "`n" | Set-Clipboard` nel blocco `finally`.
  - Evitare di nascondere l'output dei processi esterni dietro wrapper silenziosi: l'output grezzo di build/test/lint deve essere visibile in console e incluso negli appunti.
- Non usare mai `exit` nei blocchi incollabili (chiude il terminale integrato); usare blocchi `try/catch/finally` o `return`.
- In TypeScript dentro here-string, evitare generici con parentesi angolari annidate (`useRef>`) che possono essere alterati dal copia-incolla web; preferire type assertion (`as Map<string, string>`) o inferenza.
- Quando si scrivono file Markdown (`.md`) da PowerShell dentro una risposta chat, **non inserire mai tripli backtick letterali dentro la here-string** (spezzano il parser dei blocchi di codice nella UI web); usare invece il segnaposto `(((` e sostituirlo a runtime tramite `$raw.Replace('(((', [string]::new([char]96, 3))`.
- **Divieto di here-string annidate (`@'` / `@"`):**
  - **Perché succede:** il lexer di PowerShell non traccia la profondità di annidamento delle here-string e non ammette escape sul terminatore: considera come chiusura del blocco esterno la **prima riga che inizia con `'@` (o `"@`) a colonna 0**. Se si genera uno script (es. un `.ps1`) che contiene a sua volta una here-string interna, il primo `'@` interno chiude prematuramente la here-string esterna; PowerShell esegue quindi le righe successive del file come comandi reali fino al vero `'@` finale, che viene letto come un singolo apice `'` non chiuso, bloccando la console sul prompt interattivo `>>` (richiedendo `Ctrl+C`).
  - **Come evitarlo (ragionamento operativo):**
    1. **Inline single-line (scelta primaria per snippet brevi):** convertire eventuali blocchi multi-riga interni (es. `node -e`) in stringhe compatte su una sola riga (`"const c=require('node:crypto');..."`), eliminando qualsiasi terminatore `'@` / `"@` a inizio riga.
    2. **Segnaposto a runtime (quando servono blocchi multi-riga interni):** sostituire i terminatori interni con segnaposti dedicati (es. `@@'` e `@@"`, analogamente a `(((` per i tripli backtick) e ripristinarli prima della scrittura su disco con `.Replace("@@'", "'@").Replace('@@"', '"@')`.
    3. **Codifica Base64 (per file molto complessi o misti):** codificare il contenuto in UTF-8 Base64 e decodificarlo a runtime tramite `[System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('...'))`.
- **Promemoria contesto:** ogni 3-4 blocchi PowerShell / messaggi scambiati, includere nel blocco di ricognizione la rilettura di `AGENTS.md` e dei documenti pertinenti, per mantenere le regole sempre attive nel contesto.
- Validare sempre le modifiche con i comandi di verifica previsti dal repository.

Esempio:
```pwsh
$log = [System.Collections.Generic.List[string]]::new()
try {
    $root = 'C:\Users\Nonlodico34\Stuff\Coding\MovieShelf'
    Push-Location $root

    $files = @(
        'apps/web/src/routes/Login.tsx',
        'apps/web/src/routes/Activate.tsx'
    )

    $needle = '<LoadingSpinner inline tone="white" label={undefined} className="me-2" />'
    $replacement = '<LoadingSpinner size="sm" inline tone="white" label={undefined} className="me-2" />'

    foreach ($f in $files) {
        $raw = (Get-Content -Path $f -Raw).Replace("`r`n", "`n")
        if ($raw.Contains($needle)) {
            $updated = $raw.Replace($needle, $replacement)
            Set-Content -Path $f -Value $updated -Encoding UTF8 -NoNewline
            "OK: aggiornato $f" | Tee-Object -Variable cmdOut
            $log.AddRange([string[]]$cmdOut)
        } else {
            "SKIP: pattern non trovato in $f" | Tee-Object -Variable cmdOut
            $log.AddRange([string[]]$cmdOut)
        }
    }

    "`n=== GIT DIFF ===" | Tee-Object -Variable cmdOut
    $log.AddRange([string[]]$cmdOut)
    git diff -- $files 2>&1 | Tee-Object -Variable cmdOut
    $log.AddRange([string[]]$cmdOut)

    "`n=== TYPECHECK ===" | Tee-Object -Variable cmdOut
    $log.AddRange([string[]]$cmdOut)
    npm run typecheck 2>&1 | Tee-Object -Variable cmdOut
    $log.AddRange([string[]]$cmdOut)
} catch {
    "ERRORE: $_" | Tee-Object -Variable cmdOut
    $log.AddRange([string[]]$cmdOut)
} finally {
    Pop-Location
    ($log -join "`n") | Set-Clipboard
    Write-Host "`n[Output copiato negli appunti]" -ForegroundColor Green
}
```