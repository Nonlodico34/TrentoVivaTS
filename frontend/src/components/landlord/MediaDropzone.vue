<script setup lang="ts">
import { computed, ref } from "vue";
import { httpClient, resolveApiUrl } from "@/services/httpClient";
import type { SpaceMediaItem, SpaceMediaKind } from "@/types/api.types";

export interface QueuedMediaFile {
  localId: string;
  file: File;
  kind: SpaceMediaKind;
  caption?: string;
}

const props = withDefaults(
  defineProps<{
    kind: SpaceMediaKind;
    title: string;
    hint: string;
    existingItems?: SpaceMediaItem[];
    queuedItems?: QueuedMediaFile[];
    maxItems?: number;
    disabled?: boolean;
  }>(),
  {
    existingItems: () => [],
    queuedItems: () => [],
    maxItems: 5,
    disabled: false
  }
);

const emit = defineEmits<{
  (e: "select-file", payload: { file: File; kind: SpaceMediaKind; caption?: string }): void;
  (e: "delete-existing", mediaId: string): void;
  (e: "remove-queued", localId: string): void;
  (e: "reorder", mediaIds: string[]): void;
}>();

const isDragging = ref<boolean>(false);
const captionInput = ref<string>("");
const localError = ref<string | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);

function moveExisting(index: number, delta: number): void {
  const nextIndex = index + delta;
  if (nextIndex < 0 || nextIndex >= props.existingItems.length) return;
  const ids = props.existingItems.map((i) => i.id).filter((id): id is string => Boolean(id));
  if (ids.length !== props.existingItems.length) return;
  const [moved] = ids.splice(index, 1);
  if (!moved) return;
  ids.splice(nextIndex, 0, moved);
  emit("reorder", ids);
}

function makeExistingCover(index: number): void {
  if (index <= 0 || index >= props.existingItems.length) return;
  const ids = props.existingItems.map((i) => i.id).filter((id): id is string => Boolean(id));
  if (ids.length !== props.existingItems.length) return;
  const [moved] = ids.splice(index, 1);
  if (!moved) return;
  ids.unshift(moved);
  emit("reorder", ids);
}

const acceptAttr = computed<string>(() => {
  if (props.kind === "PHOTO") {
    return ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";
  }
  if (props.kind === "FLOORPLAN") {
    return ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";
  }
  return ".pdf,application/pdf";
});

const totalCount = computed<number>(
  () => props.existingItems.length + props.queuedItems.length
);

const remainingSlots = computed<number>(() =>
  Math.max(0, props.maxItems - totalCount.value)
);

function validateFile(file: File): string | null {
  if (remainingSlots.value <= 0) {
    return `Hai raggiunto il limite massimo di ${props.maxItems} allegati per questa sezione.`;
  }

  const maxBytes = 10 * 1024 * 1024;
  if (file.size <= 0 || file.size > maxBytes) {
    return "Il file deve avere dimensione compresa tra 1 byte e 10 MB.";
  }

  const name = file.name.toLowerCase();
  const mime = file.type.toLowerCase();

  if (props.kind === "PHOTO") {
    const okExt = /\.(jpg|jpeg|png|webp)$/.test(name);
    const okMime = ["image/jpeg", "image/png", "image/webp"].includes(mime);
    if (!okExt || !okMime) {
      return "Formato non valido: carica immagini JPG, PNG o WEBP.";
    }
  } else if (props.kind === "FLOORPLAN") {
    const okExt = /\.(pdf|jpg|jpeg|png|webp)$/.test(name);
    const okMime = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp"
    ].includes(mime);
    if (!okExt || !okMime) {
      return "Formato non valido: carica planimetrie in PDF, JPG, PNG o WEBP.";
    }
  } else {
    const okExt = /\.pdf$/.test(name);
    const okMime = mime === "application/pdf";
    if (!okExt || !okMime) {
      return "La documentazione tecnica deve essere esclusivamente in formato PDF.";
    }
  }

  return null;
}

function processFiles(fileList: FileList | null): void {
  if (!fileList || fileList.length === 0 || props.disabled) {
    return;
  }

  localError.value = null;
  const files = Array.from(fileList);

  for (const file of files) {
    const validationError = validateFile(file);
    if (validationError) {
      localError.value = validationError;
      break;
    }

    const trimmedCaption = captionInput.value.trim();
    emit("select-file", {
      file,
      kind: props.kind,
      ...(trimmedCaption ? { caption: trimmedCaption } : {})
    });
  }

  captionInput.value = "";
  if (fileInputRef.value) {
    fileInputRef.value.value = "";
  }
}

