import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findNearestEnvFile, loadApiKeysFromEnvFile } from '../src/env-file.js';

/** A git repository with a workspace package that has its own package.json. */
function createTemporaryMonorepo(): string {
  const repositoryRoot = realpathSync(mkdtempSync(join(tmpdir(), 'judgekappa-env-')));
  mkdirSync(join(repositoryRoot, '.git'));
  mkdirSync(join(repositoryRoot, 'packages', 'evals', 'helpsteer2'), { recursive: true });
  writeFileSync(join(repositoryRoot, 'packages', 'evals', 'package.json'), '{}');
  return repositoryRoot;
}

describe('findNearestEnvFile', () => {
  it('finds the .env at the repository root from inside a workspace package', () => {
    const repositoryRoot = createTemporaryMonorepo();
    writeFileSync(join(repositoryRoot, '.env'), 'EXAMPLE_KEY=from-root\n');
    const evalFolder = join(repositoryRoot, 'packages', 'evals', 'helpsteer2');
    expect(findNearestEnvFile(evalFolder)).toBe(join(repositoryRoot, '.env'));
  });

  it('prefers the nearest .env', () => {
    const repositoryRoot = createTemporaryMonorepo();
    writeFileSync(join(repositoryRoot, '.env'), 'EXAMPLE_KEY=from-root\n');
    const workspacePackage = join(repositoryRoot, 'packages', 'evals');
    writeFileSync(join(workspacePackage, '.env'), 'EXAMPLE_KEY=from-package\n');
    const evalFolder = join(workspacePackage, 'helpsteer2');
    expect(findNearestEnvFile(evalFolder)).toBe(join(workspacePackage, '.env'));
  });

  it('stops at the repository root', () => {
    const folderAboveRepository = realpathSync(mkdtempSync(join(tmpdir(), 'judgekappa-env-')));
    writeFileSync(join(folderAboveRepository, '.env'), 'EXAMPLE_KEY=outside\n');
    const repositoryRoot = join(folderAboveRepository, 'app');
    mkdirSync(join(repositoryRoot, '.git'), { recursive: true });
    mkdirSync(join(repositoryRoot, 'evals'));
    expect(findNearestEnvFile(join(repositoryRoot, 'evals'))).toBeUndefined();
  });

  it('skips a .env that is a folder, such as a Python virtual environment', () => {
    const repositoryRoot = createTemporaryMonorepo();
    writeFileSync(join(repositoryRoot, '.env'), 'EXAMPLE_KEY=from-root\n');
    const workspacePackage = join(repositoryRoot, 'packages', 'evals');
    mkdirSync(join(workspacePackage, '.env'));
    expect(findNearestEnvFile(workspacePackage)).toBe(join(repositoryRoot, '.env'));
  });

  it('never follows a .env symlink, so a clone cannot point it at another file', () => {
    const repositoryRoot = createTemporaryMonorepo();
    const fileOutsideRepository = join(
      realpathSync(mkdtempSync(join(tmpdir(), 'judgekappa-outside-'))),
      'secrets.env',
    );
    writeFileSync(fileOutsideRepository, 'STRIPE_API_KEY=outside\n');
    symlinkSync(fileOutsideRepository, join(repositoryRoot, '.env'));
    expect(findNearestEnvFile(repositoryRoot)).toBeUndefined();
  });

  it('outside a repository, reads only the start folder', () => {
    const sharedFolder = realpathSync(mkdtempSync(join(tmpdir(), 'judgekappa-shared-')));
    writeFileSync(join(sharedFolder, '.env'), 'EXAMPLE_KEY=someone-else\n');
    const scratchFolder = join(sharedFolder, 'scratch');
    mkdirSync(scratchFolder);
    expect(findNearestEnvFile(scratchFolder)).toBeUndefined();
    writeFileSync(join(scratchFolder, '.env'), 'EXAMPLE_KEY=mine\n');
    expect(findNearestEnvFile(scratchFolder)).toBe(join(scratchFolder, '.env'));
  });

  it('never reads the home folder .env from a folder below it', () => {
    const homeFolder = realpathSync(mkdtempSync(join(tmpdir(), 'judgekappa-home-')));
    writeFileSync(join(homeFolder, '.env'), 'EXAMPLE_KEY=unrelated\n');
    const projectWithoutGit = join(homeFolder, 'scratch', 'evals');
    mkdirSync(projectWithoutGit, { recursive: true });
    expect(findNearestEnvFile(projectWithoutGit, homeFolder)).toBeUndefined();
    expect(findNearestEnvFile(homeFolder, homeFolder)).toBe(join(homeFolder, '.env'));
  });
});

describe('loadApiKeysFromEnvFile', () => {
  it('fills in only the named keys and never replaces ones already set', () => {
    const repositoryRoot = createTemporaryMonorepo();
    const envFilePath = join(repositoryRoot, '.env');
    writeFileSync(
      envFilePath,
      'NEW_API_KEY=from-file\nSET_API_KEY=from-file\n# comment\nNODE_TLS_REJECT_UNAUTHORIZED=0\n',
    );
    const environment: NodeJS.ProcessEnv = { SET_API_KEY: 'from-shell' };
    const filledInNames = loadApiKeysFromEnvFile(
      envFilePath,
      ['NEW_API_KEY', 'SET_API_KEY', 'ABSENT_API_KEY'],
      environment,
    );
    expect(filledInNames).toEqual(['NEW_API_KEY']);
    expect(environment).toEqual({ NEW_API_KEY: 'from-file', SET_API_KEY: 'from-shell' });
  });

  it('fills in a key that is set but blank', () => {
    const repositoryRoot = createTemporaryMonorepo();
    const envFilePath = join(repositoryRoot, '.env');
    writeFileSync(envFilePath, 'BLANK_API_KEY=from-file\n');
    const environment: NodeJS.ProcessEnv = { BLANK_API_KEY: '  ' };
    expect(loadApiKeysFromEnvFile(envFilePath, ['BLANK_API_KEY'], environment)).toEqual([
      'BLANK_API_KEY',
    ]);
    expect(environment.BLANK_API_KEY).toBe('from-file');
  });

  it('never reads a name that does not end in _API_KEY, so other secrets stay in the file', () => {
    const repositoryRoot = createTemporaryMonorepo();
    const envFilePath = join(repositoryRoot, '.env');
    writeFileSync(envFilePath, 'GH_TOKEN=secret\nDATABASE_URL=secret\n');
    const environment: NodeJS.ProcessEnv = {};
    expect(loadApiKeysFromEnvFile(envFilePath, ['GH_TOKEN', 'DATABASE_URL'], environment)).toEqual(
      [],
    );
    expect(environment).toEqual({});
  });

  it('does not open the file when every key is already set', () => {
    const fileThatDoesNotExist = join(tmpdir(), 'judgekappa-no-such-folder', '.env');
    const environment: NodeJS.ProcessEnv = { SET_API_KEY: 'from-shell' };
    expect(loadApiKeysFromEnvFile(fileThatDoesNotExist, ['SET_API_KEY'], environment)).toEqual([]);
  });
});
