<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { HttpClientError, httpClient } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import { useToastStore } from "@/stores/toast.store";
import type { BookingDetail, ReviewItem } from "@/types/api.types";

const props = defineProps<{
  booking: BookingDetail;
  counterpartyLabel: string;
}>();

const authStore = useAuthStore();
const reviews = ref<ReviewItem[]>([]);
const isOpen = ref<boolean>(false);
const isEditing = ref<boolean>(false);
const rating = ref<number>(5);
const hoverRating = ref<number>(0);
const comment = ref<string>("");
const selectedTags = ref<string[]>([]);
const submitting = ref<boolean>(false);
const toastStore = useToastStore();
const errorMessage = ref<string | null>(null);
const successMessage = ref<string | null>(null);

watch(errorMessage, (msg) => {
  if (!msg) return;
  toastStore.error(msg);
  errorMessage.value = null;
});

watch(successMessage, (msg) => {
  if (!msg) return;
  toastStore.success(msg);
  successMessage.value = null;
});

const RATING_LABELS: Record<number, string> = {
  1: "Critico",
  2: "Migliorabile",
  3: "Adeguato",
  4: "Molto buono",
  5: "Eccellente"
};

const isCreator = computed<boolean>(() => props.booking.creatorId === authStore.user?.id);

const availableTags = computed<string[]>(() =>
  isCreator.value
    ? ["Fedele alle foto", "Posizione strategica", "Spazio curato", "Host disponibile", "Ottimo passaggio"]
    : ["Comunicazione chiara", "Puntuale", "Locale in ordine", "Rispettoso degli accordi"]
);

const isConcluded = computed<boolean>(() => {
  if (props.booking.status === "COMPLETED") return true;
  if (props.booking.status === "CONFIRMED" || props.booking.status === "ACTIVE") {
    const todayIso = new Date().toISOString().slice(0, 10);
    return props.booking.endDate < todayIso;
  }
  return false;
});

const myReview = computed<ReviewItem | undefined>(() =>
  reviews.value.find((r) => r.authorId === authStore.user?.id)
);

const counterpartyReview = computed<ReviewItem | undefined>(() =>
  reviews.value.find((r) => r.authorId !== authStore.user?.id)
);

const commentRequired = computed<boolean>(() => rating.value <= 2);

function toggleTag(tag: string): void {
  if (selectedTags.value.includes(tag)) {
    selectedTags.value = selectedTags.value.filter((t) => t !== tag);
  } else if (selectedTags.value.length < 6) {
    selectedTags.value = [...selectedTags.value, tag];
  }
}

function startEdit(): void {
  if (!myReview.value) return;
  rating.value = myReview.value.rating;
  comment.value = myReview.value.comment ?? "";
  selectedTags.value = [...(myReview.value.tags ?? [])];
  isEditing.value = true;
  isOpen.value = true;
  errorMessage.value = null;
  successMessage.value = null;
}

async function loadReviews(): Promise<void> {
  if (!isConcluded.value) return;
  try {
    const res = await httpClient.get<{ data: ReviewItem[] }>(`/api/v1/bookings/${props.booking.id}/reviews`);
    reviews.value = res.data;
  } catch {
    reviews.value = [];
  }
}

async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  if (commentRequired.value && comment.value.trim().length < 2) {
    errorMessage.value = "Per valutazioni da 1 o 2 stelle aggiungi un breve commento.";
    return;
  }
  submitting.value = true;
  errorMessage.value = null;
  successMessage.value = null;
  try {
    const payload = {
      rating: rating.value,
      comment: comment.value.trim(),
      tags: selectedTags.value
    };
    if (isEditing.value && myReview.value) {
      const updated = await httpClient.patch<ReviewItem>(
        `/api/v1/bookings/${props.booking.id}/reviews/${myReview.value.id}`,
        payload
      );
      reviews.value = reviews.value.map((r) => (r.id === updated.id ? updated : r));
      successMessage.value = "Recensione aggiornata.";
    } else {
      const created = await httpClient.post<ReviewItem>(
        `/api/v1/bookings/${props.booking.id}/reviews`,
        payload
      );
      reviews.value = [created, ...reviews.value];
      successMessage.value = created.isPublished
        ? "Recensione pubblicata! Entrambe le valutazioni sono ora visibili."
        : "Recensione salvata. Sarà pubblica appena risponde anche la controparte (o dopo 14 giorni).";
    }
    isOpen.value = false;
    isEditing.value = false;
    await loadReviews();
  } catch (err) {
    errorMessage.value =
      err instanceof HttpClientError ? err.message : "Impossibile salvare la recensione.";
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadReviews();
});
</script>

