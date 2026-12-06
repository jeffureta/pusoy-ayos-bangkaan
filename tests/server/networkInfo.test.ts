import { describe, it, expect } from 'vitest';
import { getLanIp, generateQrDataUrl, getNetworkInfo } from '../../src/server/networkInfo.js';

describe('networkInfo', () => {
  it('prefers HOST_IP env override when provided', () => {
    const ip = getLanIp({
      envHostIp: '192.168.50.99',
      interfaces: {},
    });
    expect(ip).toBe('192.168.50.99');
  });

  it('prefers en0 private IPv4 over other interfaces', () => {
    const ip = getLanIp({
      interfaces: {
        lo0: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
        en1: [{ address: '10.0.0.5', family: 'IPv4', internal: false }],
        en0: [{ address: '192.168.1.42', family: 'IPv4', internal: false }],
      },
    });
    expect(ip).toBe('192.168.1.42');
  });

  it('falls back to 192.168.*, 10.*, or 172.16-31.* when en0 is absent', () => {
    const ip = getLanIp({
      interfaces: {
        eth0: [{ address: '172.20.10.3', family: 'IPv4', internal: false }],
      },
    });
    expect(ip).toBe('172.20.10.3');
  });

  it('falls back to localhost when no non-internal IPv4 exists', () => {
    const ip = getLanIp({
      interfaces: {
        lo0: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
      },
    });
    expect(ip).toBe('localhost');
  });

  it('generates a valid PNG data URL QR code', async () => {
    const dataUrl = await generateQrDataUrl('http://192.168.1.42:3000/play?room=ABCD');
    expect(dataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it('builds complete network info payload', async () => {
    const info = await getNetworkInfo(3000, 'ABCD', {
      envHostIp: '192.168.1.10',
    });
    expect(info.lanIp).toBe('192.168.1.10');
    expect(info.port).toBe(3000);
    expect(info.tvUrl).toBe('http://localhost:3000/tv');
    expect(info.playUrl).toBe('http://192.168.1.10:3000/play?room=ABCD');
    expect(info.qrDataUrl).toMatch(/^data:image\/png;base64,/);
  });
});
