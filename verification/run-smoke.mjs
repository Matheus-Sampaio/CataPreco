import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const composeFile = fileURLToPath(new URL('compose.yml', import.meta.url));
const project = 'catapreco-smoke-' + randomUUID();
function compose(...args) {
  execFileSync('docker', ['compose', '-p', project, '-f', composeFile, ...args], { stdio: 'inherit' });
}

try {
  compose('up', '--build', '-d', 'web');
  compose('run', '--rm', '--no-deps', 'smoke');
} catch {
  process.exitCode = 1;
  try {
    compose('logs', '--no-color', 'db', 'migrate', 'web');
  } catch {
    console.error('Could not collect logs for ' + project);
  }
} finally {
  try {
    compose('down', '--volumes', '--rmi', 'local');
  } catch {
    console.error('Could not remove the isolated project ' + project);
    process.exitCode = 1;
  }
}
