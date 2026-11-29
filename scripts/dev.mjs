import { spawn, spawnSync } from 'node:child_process';

// Ensure @discipline-os/shared is built before launching dev servers
const sharedBuild = spawnSync('npm run build --workspace=@discipline-os/shared', {
  stdio: 'inherit',
  shell: true,
});

if (sharedBuild.status !== 0) {
  process.exit(sharedBuild.status ?? 1);
}

const children = [
  spawn('npm run dev:backend', {
    stdio: ['ignore', 'inherit', 'inherit'],
    shell: true,
  }),
  spawn('npm run dev:frontend', {
    stdio: ['ignore', 'inherit', 'inherit'],
    shell: true,
  }),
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