function onDrop(event: DragEvent): void {
  isDragging.value = false;
  processFiles(event.dataTransfer?.files ?? null);
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  processFiles(input.files);
}

function triggerBrowse(): void {
  if (props.disabled || remainingSlots.value <= 0) return;
  fileInputRef.value?.click();
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function handleProtectedDownload(item: SpaceMediaItem): Promise<void> {
  try {
    const blob = await httpClient.downloadBlob(item.url);
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = item.originalName || "documento-tecnico.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  } catch {
    localError.value = "Impossibile scaricare il file selezionato.";
  }
}
</script>

<template>
  <div class="media-dropzone" :data-testid="`media-dropzone-${kind.toLowerCase()}`">
    <div class="dropzone-header">
      <div>
        <h3>{{ title }}</h3>
        <p class="hint">{{ hint }}</p>
      </div>
      <span class="counter-badge">{{ totalCount }} / {{ maxItems }}</span>
    </div>

    <div class="caption-row">
      <input
        v-model="captionInput"
        type="text"
        maxlength="120"
        :disabled="disabled || remainingSlots <= 0"
        placeholder="Nota o descrizione opzionale per il prossimo file (es. Certificato agibilità 2026)"
      />
    </div>

    <div
      class="drop-area"
      :class="{
        'is-dragging': isDragging,
        'is-disabled': disabled || remainingSlots <= 0
      }"
      role="button"
      tabindex="0"
      @click="triggerBrowse"
      @keydown.enter.prevent="triggerBrowse"
      @keydown.space.prevent="triggerBrowse"
      @dragover.prevent="isDragging = true"
      @dragleave.prevent="isDragging = false"
      @drop.prevent="onDrop"
    >
      <input
        ref="fileInputRef"
        type="file"
        class="sr-only-input"
        :accept="acceptAttr"
        :disabled="disabled || remainingSlots <= 0"
        :data-testid="`dropzone-input-${kind.toLowerCase()}`"
        @change="onFileChange"
      />
      <p class="drop-title">
        {{
          remainingSlots > 0
            ? "Trascina qui il file oppure clicca per selezionarlo"
            : "Limite massimo allegati raggiunto per questa categoria"
        }}
      </p>
      <p class="drop-sub">Dimensione massima 10 MB · Slot residui: {{ remainingSlots }}</p>
    </div>

    <div v-if="localError" class="dropzone-error" role="alert">
      {{ localError }}
    </div>

    <ul
      v-if="existingItems.length > 0 || queuedItems.length > 0"
      class="media-list"
      :data-testid="`media-list-${kind.toLowerCase()}`"
    >
      <li v-for="(item, idx) in existingItems" :key="item.id || item.url" class="media-item">
        <div class="media-info">
          <img
            v-if="item.kind === 'PHOTO'"
            :src="resolveApiUrl(item.url)"
            :alt="item.originalName || item.caption || 'Foto locale'"
            class="mini-preview"
          />
          <span v-else class="doc-icon">{{ item.mimeType === "application/pdf" ? "PDF" : "IMG" }}</span>

          <div>
            <strong class="file-name d-flex align-items-center gap-2 flex-wrap">
              <span>{{ item.originalName || "Allegato caricato" }}</span>
              <span
                v-if="item.kind === 'PHOTO' && idx === 0"
                class="badge bg-primary text-white"
                style="font-size: 0.68rem"
              >
                Copertina
              </span>
            </strong>
            <span class="file-meta">
              {{ formatBytes(item.sizeBytes) }}
              <template v-if="item.caption"> · {{ item.caption }}</template>
            </span>
          </div>
        </div>

        <div class="media-actions">
          <template v-if="item.kind === 'PHOTO' && existingItems.length > 1 && item.id">
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary py-0 px-1"
              :disabled="disabled || idx === 0"
              title="Sposta prima"
              aria-label="Sposta foto prima"
              @click="moveExisting(idx, -1)"
            >
              <i class="bi bi-arrow-up" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary py-0 px-1"
              :disabled="disabled || idx === existingItems.length - 1"
              title="Sposta dopo"
              aria-label="Sposta foto dopo"
              @click="moveExisting(idx, 1)"
            >
              <i class="bi bi-arrow-down" aria-hidden="true" />
            </button>
            <button
              v-if="idx > 0"
              type="button"
              class="btn btn-sm btn-outline-primary py-0 px-2"
              :disabled="disabled"
              @click="makeExistingCover(idx)"
            >
              Copertina
            </button>
          </template>
          <button
            v-if="item.kind === 'TECHNICAL_DOC'"
            type="button"
            class="btn-link"
            @click="handleProtectedDownload(item)"
          >
            Scarica PDF
          </button>
          <a
            v-else
            :href="resolveApiUrl(item.url)"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-link"
          >
            Apri
          </a>
          <button
            v-if="item.id"
            type="button"
            class="btn-remove"
            :disabled="disabled"
            @click="emit('delete-existing', item.id)"
          >
            Rimuovi
          </button>
        </div>
      </li>

      <li v-for="queued in queuedItems" :key="queued.localId" class="media-item media-item--queued">
        <div class="media-info">
          <span class="doc-icon doc-icon--queued">IN CODA</span>
          <div>
            <strong class="file-name">{{ queued.file.name }}</strong>
            <span class="file-meta">
              {{ formatBytes(queued.file.size) }}
              <template v-if="queued.caption"> · {{ queued.caption }}</template>
            </span>
          </div>
        </div>

        <button
          type="button"
          class="btn-remove"
          :disabled="disabled"
          @click="emit('remove-queued', queued.localId)"
        >
          Annulla
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped lang="scss">
.media-dropzone {
  border: 1px solid #cbd5e1;
  border-radius: 12px;
  padding: 1rem;
  background: #f8fafc;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.dropzone-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;

  h3 {
    margin: 0 0 0.2rem;
    font-size: 1.02rem;
    color: #1b4965;
  }

  .hint {
    margin: 0;
    font-size: 0.84rem;
    color: #5c6773;
  }
}

