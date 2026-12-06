export interface ServerErrorLogEntry {
  event: string;
  message: string;
  roomCode?: string;
  socketId?: string;
  payload?: unknown;
  error?: unknown;
  timestamp?: string;
}

function safeSerializePayload(payload: unknown): string {
  try {
    return JSON.stringify(payload);
  } catch {
    return String(payload);
  }
}

export function formatTerminalError(entry: ServerErrorLogEntry): string {
  const timestamp = entry.timestamp ?? new Date().toISOString();
  const metaParts: string[] = [`event=${entry.event}`];
  if (entry.roomCode) {
    metaParts.push(`room=${entry.roomCode}`);
  }
  if (entry.socketId) {
    metaParts.push(`socket=${entry.socketId}`);
  }

  const lines: string[] = [
    `[ERROR] ${timestamp} ${metaParts.join(' ')}`,
    `  Message: ${entry.message}`,
  ];

  if (entry.payload !== undefined) {
    lines.push(`  Payload: ${safeSerializePayload(entry.payload)}`);
  }

  if (entry.error instanceof Error && entry.error.stack) {
    lines.push(`  Stack: ${entry.error.stack}`);
  } else if (entry.error !== undefined && !(entry.error instanceof Error)) {
    lines.push(`  Error: ${String(entry.error)}`);
  }

  return lines.join('\n');
}

export function logServerError(
  entry: ServerErrorLogEntry,
  sink: (line: string) => void = console.error
): void {
  sink(formatTerminalError(entry));
}
