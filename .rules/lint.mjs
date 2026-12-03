import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const windows = process.platform === 'win32';
const pnpm = 'pnpm';
const failed = [];
const summary = [];

function run(args, { capture = false, label = args.join(' ') } = {}) {
  const command = windows ? process.env.ComSpec ?? 'cmd.exe' : pnpm;
  const commandArgs = windows
    ? ['/d', '/s', '/c', ['pnpm', 'exec', ...args].map(quoteCommandArgument).join(' ')]
    : ['exec', ...args];
  const result = spawnSync(command, commandArgs, {
    cwd: root,
    encoding: 'utf8',
    stdio: capture ? 'pipe' : 'inherit',
    windowsHide: true,
  });
  if (result.error) {
    if (capture) return { status: 1, output: result.error.message };
    console.error(`${label}: ${result.error.message}`);
    return { status: 1, output: '' };
  }
  return {
    status: result.status ?? 1,
    output: capture ? `${result.stdout ?? ''}${result.stderr ?? ''}` : '',
  };
}

function quoteCommandArgument(argument) {
  return /[\s&|<>^()%!"]/u.test(argument)
    ? `"${argument.replace(/"/gu, '""')}"`
    : argument;
}

function record(name, ok) {
  summary.push(`${name}: ${ok ? 'OK' : 'FAIL'}`);
  if (!ok) failed.push(name);
}

function checkTypeScript(name, config) {
  const result = run(['tsgo', '-p', config], { label: name });
  record(name, result.status === 0);
}

checkTypeScript('tsgo', 'tsconfig.check.json');
checkTypeScript('server typecheck', 'tsconfig.server.json');

const biome = run(['biome', 'lint'], { label: 'Biome' });
record('biome', biome.status === 0);

const ruleFiles = [
  'SelectItem.yml',
  'contrast.yml',
  'supabase-google-sso.yml',
  'toast-hook.yml',
  'slot-nesting.yml',
  'require-button-interaction.yml',
  'supabase-edge-function-get-body.yml',
  'no-csp-meta.yml',
];
let ruleOutput = '';
let rulesOk = true;
for (const ruleFile of ruleFiles) {
  const result = run(['ast-grep', 'scan', '-r', `.rules/${ruleFile}`], {
    capture: true,
    label: `ast-grep ${ruleFile}`,
  });
  ruleOutput += result.output;
  if (result.status !== 0 || result.output.trim()) rulesOk = false;
}

const useAuthRule = resolve(root, '.rules/useAuth.yml');
const authProviderRule = resolve(root, '.rules/authProvider.yml');
if (existsSync(useAuthRule)) {
  const useAuth = run(['ast-grep', 'scan', '-r', '.rules/useAuth.yml'], {
    capture: true,
    label: 'ast-grep useAuth.yml',
  });
  if (useAuth.output.trim()) {
    const authProvider = existsSync(authProviderRule)
      ? run(['ast-grep', 'scan', '-r', '.rules/authProvider.yml'], {
          capture: true,
          label: 'ast-grep authProvider.yml',
        })
      : { status: 0, output: '' };
    if (!authProvider.output.trim()) {
      ruleOutput += `${useAuth.output}\nIssue detected: useAuth is used without a matching AuthProvider rule result.\n`;
      rulesOk = false;
    }
  }
}
if (ruleOutput.trim()) process.stdout.write(`${ruleOutput}\n`);
record('check.sh', rulesOk);

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'banduru-lint-'));
try {
  const cssOutput = run([
    'tailwindcss',
    '-i',
    './src/index.css',
    '-o',
    join(temporaryDirectory, 'tailwind.css'),
  ], { capture: true, label: 'Tailwind' });
  const cssErrors = cssOutput.output
    .split(/\r?\n/)
    .filter((line) => /^(CssSyntaxError|Error):/.test(line));
  if (cssErrors.length) process.stderr.write(`${cssErrors.join('\n')}\n`);
  record('tailwind', cssOutput.status === 0 && cssErrors.length === 0);

  const build = run([
    'vite',
    'build',
    '--minify',
    'false',
    '--logLevel',
    'error',
    '--outDir',
    join(temporaryDirectory, 'build'),
  ], { label: 'Vite build' });
  record('testBuild', build.status === 0);
} finally {
  rmSync(temporaryDirectory, { recursive: true, force: true });
}

console.log('\n--------- LINT SUMMARY ---------');
console.log(summary.join('\n'));
console.log('-------------------------------\n');

if (failed.length) {
  console.error(`ERROR: lint failed -> ${failed.join(' ')}`);
  process.exitCode = 1;
} else {
  console.log('SUCCESS');
}
