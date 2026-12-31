<script setup lang="ts">
import { RouterLink } from "vue-router";
</script>

<template>
  <div class="container py-4 py-lg-5" style="max-width: 900px" data-testid="privacy-page">
    <div class="mb-4">
      <div class="tv-eyebrow mb-1">Protezione dati personali • GDPR & DAC7</div>
      <h1 class="h2 fw-bold mb-2">Informativa Privacy</h1>
      <p class="text-secondary mb-0">
        Informativa ai sensi degli artt. 13 e 14 del Regolamento (UE) 2016/679 (GDPR) sul trattamento
        dei dati personali raccolti tramite la piattaforma <strong>Trento Viva</strong>.
      </p>
    </div>

    <div class="tv-card p-4 p-lg-5 d-flex flex-column gap-4">
      <section>
        <h2 class="h5 fw-bold mb-2">1. Dati trattati e principi di minimizzazione</h2>
        <p class="mb-0 text-secondary">
          Raccogliamo esclusivamente i dati necessari all'erogazione del servizio: dati account
          (nome, e-mail, organizzazione, ruoli), dati operativi delle prenotazioni e metadati tecnici
          di firma elettronica (timestamp UTC, indirizzo IP, ID utente e hash SHA-256 del contratto).
          Le schede pubbliche espongono solo informazioni essenziali (Privacy by Design).
        </p>
      </section>

      <section>
        <h2 class="h5 fw-bold mb-2">2. Finalità e basi giuridiche</h2>
        <ul class="text-secondary mb-0 d-flex flex-column gap-1">
          <li><strong>Esecuzione del contratto (art. 6.1.b GDPR):</strong> gestione account, prenotazioni, contratti e ricevute.</li>
          <li><strong>Obbligo legale e fiscale (art. 6.1.c GDPR):</strong> conservazione documentale e adempimenti normativi, incluso DAC7.</li>
          <li><strong>Legittimo interesse (art. 6.1.f GDPR):</strong> sicurezza della piattaforma, prevenzione abusi e integrità dei log.</li>
        </ul>
      </section>

      <section class="p-3 rounded-3 bg-light border">
        <h2 class="h5 fw-bold mb-2">3. Sezione dedicata DAC7 (Direttiva UE 2021/514)</h2>
        <p class="text-secondary mb-2">
          In qualità di piattaforma digitale che intermedia locazioni commerciali temporanee, Trento
          Viva raccoglie i dati fiscali minimi richiesti per la rendicontazione periodica prevista
          dalla normativa europea <strong>DAC7</strong> (recepita in Italia con D.Lgs. 32/2023):
        </p>
        <ul class="text-secondary mb-0 d-flex flex-column gap-1">
          <li>Codice Fiscale e/o Partita IVA (validati formalmente);</li>
          <li>Indirizzo fiscale e Paese di residenza fiscale (codice ISO-2);</li>
          <li>IBAN del conto di accredito (salvato con visibilità riservata <code>select: false</code>, mai esposto nel contratto condiviso né nei profili pubblici).</li>
        </ul>
      </section>

      <section>
        <h2 class="h5 fw-bold mb-2">4. Conservazione e diritti dell'interessato</h2>
        <p class="mb-2 text-secondary">
          I dati fiscali e contrattuali sono conservati per il tempo previsto dalle norme civili e
          tributarie (fino a 10 anni, art. 2220 c.c. e Direttiva DAC7). In ogni momento puoi esercitare
          i diritti di accesso, rettifica, cancellazione/anonimizzazione, limitazione e portabilità
          tramite le impostazioni del tuo account.
        </p>
        <p class="mb-0 text-secondary">
          <strong>Anonimizzazione account e archivio fiscale protetto:</strong> in caso di richiesta di
          eliminazione account (diritto all'oblio), il profilo pubblico e i dati identificativi
          (email, nome, telefono, avatar, preferenze) vengono rimossi e anonimizzati immediatamente.
          Gli eventuali dati fiscali e l'IBAN richiesti da obblighi di legge sono invece trasferiti in
          un archivio fiscale separato e ad accesso riservato, scollegato dal profilo pubblico e
          conservato esclusivamente fino alla scadenza del termine legale di 10 anni.
        </p>
      </section>

      <section class="border-top pt-3 small text-secondary">
        Nota MVP: questa informativa rappresenta la struttura di riferimento per il prototipo Trento
        Viva. Vedi anche i
        <RouterLink to="/termini" class="fw-semibold text-decoration-none">Termini e Condizioni</RouterLink>.
      </section>
    </div>
  </div>
</template>