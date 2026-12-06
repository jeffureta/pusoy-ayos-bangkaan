import { getNetworkInfo } from './networkInfo.js';
import { createGameServer } from './socketServer.js';

async function main() {
  const port = Number(process.env.PORT ?? 3000);
  const server = await createGameServer({ port, host: '0.0.0.0' });
  const info = await getNetworkInfo(server.port);

  console.log('');
  console.log('====================================================');
  console.log('   Pusoy Ayos Bangkaan - Local Party Server');
  console.log('====================================================');
  console.log(`   Apple TV URL : ${info.tvUrl}`);
  console.log(`   Phone Wi-Fi  : ${info.playUrl}`);
  console.log(`   LAN IP       : ${info.lanIp}`);
  console.log('   Room Code    : Created automatically on TV open');
  console.log('====================================================');
  console.log('');
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
