import type {
  Ayos,
  HouseRules,
  HouseRulesPreset,
  PhoneViewState,
  SeatIndex,
  TvViewState,
} from './types.js';

export interface AckResult {
  ok: boolean;
  error?: string;
}

export interface JoinAckResult extends AckResult {
  playerId?: string;
  token?: string;
  seatIndex?: SeatIndex;
}

export interface ClientToServerEvents {
  'tv:create_or_join': (
    payload: { roomCode?: string },
    ack?: (res: AckResult & { roomCode?: string }) => void
  ) => void;
  'tv:add_bot': (
    payload: { seatIndex?: SeatIndex },
    ack?: (res: AckResult) => void
  ) => void;
  'tv:remove_bot': (
    payload: { seatIndex: SeatIndex },
    ack?: (res: AckResult) => void
  ) => void;
  'tv:set_rules': (
    payload: { preset?: HouseRulesPreset; rules?: Partial<HouseRules> },
    ack?: (res: AckResult) => void
  ) => void;
  'tv:start_round': (ack?: (res: AckResult) => void) => void;
  'tv:open_showdown': (ack?: (res: AckResult) => void) => void;
  'tv:pass_bangka': (
    payload: { targetSeat?: SeatIndex },
    ack?: (res: AckResult) => void
  ) => void;
  'tv:reset_table': (ack?: (res: AckResult) => void) => void;
  'tv:set_debug_open_hands': (
    payload: { enabled: boolean },
    ack?: (res: AckResult) => void
  ) => void;
  'tv:cash_in': (
    payload: { seatIndex: SeatIndex; amount: number },
    ack?: (res: AckResult) => void
  ) => void;

  'phone:join': (
    payload: { roomCode: string; name: string; token?: string },
    ack?: (res: JoinAckResult) => void
  ) => void;
  'phone:reconnect': (
    payload: { roomCode: string; token: string },
    ack?: (res: JoinAckResult) => void
  ) => void;
  'phone:lock_ayos': (
    payload: { ayos: Ayos },
    ack?: (res: AckResult) => void
  ) => void;
  'phone:surrender': (ack?: (res: AckResult) => void) => void;
  'phone:leave': (ack?: (res: AckResult) => void) => void;
  'phone:cash_in': (
    payload: { amount: number },
    ack?: (res: AckResult) => void
  ) => void;
}

export interface RoomErrorPayload {
  message: string;
  source?: string;
  timestamp?: string;
  details?: string;
}

export interface ServerToClientEvents {
  'tv:state': (state: TvViewState) => void;
  'phone:state': (state: PhoneViewState) => void;
  'room:error': (payload: RoomErrorPayload) => void;
}
