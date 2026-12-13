'use strict';
try {
  require('node:sqlite');
} catch {
  const major = Number(process.versions.node.split('.')[0]);
  if (major >= 22 && !process.execArgv.includes('--experimental-sqlite')) {
    const child = require('node:child_process').spawn(process.execPath, ['--experimental-sqlite', '--no-warnings', ...process.argv.slice(1)], { stdio: 'inherit' });
    child.on('exit', (code) => process.exit(code ?? 0));
    for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
    return;
  }
  console.error('\n[DACOPO] Phiên bản Node.js của bạn quá cũ (' + process.version + ').');
  console.error('Vui lòng cài Node.js bản LTS mới nhất tại https://nodejs.org rồi chạy lại.\n');
  process.exit(1);
}

const http = require('node:http');
const os = require('node:os');
const { HOST, PM_PORT, PM_WEB, PORT } = require('./src/config');
const { db } = require('./src/config/database');
require('./src/services/seedService');
require('./src/services/reminderService');
require('./src/services/storageService');
require('./src/services/backupService');
require('./src/services/geoService');
require('./src/routes');
const { handle } = require('./src/app');

const server = http.createServer(handle);
const pmServer = PM_WEB ? http.createServer((req, res) => { req._site = 'pm'; return handle(req, res); }) : null;

const onListenError = (port) => (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n[DACOPO] Cổng ${port} đang được dùng. Có thể DACOPO đã chạy rồi – hãy mở http://localhost:${PORT}`);
    console.error('Hoặc đóng cửa sổ DACOPO cũ rồi chạy lại.\n');
  } else console.error(e);
  process.exit(1);
};

for (const sv of [server, pmServer].filter(Boolean)) { sv.keepAliveTimeout = 65000; sv.headersTimeout = 66000; sv.requestTimeout = 120000; sv.maxRequestsPerSocket = 0; }
server.on('error', onListenError(PORT));
pmServer?.on('error', onListenError(PM_PORT));
const listenPm = (cb) => (pmServer ? pmServer.listen(PM_PORT, HOST, cb) : cb());
listenPm(() => server.listen(PORT, HOST, () => {
  const lan = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log('\n  ╔══════════════════════════════════════════════╗');
  console.log('  ║          DACOPO đã khởi động thành công        ║');
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log(`  ➜ Trang khách hàng : http://localhost:${PORT}`);
  console.log(`  ➜ Trang Admin (quản trị chung): http://localhost:${PORT}/admin`);
  console.log(`  ➜ Web Quản lý dự án (riêng)  : ${PM_WEB ? `http://localhost:${PM_PORT}` : `http://localhost:${PORT}/quan-ly`}`);
  console.log(`  ➜ Trang nhân viên sale: http://localhost:${PORT}/sale`);
  console.log(`  ➜ Hướng dẫn sử dụng: http://localhost:${PORT}/huong-dan`);
  for (const ip of lan) console.log(`  ➜ Trong mạng nội bộ (điện thoại cùng Wi-Fi): http://${ip}:${PORT}${PM_WEB ? `  ·  Quản lý dự án: http://${ip}:${PM_PORT}` : ''}`);
  console.log('\n  Giữ cửa sổ này mở trong khi sử dụng. Nhấn Ctrl + C để tắt.\n');
}));

const shutdown = () => { server.close(); pmServer?.close(); try { db.close(); } catch {} process.exit(0); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
