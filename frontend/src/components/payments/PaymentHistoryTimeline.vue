<script setup lang="ts">
import type { PaymentTransactionDetail } from "@/types/api.types";
import { formatDateTime } from "@/utils/dateFormatter";
import {
  formatCurrencyEur,
  getPaymentStatusMeta,
  getProviderLabel
} from "@/utils/statusLabels";

withDefaults(
  defineProps<{
    transactions: PaymentTransactionDetail[];
    loading?: boolean;
    compact?: boolean;
    emptyMessage?: string;
  }>(),
  {
    loading: false,
    compact: false,
    emptyMessage: "Nessun tentativo di pagamento registrato per questa prenotazione."
  }
);

function dotColorClass(status: PaymentTransactionDetail["status"]): string {
  switch (status) {
    case "PAID":
      return "tx-dot--success";
    case "FAILED":
      return "tx-dot--danger";
    case "TIMEOUT":
      return "tx-dot--warning";
    case "REFUNDED":
      return "tx-dot--primary";
    default:
      return "tx-dot--neutral";
  }
}
</script>

<template>
  <div class="tx-timeline-wrap" :class="{ 'tx-timeline-wrap--compact': compact }" data-testid="payment-history-timeline">
    <div v-if="loading" class="d-flex align-items-center gap-2 text-secondary small py-2">
      <div class="spinner-border spinner-border-sm text-primary" role="status" />
      <span>Caricamento storico transazioni...</span>
    </div>

    <div v-else-if="transactions.length === 0" class="tx-empty small text-secondary">
      <i class="bi bi-clock-history me-2" aria-hidden="true" />
      {{ emptyMessage }}
    </div>

    <ol v-else class="tx-timeline list-unstyled mb-0">
      <li
        v-for="(tx, index) in transactions"
        :key="tx.id"
        class="tx-item"
        :class="{ 'tx-item--last': index === transactions.length - 1 }"
        data-testid="payment-history-item"
      >
        <span class="tx-dot" :class="dotColorClass(tx.status)" aria-hidden="true">
          <i class="bi" :class="getPaymentStatusMeta(tx.status).icon" />
        </span>

        <div class="tx-body">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div class="d-flex flex-wrap align-items-center gap-2">
              <span class="tv-meta-tag" :class="getPaymentStatusMeta(tx.status).tagClass">
                {{ getPaymentStatusMeta(tx.status).label }}
              </span>
              <span class="small fw-semibold text-dark">
                {{ formatCurrencyEur(tx.fees.totalChargedToCreatorEur) }}
              </span>
              <span v-if="!compact" class="small text-secondary">
                {{ getProviderLabel(tx.provider) }}
              </span>
            </div>
            <time class="small text-secondary">
              {{ formatDateTime(tx.processedAt || tx.createdAt) }}
            </time>
          </div>

          <div v-if="tx.receiptId" class="small mt-1 d-flex flex-wrap align-items-center gap-2">
            <span class="text-secondary">Ricevuta:</span>
            <code class="tx-code">{{ tx.receiptId }}</code>
          </div>

          <div v-if="tx.failureReason" class="small tx-reason mt-1">
            <i class="bi bi-info-circle me-1" aria-hidden="true" />
            {{ tx.failureReason }}
          </div>
        </div>
      </li>
    </ol>
  </div>
</template>

<style scoped lang="scss">
.tx-empty {
  padding: 0.75rem 0.9rem;
  border-radius: 10px;
  background-color: #f4f7f7;
  border: 1px dashed #cdd6d6;
}

.tx-timeline {
  display: flex;
  flex-direction: column;
}

.tx-item {
  position: relative;
  display: grid;
  grid-template-columns: 28px 1fr;
  gap: 0.75rem;
  padding-bottom: 0.9rem;

  &::before {
    content: "";
    position: absolute;
    left: 13px;
    top: 28px;
    bottom: 0;
    width: 2px;
    background-color: #dce4e4;
  }

  &--last {
    padding-bottom: 0;

    &::before {
      display: none;
    }
  }
}

.tx-dot {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.82rem;
  z-index: 1;
  border: 2px solid #ffffff;
  box-shadow: 0 1px 4px rgba(30, 36, 36, 0.1);

  &--success {
    background-color: rgba(35, 107, 67, 0.14);
    color: #236B43;
  }

  &--danger {
    background-color: rgba(180, 35, 24, 0.12);
    color: #B42318;
  }

  &--warning {
    background-color: rgba(154, 103, 0, 0.14);
    color: #9A6700;
  }

  &--primary {
    background-color: rgba(59, 102, 102, 0.15);
    color: #2C4E4E;
  }

  &--neutral {
    background-color: #e9eeee;
    color: #435050;
  }
}

.tx-body {
  padding: 0.6rem 0.8rem;
  border-radius: 10px;
  background-color: #f8fafa;
  border: 1px solid #e1e8e8;
}

.tx-timeline-wrap--compact .tx-body {
  padding: 0.45rem 0.65rem;
}

.tx-code {
  padding: 1px 6px;
  border-radius: 5px;
  background-color: #eef2f2;
  color: #2C4E4E;
  font-size: 0.78rem;
}

.tx-reason {
  color: #5b6666;
}
</style>
