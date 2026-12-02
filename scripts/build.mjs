import { cp, mkdir, rm, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const root = process.cwd();
const release = path.join(root, 'release');
const installFolder = path.join(release, 'pf2e-flight-control');

await rm(release, { recursive: true, force: true });
await mkdir(installFolder, { recursive: true });
for (const item of ['module.json', 'scripts', 'styles', 'lang', 'README.md', 'LICENSE']) {
  await cp(path.join(root, item), path.join(installFolder, item), { recursive: true });
}
if (process.platform === 'win32') {
  await execFileAsync('powershell', [
    '-NoProfile', '-Command',
    `Compress-Archive -Path '${installFolder}' -DestinationPath '${path.join(release, 'pf2e-flight-control.zip')}' -Force`
  ]);
} else {
  await execFileAsync('zip', ['-qr', path.join(release, 'pf2e-flight-control.zip'), 'pf2e-flight-control'], { cwd: release });
}
console.log(`Built ${path.join(release, 'pf2e-flight-control.zip')}`);