<template>
  <div v-if="isConcluded" class="mt-3 pt-3 border-top" data-testid="booking-review-panel">
    <div class="row g-2">
      <!-- La tua valutazione -->
      <div class="col-12 col-md-6">
        <div class="p-2 px-3 rounded-3 bg-light border h-100 d-flex flex-column justify-content-between gap-2">
          <div v-if="myReview" class="small">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <span class="fw-semibold text-success">La tua valutazione</span>
              <span class="fw-semibold">
                <i v-for="s in 5" :key="s" class="bi me-1" :class="s <= myReview.rating ? 'bi-star-fill text-warning' : 'bi-star text-secondary'" />
              </span>
            </div>
            <div v-if="myReview.tags?.length" class="d-flex flex-wrap gap-1 mb-1">
              <span v-for="t in myReview.tags" :key="t" class="badge bg-primary-subtle text-primary fw-normal">{{ t }}</span>
            </div>
            <p v-if="myReview.comment" class="mb-1 text-dark">"{{ myReview.comment }}"</p>
            <div class="d-flex justify-content-between align-items-center">
              <span class="text-secondary" style="font-size: 0.75rem">
                {{ myReview.isPublished ? "Pubblicata" : "In attesa della controparte" }}
              </span>
              <button
                v-if="!myReview.isPublished"
                type="button"
                class="btn btn-link btn-sm p-0 text-decoration-none"
                @click="startEdit"
              >
                Modifica
              </button>
            </div>
          </div>
          <div v-else class="d-flex justify-content-between align-items-center gap-2">
            <span class="small text-secondary">
              Valuta {{ counterpartyLabel }} (10 secondi).
            </span>
            <button
              type="button"
              class="btn btn-sm btn-outline-primary flex-shrink-0"
              data-testid="open-review-form-btn"
              @click="isOpen = !isOpen"
            >
              <i class="bi bi-star me-1" /> {{ isOpen ? "Chiudi" : "Lascia recensione" }}
            </button>
          </div>
        </div>
      </div>

      <!-- Valutazione ricevuta -->
      <div class="col-12 col-md-6">
        <div class="p-2 px-3 rounded-3 bg-light border h-100 small">
          <template v-if="counterpartyReview">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <span class="fw-semibold text-primary">Valutazione ricevuta</span>
              <span>
                <i v-for="s in 5" :key="s" class="bi me-1" :class="s <= counterpartyReview.rating ? 'bi-star-fill text-warning' : 'bi-star text-secondary'" />
              </span>
            </div>
            <div v-if="counterpartyReview.tags?.length" class="d-flex flex-wrap gap-1 mb-1">
              <span v-for="t in counterpartyReview.tags" :key="t" class="badge bg-success-subtle text-success fw-normal">{{ t }}</span>
            </div>
            <p v-if="counterpartyReview.comment" class="mb-0 text-dark">"{{ counterpartyReview.comment }}"</p>
            <p v-else class="mb-0 text-secondary fst-italic">Nessun commento aggiuntivo.</p>
          </template>
          <div v-else class="text-secondary d-flex align-items-center h-100">
            <i class="bi bi-eye-slash me-2" />
            <span>
              {{ myReview ? "Visibile appena anche la controparte invia la sua valutazione (o dopo 14 giorni)." : "Invia la tua recensione per sbloccare quella ricevuta." }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <form v-if="isOpen && (!myReview || isEditing)" class="bg-white rounded-3 p-3 mt-2 border shadow-sm" @submit.prevent="handleSubmit">
      <div class="mb-2 d-flex flex-wrap align-items-center gap-2">
        <span class="small fw-semibold me-1">Voto:</span>
        <button
          v-for="star in 5"
          :key="star"
          type="button"
          class="btn btn-link p-0 fs-4 text-decoration-none"
          :aria-label="`${star} stelle - ${RATING_LABELS[star]}`"
          @mouseenter="hoverRating = star"
          @mouseleave="hoverRating = 0"
          @click="rating = star"
        >
          <i class="bi" :class="star <= (hoverRating || rating) ? 'bi-star-fill text-warning' : 'bi-star text-secondary'" />
        </button>
        <span class="small text-secondary ms-1">{{ RATING_LABELS[hoverRating || rating] }}</span>
      </div>

      <div class="mb-2">
        <div class="small fw-semibold mb-1">Cosa ha colpito di più? <span class="text-secondary fw-normal">(opzionale)</span></div>
        <div class="d-flex flex-wrap gap-1">
          <button
            v-for="tag in availableTags"
            :key="tag"
            type="button"
            class="btn btn-sm rounded-pill"
            :class="selectedTags.includes(tag) ? 'btn-primary' : 'btn-outline-secondary'"
            @click="toggleTag(tag)"
          >
            {{ tag }}
          </button>
        </div>
      </div>

      <div class="mb-2">
        <label class="form-label small fw-semibold mb-1">
          Commento {{ commentRequired ? "(obbligatorio per 1–2 stelle)" : "(opzionale)" }}
        </label>
        <textarea
          v-model="comment"
          rows="2"
          class="form-control form-control-sm"
          placeholder="Condividi com'è andata l'esperienza..."
          :required="commentRequired"
          maxlength="1000"
        />
        <div class="text-end text-secondary" style="font-size: 0.72rem">{{ comment.length }}/1000</div>
      </div>

      <div class="d-flex justify-content-end gap-2">
        <button type="button" class="btn btn-sm btn-light border" @click="isOpen = false; isEditing = false">
          Annulla
        </button>
        <button type="submit" class="btn btn-sm btn-primary" :disabled="submitting">
          {{ isEditing ? "Salva modifiche" : "Invia recensione" }}
        </button>
      </div>
    </form>
  </div>
</template>
