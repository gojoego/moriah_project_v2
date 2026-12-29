import { spawnSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';

// Next loads production dotenv files, and Sentry's bundler plugin can
// overwrite inherited variables from its own dotenv file.
const buildEnvFiles = [
  'frontend/.env',
  'frontend/.env.local',
  'frontend/.env.production',
  'frontend/.env.production.local',
  'frontend/.env.sentry-build-plugin',
  'frontend/.sentryclirc',
];

for (const file of buildEnvFiles) {
  if (lstatSync(file, { throwIfNoEntry: false })) {
    console.error(`Isolated build requires a credential-free checkout. Found ${file}.`);
    process.exit(1);
  }
}

const [home, temp] = process.argv.slice(2);
const env = {
  PATH: process.env.PATH,
  TMPDIR: temp ?? process.env.TMPDIR,
  SystemRoot: process.env.SystemRoot,
  ...(home && {
    HOME: home,
    USERPROFILE: home,
    TEMP: temp,
    TMP: temp,
    npm_config_userconfig: join(home, 'npm-user.conf'),
    npm_config_globalconfig: join(home, 'npm-global.conf'),
    npm_config_cache: join(home, 'npm-cache'),
  }),
  NEXT_PUBLIC_API_BASE_URL: 'http://localhost:4000',
  NEXT_TELEMETRY_DISABLED: '1',
};
const windows = process.platform === 'win32';
const result = spawnSync(
  windows ? 'cmd.exe' : 'npm',
  windows ? ['/d', '/c', 'npm run build'] : ['run', 'build'],
  { env, stdio: 'inherit' },
);
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
