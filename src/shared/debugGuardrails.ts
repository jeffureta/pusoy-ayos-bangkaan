export interface DebugSeatLike {
  occupied: boolean;
  isBot: boolean;
}

export interface DebugStateLike {
  seats: ReadonlyArray<DebugSeatLike>;
  debugOpenHands: boolean;
}

export function canEnableDebugMode(seats: ReadonlyArray<DebugSeatLike>): boolean {
  return seats.length === 4 && seats.every((seat) => seat.occupied && seat.isBot);
}

export function shouldShowDebugSection(state: DebugStateLike | null | undefined): boolean {
  return Boolean(state && canEnableDebugMode(state.seats));
}

export function shouldShowDebugHeaderPill(state: DebugStateLike | null | undefined): boolean {
  return shouldShowDebugSection(state) && Boolean(state?.debugOpenHands);
}
