export const MAX_PERSISTENT_ERRORS = 25;
const DEDUP_WINDOW_MS = 500;

export interface AppErrorEntry {
  id: string;
  source: string;
  message: string;
  timestamp: string;
  details?: string;
}

export interface CreateErrorEntryInput {
  source?: string;
  message: string;
  timestamp?: string;
  details?: string;
}

function generateErrorId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `err-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createErrorEntry(input: CreateErrorEntryInput): AppErrorEntry {
  return {
    id: generateErrorId(),
    source: input.source?.trim() || 'app',
    message: input.message,
    timestamp: input.timestamp || new Date().toISOString(),
    ...(input.details ? { details: input.details } : {}),
  };
}

export function appendError(list: AppErrorEntry[], entry: AppErrorEntry): AppErrorEntry[] {
  const entryMs = Date.parse(entry.timestamp);
  const isDuplicate = list.some((existing) => {
    if (existing.source !== entry.source || existing.message !== entry.message) {
      return false;
    }
    const existingMs = Date.parse(existing.timestamp);
    if (Number.isNaN(entryMs) || Number.isNaN(existingMs)) {
      return false;
    }
    return Math.abs(entryMs - existingMs) <= DEDUP_WINDOW_MS;
  });

  if (isDuplicate) {
    return list;
  }

  return [entry, ...list].slice(0, MAX_PERSISTENT_ERRORS);
}

export function dismissError(list: AppErrorEntry[], id: string): AppErrorEntry[] {
  return list.filter((entry) => entry.id !== id);
}

export function clearErrors(): AppErrorEntry[] {
  return [];
}

export function formatErrorsForCopy(list: AppErrorEntry[]): string {
  return list
    .map((entry) => {
      const header = `[${entry.timestamp}] [${entry.source}] ${entry.message}`;
      return entry.details ? `${header}\nDetails: ${entry.details}` : header;
    })
    .join('\n\n');
}
