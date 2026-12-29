import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const check = process.argv[2] ?? 'build';
if (!['build', 'typecheck'].includes(check) || process.argv.length > 3) {
  console.error('Usage: node scripts/isolated-build.mjs [build|typecheck]');
  process.exit(2);
}
const buildInputs = ['package.json', 'package-lock.json', 'frontend', 'backend', 'scripts/build-check.mjs'];
const excludedDirectories = new Set([
  'node_modules', '.git', '.next', '.turbo', '.cache', '.vercel', 'dist',
  'build', 'out', 'coverage', 'playwright-report', 'test-results',
]);
const excludedFiles = /^(?:\.env.*|.*\.env(?:\..*)?|\.npmrc|\.yarnrc(?:\.yml)?|\.sentryclirc|\.netrc|\.DS_Store|next-env\.d\.ts|(?:credentials?|secrets?)(?:\..*)?|.*\.(?:tsbuildinfo|log|pem|key|p12|pfx|jks))$/i;
const windows = process.platform === 'win32';
let child;
let interrupted;
let treeTerminationFailed = false;

function interrupt(signal) {
  if (interrupted) return;
  interrupted = signal;
  if (!child?.pid) return;
  try {
    if (windows) {
      // Wait for taskkill before handling the wrapper's close event.
      execFileSync(join(process.env.SystemRoot, 'System32', 'taskkill.exe'), [
        '/pid', String(child.pid), '/t', '/f',
      ], { stdio: 'ignore', windowsHide: true, timeout: 10_000 });
    } else {
      process.kill(-child.pid, signal);
    }
  } catch (error) {
    if (!windows && error.code === 'ESRCH') return;
    treeTerminationFailed = true;
    console.error(`Could not terminate the isolated process tree: ${error.message}`);
    child.kill(signal);
  }
}

function run(command, args, cwd, env) {
  return new Promise((resolve, reject) => {
    child = spawn(command, args, { cwd, env, stdio: 'inherit', detached: !windows });
    child.once('error', reject);
    child.once('close', (code, signal) => {
      child = undefined;
      if (code === 0 && !interrupted) resolve();
      else reject(new Error(`${args.join(' ')} exited with ${interrupted ?? signal ?? code}`));
    });
  });
}

function npm(args, cwd, env) {
  return run(windows ? 'cmd.exe' : 'npm', windows ? ['/d', '/c', 'npm', ...args] : args, cwd, env);
}

const temporary = mkdtempSync(join(tmpdir(), 'moriah-build-'));
const snapshot = join(temporary, 'source');
const home = join(temporary, 'home');
const temp = join(temporary, 'tmp');
const env = {
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  HOME: home,
  USERPROFILE: home,
  TMPDIR: temp,
  TEMP: temp,
  TMP: temp,
  npm_config_userconfig: join(home, 'npm-user.conf'),
  npm_config_globalconfig: join(home, 'npm-global.conf'),
  npm_config_cache: join(home, 'npm-cache'),
};
process.on('SIGINT', interrupt);
process.on('SIGTERM', interrupt);

try {
  mkdirSync(home);
  mkdirSync(temp);
  const paths = execFileSync('git', [
    'ls-files', '--cached', '--others', '--exclude-standard', '--deduplicate', '-z', '--', ...buildInputs,
  ], { cwd: root, env, encoding: 'utf8' }).split('\0').filter(Boolean);

  for (const path of paths) {
    const parts = path.split('/');
    const name = parts.pop();
    if (parts.some(part => excludedDirectories.has(part.toLowerCase())) || excludedFiles.test(name)) continue;

    const source = join(root, path);
    const entry = lstatSync(source, { throwIfNoEntry: false });
    if (!entry) continue; // A tracked path deleted from the working tree.
    if (!entry.isFile() || realpathSync(source) !== source) {
      throw new Error(`Unsafe snapshot input: ${path}. Expected a regular file with no symlink components.`);
    }
    const destination = join(snapshot, path);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(source, destination);
  }

  for (const project of ['frontend', 'backend']) {
    await npm(['ci'], join(snapshot, project), env);
  }
  if (check === 'typecheck') await npm(['run', 'typecheck'], snapshot, { ...env, NEXT_TELEMETRY_DISABLED: '1' });
  else await run(process.execPath, ['scripts/build-check.mjs', home, temp], snapshot, env);
} catch (error) {
  console.error(`Isolated ${check} failed: ${error.message}`);
  process.exitCode = interrupted === 'SIGINT' ? 130 : interrupted === 'SIGTERM' ? 143 : 1;
} finally {
  if (treeTerminationFailed) {
    console.error(`Retained ${temporary}. Remove it after confirming the child processes have stopped.`);
  } else {
    rmSync(temporary, { recursive: true, force: true, maxRetries: 3 });
  }
  process.off('SIGINT', interrupt);
  process.off('SIGTERM', interrupt);
}
