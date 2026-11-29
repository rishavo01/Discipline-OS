import { spawn, spawnSync } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

// Ensure @discipline-os/shared is built before launching dev servers
const sharedBuild = spawnSync(
  npmCmd,
  ['run', 'build', '--workspace=@discipline-os/shared'],
  { stdio: 'inherit', shell: isWin }
);

if (sharedBuild.status !== 0) {
  process.exit(sharedBuild.status ?? 1);
}

const children = [
  spawn(npmCmd, ['run', 'dev:backend'], { stdio: 'inherit', shell: isWin }),
  spawn(npmCmd, ['run', 'dev:frontend'], { stdio: 'inherit', shell: isWin }),
];

function shutdown(signal) {
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

process.on('SIGINT', () => {
  shutdown('SIGINT');
  process.exit(0);
});
process.on('SIGTERM', () => {
  shutdown('SIGTERM');
  process.exit(0);
});

for (const child of children) {
  child.on('exit', (code) => {
    if (code && code !== 0) {
      shutdown('SIGTERM');
      process.exit(code);
    }
  });
}
