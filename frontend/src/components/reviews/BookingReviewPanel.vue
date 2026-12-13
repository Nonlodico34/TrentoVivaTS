<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { HttpClientError, httpClient } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import type { BookingDetail, ReviewItem } from "@/types/api.types";

const props = defineProps<{
  booking: BookingDetail;
  counterpartyLabel: string;
}>();

const authStore = useAuthStore();
const reviews = ref<ReviewItem[]>([]);
const isOpen = ref<boolean>(false);
const rating = ref<number>(5);
const comment = ref<string>("");
const submitting = ref<boolean>(false);
const errorMessage = ref<string | null>(null);
const successMessage = ref<string | null>(null);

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
  if (submitting.value || comment.value.trim().length < 2) return;
  submitting.value = true;
  errorMessage.value = null;
  successMessage.value = null;
  try {
    const created = await httpClient.post<ReviewItem>(`/api/v1/bookings/${props.booking.id}/reviews`, {
      rating: rating.value,
      comment: comment.value.trim()
    });
    reviews.value = [created, ...reviews.value];
    comment.value = "";
    isOpen.value = false;
    successMessage.value = "Recensione reciproca pubblicata con successo.";
  } catch (err) {
    errorMessage.value =
      err instanceof HttpClientError ? err.message : "Impossibile inviare la recensione.";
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
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
      <div class="small">
        <span v-if="myReview" class="text-success fw-semibold">
          <i class="bi bi-star-fill text-warning me-1" />
          Hai valutato {{ counterpartyLabel }}: {{ myReview.rating }}/5 — "{{ myReview.comment }}"
        </span>
        <span v-else class="text-secondary">
          Prenotazione conclusa: lascia una recensione reciproca per {{ counterpartyLabel }}.
        </span>
      </div>

      <button
        v-if="!myReview"
        type="button"
        class="btn btn-sm btn-outline-primary"
        data-testid="open-review-form-btn"
        @click="isOpen = !isOpen"
      >
        <i class="bi bi-star me-1" /> {{ isOpen ? "Chiudi" : "Lascia recensione" }}
      </button>
    </div>

    <div v-if="successMessage" class="alert alert-success py-1 px-2 small mt-2 mb-0">
      {{ successMessage }}
    </div>
    <div v-if="errorMessage" class="alert alert-danger py-1 px-2 small mt-2 mb-0">
      {{ errorMessage }}
    </div>

    <form v-if="isOpen && !myReview" class="bg-light rounded-3 p-3 mt-2 border" @submit.prevent="handleSubmit">
      <div class="row g-2 align-items-end">
        <div class="col-12 col-sm-3">
          <label class="form-label small fw-semibold mb-1">Valutazione (1-5)</label>
          <select v-model.number="rating" class="form-select form-select-sm">
            <option :value="5">5 ★ - Eccellente</option>
            <option :value="4">4 ★ - Molto buono</option>
            <option :value="3">3 ★ - Adeguato</option>
            <option :value="2">2 ★ - Migliorabile</option>
            <option :value="1">1 ★ - Critico</option>
          </select>
        </div>
        <div class="col-12 col-sm-7">
          <label class="form-label small fw-semibold mb-1">Commento pubblico</label>
          <input
            v-model="comment"
            type="text"
            class="form-control form-control-sm"
            placeholder="Condividi la tua esperienza..."
            required
            minlength="2"
            maxlength="1000"
          />
        </div>
        <div class="col-12 col-sm-2 d-grid">
          <button type="submit" class="btn btn-sm btn-primary" :disabled="submitting">
            Invia
          </button>
        </div>
      </div>
    </form>
  </div>
</template>