.counter-badge {
  background: #e2e8f0;
  color: #1e293b;
  font-size: 0.78rem;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 999px;
  white-space: nowrap;
}

.caption-row input {
  width: 100%;
  box-sizing: border-box;
  padding: 0.5rem 0.75rem;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 0.86rem;
  background: #ffffff;
}

.drop-area {
  border: 2px dashed #94a3b8;
  border-radius: 10px;
  padding: 1.15rem;
  text-align: center;
  background: #ffffff;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:hover:not(.is-disabled),
  &.is-dragging {
    border-color: #0f766e;
    background: #f0fdfa;
  }

  &.is-disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.sr-only-input {
  display: none;
}

.drop-title {
  margin: 0 0 0.25rem;
  font-weight: 600;
  color: #1e293b;
  font-size: 0.92rem;
}

.drop-sub {
  margin: 0;
  font-size: 0.8rem;
  color: #64748b;
}

.dropzone-error {
  background: #fef2f2;
  color: #991b1b;
  border: 1px solid #fecaca;
  padding: 0.5rem 0.75rem;
  border-radius: 8px;
  font-size: 0.84rem;
}

.media-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.media-item {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 0.55rem 0.75rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;

  &--queued {
    border-style: dashed;
    border-color: #0f766e;
  }
}

.media-info {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
}

.mini-preview {
  width: 44px;
  height: 44px;
  object-fit: cover;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
}

.doc-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  height: 36px;
  padding: 0 6px;
  border-radius: 6px;
  background: #e0f2fe;
  color: #075985;
  font-size: 0.72rem;
  font-weight: 800;

  &--queued {
    background: #ccfbf1;
    color: #115e59;
  }
}

.file-name {
  display: block;
  font-size: 0.88rem;
  color: #1e293b;
  word-break: break-word;
}

.file-meta {
  display: block;
  font-size: 0.78rem;
  color: #64748b;
}

.media-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
}

.btn-link {
  background: none;
  border: none;
  color: #1b4965;
  font-weight: 600;
  font-size: 0.82rem;
  text-decoration: underline;
  cursor: pointer;
  padding: 0;
}

.btn-remove {
  background: #fee2e2;
  color: #991b1b;
  border: 1px solid #fecaca;
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
}
</style>
