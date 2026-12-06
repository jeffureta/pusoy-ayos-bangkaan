import { describe, it, expect, vi } from 'vitest';
import { formatTerminalError, logServerError } from '../../src/server/errorLogger.js';

describe('errorLogger', () => {
  it('formats terminal error with timestamp, event, room, socket, message, and payload', () => {
    const formatted = formatTerminalError({
      event: 'tv:add_bot',
      message: 'No available seat for bot',
      roomCode: 'ABCD',
      socketId: 'sock-1',
      payload: { seatIndex: 0 },
      timestamp: '2026-12-06T17:55:00.000Z',
    });

    expect(formatted).toContain('[ERROR]');
    expect(formatted).toContain('2026-12-06T17:55:00.000Z');
    expect(formatted).toContain('event=tv:add_bot');
    expect(formatted).toContain('room=ABCD');
    expect(formatted).toContain('socket=sock-1');
    expect(formatted).toContain('Message: No available seat for bot');
    expect(formatted).toContain('Payload: {"seatIndex":0}');
  });

  it('includes Stack: with the stack trace when an Error is passed', () => {
    const err = new Error('Boom');
    const formatted = formatTerminalError({
      event: 'phone:join',
      message: 'Boom',
      error: err,
    });

    expect(formatted).toContain('Stack:');
    expect(formatted).toContain(err.stack ?? 'Boom');
  });

  it('logServerError writes the formatted string to the provided sink', () => {
    const sink = vi.fn();
    logServerError(
      {
        event: 'tv:add_bot',
        message: 'Test error',
        timestamp: '2026-12-06T17:55:00.000Z',
      },
      sink
    );

    expect(sink).toHaveBeenCalledTimes(1);
    const logged = sink.mock.calls[0][0] as string;
    expect(logged).toContain('[ERROR]');
    expect(logged).toContain('event=tv:add_bot');
    expect(logged).toContain('Message: Test error');
  });
});
