import { existsSync, readFileSync } from 'node:fs';

interface DependencyGroups {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

interface Lockfile {
  packages: Record<string, { version?: string }>;
}

/** Checks the installed tree against the single lockfile used by npm and Bun. */
function checkLockfile(): void {
  for (const alternate of ['bun.lock', 'bun.lockb', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml']) {
    if (existsSync(alternate)) {
      throw new Error(`Remove ${alternate} and reinstall from package-lock.json.`);
    }
  }

  const manifest: DependencyGroups = JSON.parse(readFileSync('package.json', 'utf8'));
  const lock: Lockfile = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  const direct = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
  for (const name of direct) {
    const directory = `node_modules/${name}`;
    const expected = lock.packages[directory]?.version;
    const installedManifest = `${directory}/package.json`;
    const actual: string | undefined = existsSync(installedManifest)
      ? JSON.parse(readFileSync(installedManifest, 'utf8')).version
      : undefined;

    if (!expected || expected !== actual) {
      throw new Error(`${name}: package-lock.json resolves ${expected ?? '(missing)'}, installed ${actual ?? '(missing)'}.`);
    }
  }
  console.log(`Lockfile check passed (${direct.length} direct dependencies).`);
}

checkLockfile();
