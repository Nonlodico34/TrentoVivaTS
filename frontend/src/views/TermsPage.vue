<script setup lang="ts">
import { RouterLink } from "vue-router";
</script>

<template>
  <div class="container py-4 py-lg-5" style="max-width: 900px" data-testid="terms-page">
    <div class="mb-4">
      <div class="tv-eyebrow mb-1">Documenti legali • MVP</div>
      <h1 class="h2 fw-bold mb-2">Termini e Condizioni e Mandato di Intermediazione</h1>
      <p class="text-secondary mb-0">
        Condizioni generali di utilizzo della piattaforma <strong>Trento Viva</strong> per l'incontro
        tra Proprietari di locali commerciali sfitti e Creatori temporanei (1–30 giorni).
      </p>
    </div>

    <div class="tv-card p-4 p-lg-5 d-flex flex-column gap-4">
      <section>
        <h2 class="h5 fw-bold mb-2">1. Ruolo della piattaforma e mandato di intermediazione</h2>
        <p class="mb-0 text-secondary">
          Trento Viva opera esclusivamente come intermediario tecnologico per facilitare la ricerca,
          la prenotazione temporanea e la gestione documentale tra Locatore (Proprietario) e Conduttore
          (Creatore). La piattaforma non è parte sostanziale del contratto di locazione commerciale
          temporanea, che intercorre direttamente tra le parti indicate nel contratto generato al
          momento della prenotazione.
        </p>
      </section>

      <section>
        <h2 class="h5 fw-bold mb-2">2. Natura transitoria e durata (1–30 giorni)</h2>
        <p class="mb-0 text-secondary">
          Le prenotazioni gestite in piattaforma hanno durata compresa tra 1 e 30 giorni solari
          consecutivi per esigenze transitorie (pop-up store, esposizioni, laboratori o lanci di
          prodotto). Qualora tra le stesse parti venga superata la soglia di 30 giorni cumulativi
          nell'anno solare, il sistema mostra un avviso informativo non bloccante per ricordare gli
          eventuali adempimenti di registrazione del contratto (DPR 131/1986).
        </p>
      </section>

      <section>
        <h2 class="h5 fw-bold mb-2">3. Commissioni (Split-fee) e pagamenti</h2>
        <p class="mb-0 text-secondary">
          Sul canone base concordato la piattaforma applica una commissione di servizio a carico del
          Creatore (maggiorazione +10% sul totale addebitato) e una trattenuta di intermediazione a
          carico del Proprietario (-5% sul canone lordo). I pagamenti sono gestiti tramite gateway
          dedicato; la ricevuta e il prospetto fiscale riepilogativo diventano disponibili solo dopo
          la conferma di avvenuto pagamento.
        </p>
      </section>

      <section>
        <h2 class="h5 fw-bold mb-2">4. Consegna, riconsegna e responsabilità</h2>
        <p class="mb-0 text-secondary">
          Le parti si impegnano a verificare lo stato del locale al check-in e al check-out
          utilizzando il <strong>Verbale di consegna e riconsegna</strong> scaricabile in PDF dalla
          scheda prenotazione. Eventuali requisiti su deposito cauzionale, polizza RC e utenze sono
          riportati nel contratto specifico del locale.
        </p>
      </section>

      <section>
        <h2 class="h5 fw-bold mb-2">5. Cancellazioni e recesso</h2>
        <p class="mb-0 text-secondary">
          Le condizioni di cancellazione e le eventuali penali sono quelle dichiarate dal Proprietario
          nella scheda del locale e riportate nel contratto generato. Il rifiuto del contratto prima
          del pagamento annulla la richiesta senza occupare il calendario.
        </p>
      </section>

      <section class="border-top pt-3 small text-secondary">
        Nota MVP: il presente documento ha valore dimostrativo e strutturale per il prototipo Trento
        Viva. Prima della messa in produzione commerciale è prevista revisione legale definitiva.
        Consulta anche la nostra
        <RouterLink to="/privacy" class="fw-semibold text-decoration-none">Informativa Privacy e DAC7</RouterLink>.
      </section>
    </div>
  </div>
</template>