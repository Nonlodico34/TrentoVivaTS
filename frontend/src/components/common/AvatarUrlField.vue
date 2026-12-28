<script setup lang="ts">
import { computed, ref } from "vue";
import UserAvatar from "@/components/common/UserAvatar.vue";
import type { AvatarPreviewStatus } from "@/utils/avatar";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    inputId: string;
    name?: string | null;
    label?: string;
    placeholder?: string;
    hint?: string;
    testId?: string;
  }>(),
  {
    name: "",
    label: "URL Avatar",
    placeholder: "https://...",
    hint: "",
    testId: ""
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const previewStatus = ref<AvatarPreviewStatus>("empty");
const hasValue = computed<boolean>(() => props.modelValue.trim().length > 0);
const isInvalidUrl = computed<boolean>(() => previewStatus.value === "invalid");

const statusMeta = computed<{ text: string; toneClass: string; icon: string }>(() => {
  if (previewStatus.value === "loaded") {
    return {
      text: "Anteprima caricata correttamente.",
      toneClass: "text-success",
      icon: "bi-check-circle-fill"
    };
  }
  if (previewStatus.value === "loading") {
    return {
      text: "Caricamento anteprima in corso...",
      toneClass: "text-secondary",
      icon: "bi-hourglass-split"
    };
  }
  if (previewStatus.value === "error") {
    return {
      text: "Impossibile caricare l'immagine da questo URL: verranno mostrate le iniziali.",
      toneClass: "text-warning-emphasis",
      icon: "bi-exclamation-triangle-fill"
    };
  }
  if (previewStatus.value === "invalid") {
    return {
      text: "Inserisci un URL valido che inizi con https:// o http://.",
      toneClass: "text-danger",
      icon: "bi-x-circle-fill"
    };
  }
  return {
    text: props.hint || "Nessuna foto impostata: verranno mostrate le tue iniziali.",
    toneClass: "text-secondary",
    icon: "bi-info-circle"
  };
});

function handleInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  emit("update:modelValue", target.value);
}

function handleClear(): void {
  emit("update:modelValue", "");
}

function handleStatus(status: AvatarPreviewStatus): void {
  previewStatus.value = status;
}
</script>

<template>
  <div>
    <label :for="inputId" class="form-label small fw-semibold mb-1">{{ label }}</label>
    <div class="d-flex align-items-start gap-3">
      <div class="pt-1 flex-shrink-0" :data-testid="testId ? `${testId}-preview` : undefined">
        <UserAvatar
          :src="modelValue"
          :name="name"
          :size="54"
          shape="circle"
          @status="handleStatus"
        />
      </div>

      <div class="flex-grow-1 min-w-0">
        <div class="input-group">
          <input
            :id="inputId"
            :value="modelValue"
            type="url"
            autocomplete="url"
            spellcheck="false"
            class="form-control"
            :class="{ 'is-invalid': isInvalidUrl }"
            :placeholder="placeholder"
            :data-testid="testId || undefined"
            @input="handleInput"
          />
          <button
            v-if="hasValue"
            type="button"
            class="btn btn-outline-secondary"
            title="Rimuovi foto profilo"
            aria-label="Rimuovi foto profilo"
            :data-testid="testId ? `${testId}-clear` : undefined"
            @click="handleClear"
          >
            <i class="bi bi-x-lg" aria-hidden="true" />
            <span class="d-none d-sm-inline ms-1">Rimuovi</span>
          </button>
        </div>

        <div
          class="small mt-1 d-flex align-items-center gap-1"
          :class="statusMeta.toneClass"
          :role="previewStatus === 'invalid' || previewStatus === 'error' ? 'status' : undefined"
          :data-testid="testId ? `${testId}-status` : undefined"
        >
          <i class="bi flex-shrink-0" :class="statusMeta.icon" aria-hidden="true" />
          <span>{{ statusMeta.text }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
