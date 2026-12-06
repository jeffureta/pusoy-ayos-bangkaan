import os from 'node:os';
import QRCode from 'qrcode';

export interface SimpleNetInterface {
  address: string;
  family: string | number;
  internal: boolean;
}

export interface LanIpOptions {
  envHostIp?: string;
  interfaces?: Record<string, SimpleNetInterface[] | undefined>;
}

export interface NetworkInfo {
  lanIp: string;
  port: number;
  tvUrl: string;
  playUrl: string;
  qrDataUrl: string;
}

function isPrivateIpv4(address: string): boolean {
  if (address.startsWith('192.168.') || address.startsWith('10.')) {
    return true;
  }
  if (address.startsWith('172.')) {
    const second = Number(address.split('.')[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

/**
 * Detects preferred non-internal IPv4 LAN address via os.networkInterfaces(),
 * preferring en0 / 192.168.* / 10.* / 172.16-31.*, with HOST_IP env override
 * and localhost fallback.
 */
export function getLanIp(options: LanIpOptions = {}): string {
  const envIp = (options.envHostIp ?? process.env.HOST_IP)?.trim();
  if (envIp) {
    return envIp;
  }

  const interfaces = options.interfaces ?? os.networkInterfaces();
  const candidates: Array<{ iface: string; address: string }> = [];

  for (const [iface, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      const isIpv4 = addr.family === 'IPv4' || addr.family === 4;
      if (isIpv4 && !addr.internal && addr.address) {
        candidates.push({ iface, address: addr.address });
      }
    }
  }

  if (candidates.length === 0) {
    return 'localhost';
  }

  const en0Private = candidates.find(
    (c) => c.iface === 'en0' && isPrivateIpv4(c.address)
  );
  if (en0Private) return en0Private.address;

  const en0Any = candidates.find((c) => c.iface === 'en0');
  if (en0Any) return en0Any.address;

  const anyPrivate = candidates.find((c) => isPrivateIpv4(c.address));
  if (anyPrivate) return anyPrivate.address;

  return candidates[0].address;
}

/**
 * Generates an offline QR code DataURL for the given join URL.
 */
export async function generateQrDataUrl(joinUrl: string): Promise<string> {
  return QRCode.toDataURL(joinUrl, { margin: 2, width: 320 });
}

/**
 * Computes LAN IP, TV/Play URLs, and QR code DataURL for a room.
 */
export async function getNetworkInfo(
  port: number,
  roomCode?: string,
  options: LanIpOptions = {}
): Promise<NetworkInfo> {
  const lanIp = getLanIp(options);
  const tvUrl = `http://localhost:${port}/tv`;
  const playUrl = roomCode
    ? `http://${lanIp}:${port}/play?room=${encodeURIComponent(roomCode)}`
    : `http://${lanIp}:${port}/play`;
  const qrDataUrl = await generateQrDataUrl(playUrl);
  return { lanIp, port, tvUrl, playUrl, qrDataUrl };
}
