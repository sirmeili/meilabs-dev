// Builds a fixture case and serves the built site, for the browser tests.
//
//   node scripts/serve-fixture.ts <case> [port]    (defaults: site, 4329)
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fixtureEnv, repoRoot, runFixtureBuild } from './build-fixture.ts';

const caseName = process.argv[2] ?? 'site';
const port = process.argv[3] ?? '4329';

const build = await runFixtureBuild(caseName, { echo: true });
if (build.exitCode !== 0) process.exit(build.exitCode);

const astro = path.join(repoRoot, 'node_modules', '.bin', 'astro');
const server = spawn(astro, ['preview', '--port', port, '--host', '127.0.0.1'], {
  cwd: repoRoot,
  env: fixtureEnv(caseName),
  stdio: 'inherit',
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.kill(signal));
server.on('close', (code) => process.exit(code ?? 0));
