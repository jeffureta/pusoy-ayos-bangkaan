import { describe, expect, it } from 'vitest';
import {
  MAX_PERSISTENT_ERRORS,
  appendError,
  clearErrors,
  createErrorEntry,
  dismissError,
  formatErrorsForCopy,
  type AppErrorEntry,
} from '../../src/client/errors/errorStore';

describe('errorStore', () => {
  it('createErrorEntry produces valid id, source, message, and ISO timestamp', () => {
    const entry = createErrorEntry({
      source: 'tv:add_bot',
      message: 'Seat occupied',
    });

    expect(entry.id).toBeTruthy();
    expect(typeof entry.id).toBe('string');
    expect(entry.source).toBe('tv:add_bot');
    expect(entry.message).toBe('Seat occupied');
    expect(Number.isNaN(Date.parse(entry.timestamp))).toBe(false);
    expect(new Date(entry.timestamp).toISOString()).toBe(entry.timestamp);
  });

  it('appendError prepends newest error, caps at MAX_PERSISTENT_ERRORS (25), and deduplicates identical (source, message) within 500ms', () => {
    expect(MAX_PERSISTENT_ERRORS).toBe(25);

    const baseTime = Date.parse('2026-12-06T12:00:00.000Z');
    const first: AppErrorEntry = {
      id: 'err-1',
      source: 'socket',
      message: 'Connection lost',
      timestamp: new Date(baseTime).toISOString(),
    };

    const duplicateWithinWindow: AppErrorEntry = {
      id: 'err-2',
      source: 'socket',
      message: 'Connection lost',
      timestamp: new Date(baseTime + 250).toISOString(),
    };

    const differentMessage: AppErrorEntry = {
      id: 'err-3',
      source: 'socket',
      message: 'Timeout',
      timestamp: new Date(baseTime + 300).toISOString(),
    };

    const sameAfterWindow: AppErrorEntry = {
      id: 'err-4',
      source: 'socket',
      message: 'Connection lost',
      timestamp: new Date(baseTime + 600).toISOString(),
    };

    let list = appendError([], first);
    expect(list).toHaveLength(1);

    // Deduplicated within 500ms
    list = appendError(list, duplicateWithinWindow);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('err-1');

    // Different message is appended (prepended)
    list = appendError(list, differentMessage);
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe('err-3');

    // Same (source, message) after 500ms is appended
    list = appendError(list, sameAfterWindow);
    expect(list).toHaveLength(3);
    expect(list[0].id).toBe('err-4');

    // Cap at MAX_PERSISTENT_ERRORS (25)
    let capped: AppErrorEntry[] = [];
    for (let i = 0; i < 30; i += 1) {
      capped = appendError(capped, {
        id: `id-${i}`,
        source: 'test',
        message: `Error ${i}`,
        timestamp: new Date(baseTime + i * 1000).toISOString(),
      });
    }
    expect(capped).toHaveLength(MAX_PERSISTENT_ERRORS);
    expect(capped[0].id).toBe('id-29');
    expect(capped[MAX_PERSISTENT_ERRORS - 1].id).toBe('id-5');
  });

  it('dismissError removes only the matching entry', () => {
    const e1 = createErrorEntry({ source: 'a', message: 'one' });
    const e2 = createErrorEntry({ source: 'b', message: 'two' });
    const list = [e2, e1];

    const after = dismissError(list, e1.id);
    expect(after).toEqual([e2]);
  });

  it('clearErrors returns []', () => {
    expect(clearErrors()).toEqual([]);
  });

  it('formatErrorsForCopy outputs a clean plain-text log with timestamps, sources, messages, and details', () => {
    const entries: AppErrorEntry[] = [
      {
        id: '1',
        source: 'tv:start_round',
        message: 'Not enough players',
        timestamp: '2026-12-06T12:00:01.000Z',
        details: 'Need at least 2 players',
      },
      {
        id: '2',
        source: 'socket',
        message: 'Disconnected',
        timestamp: '2026-12-06T12:00:00.000Z',
      },
    ];

    const formatted = formatErrorsForCopy(entries);
    expect(formatted).toContain('[2026-12-06T12:00:01.000Z] [tv:start_round] Not enough players');
    expect(formatted).toContain('Details: Need at least 2 players');
    expect(formatted).toContain('[2026-12-06T12:00:00.000Z] [socket] Disconnected');
  });

  it('deduplicates phone:lock_ayos error pushed from room:error and emitAction ack within 500ms', () => {
    const baseTime = Date.parse('2026-12-06T12:00:00.000Z');
    const fromRoomError: AppErrorEntry = {
      id: 'err-room',
      source: 'phone:lock_ayos',
      message: 'Not in arranging phase',
      timestamp: new Date(baseTime).toISOString(),
    };
    const fromEmitActionAck: AppErrorEntry = {
      id: 'err-ack',
      source: 'phone:lock_ayos',
      message: 'Not in arranging phase',
      timestamp: new Date(baseTime + 200).toISOString(),
    };

    let list = appendError([], fromRoomError);
    list = appendError(list, fromEmitActionAck);

    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('err-room');
    expect(list[0].source).toBe('phone:lock_ayos');
    expect(list[0].message).toBe('Not in arranging phase');
  });
});
