import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Start the API server
const apiServer = spawn('node', [path.join(__dirname, 'api-server.js')], {
  stdio: 'inherit',
  env: process.env
});

// Start the socket server
const socketServer = spawn('node', [path.join(__dirname, 'socket-server.js')], {
  stdio: 'inherit',
  env: process.env
});

// Handle process termination
const cleanup = () => {
  apiServer.kill();
  socketServer.kill();
  process.exit();
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

// Handle child process exits
apiServer.on('exit', (code) => {
  console.error(`API server exited with code ${code}`);
  cleanup();
});

socketServer.on('exit', (code) => {
  console.error(`Socket server exited with code ${code}`);
  cleanup();
});
