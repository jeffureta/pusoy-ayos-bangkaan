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
  'tv:next_showdown_stage': (ack?: (res: AckResult) => void) => void;
  'tv:pass_bangka': (
    payload: { targetSeat?: SeatIndex },
    ack?: (res: AckResult) => void
  ) => void;
  'tv:reset_table': (ack?: (res: AckResult) => void) => void;

  'phone:join': (
    payload: { roomCode: string; name: string; token?: string },
    ack?: (res: JoinAckResult) => void
  ) => void;
  'phone:reconnect': (
    payload: { roomCode: string; token: string },
    ack?: (res: JoinAckResult) => void
  ) => void;
  'phone:set_taya': (
    payload: { taya: number },
    ack?: (res: AckResult) => void
  ) => void;
  'phone:lock_ayos': (
    payload: { ayos: Ayos },
    ack?: (res: AckResult) => void
  ) => void;
  'phone:surrender': (ack?: (res: AckResult) => void) => void;
  'phone:declare_natural': (ack?: (res: AckResult) => void) => void;
  'phone:leave': (ack?: (res: AckResult) => void) => void;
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
