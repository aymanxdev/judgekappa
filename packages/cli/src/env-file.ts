import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { CliError } from './io.js';

/**
 * Inside a repository, looks in the start folder and each parent up to the
 * repository root (the folder with .git or pnpm-workspace.yaml), so a
 * workspace package still finds the .env at the root of its monorepo.
 * Outside a repository, only the start folder is read, so shared folders such
 * as /tmp and an unrelated ~/.env are never picked up.
 */
export function findNearestEnvFile(
  startFolder: string,
  homeFolder: string = homedir(),
): string | undefined {
  const resolvedStartFolder = resolve(startFolder);
  const repositoryRoot = findRepositoryRoot(resolvedStartFolder, resolve(homeFolder));
  const foldersToSearch =
    repositoryRoot === undefined
      ? [resolvedStartFolder]
      : foldersFromStartUpToAncestor(resolvedStartFolder, repositoryRoot);
  return foldersToSearch.map((folder) => join(folder, '.env')).find(isRegularFile);
}

/**
 * Fills in only the named API key variables, and only those not already set,
 * so a .env in a cloned repository cannot change anything else about the
 * process (NODE_TLS_REJECT_UNAUTHORIZED, for example). Returns the names it
 * filled in; values are never returned.
 */
export function loadApiKeysFromEnvFile(
  envFilePath: string,
  apiKeyNames: ReadonlyArray<string>,
  environment: NodeJS.ProcessEnv,
): string[] {
  let envFileContents: string;
  try {
    envFileContents = readFileSync(envFilePath, 'utf8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CliError(`cannot read ${envFilePath}: ${reason}`);
  }
  const variablesInFile = parseEnv(envFileContents);
  const filledInNames: string[] = [];
  for (const apiKeyName of apiKeyNames) {
    const valueInFile = variablesInFile[apiKeyName];
    if (environment[apiKeyName] === undefined && valueInFile !== undefined) {
      environment[apiKeyName] = valueInFile;
      filledInNames.push(apiKeyName);
    }
  }
  return filledInNames;
}

function findRepositoryRoot(startFolder: string, homeFolder: string): string | undefined {
  let currentFolder = startFolder;
  let previousFolder = '';
  // The parent of the filesystem root is the root itself, which ends the walk.
  while (currentFolder !== previousFolder) {
    const reachedHomeFromBelow = currentFolder === homeFolder && currentFolder !== startFolder;
    if (reachedHomeFromBelow) {
      return undefined;
    }
    const isRepositoryRoot =
      existsSync(join(currentFolder, '.git')) ||
      existsSync(join(currentFolder, 'pnpm-workspace.yaml'));
    if (isRepositoryRoot) {
      return currentFolder;
    }
    previousFolder = currentFolder;
    currentFolder = dirname(currentFolder);
  }
  return undefined;
}

function foldersFromStartUpToAncestor(startFolder: string, ancestorFolder: string): string[] {
  const folders = [startFolder];
  let currentFolder = startFolder;
  while (currentFolder !== ancestorFolder && currentFolder !== dirname(currentFolder)) {
    currentFolder = dirname(currentFolder);
    folders.push(currentFolder);
  }
  return folders;
}

function isRegularFile(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}
