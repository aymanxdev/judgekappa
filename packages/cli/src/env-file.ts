import {
  constants,
  closeSync,
  existsSync,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  realpathSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { ENV_FILE_KEY_NAME_PATTERN } from '@judgekappa/core';

/**
 * Inside a repository, looks in the start folder and each parent up to the
 * repository root (the folder with .git or pnpm-workspace.yaml), so a
 * workspace package still finds the .env at the root of its monorepo.
 * Outside a repository, only the start folder is read. The walk never climbs
 * into the home folder from below it, nor into a folder another user owns
 * (such as /tmp), and a .env must be a real file you own, never a symlink, so
 * a cloned repository cannot point it at ~/.env.
 */
export function findNearestEnvFile(
  startFolder: string,
  homeFolder: string = homedir(),
): string | undefined {
  const resolvedStartFolder = realPathOrResolved(startFolder);
  const repositoryRoot = findRepositoryRoot(resolvedStartFolder, realPathOrResolved(homeFolder));
  if (!isOwnedByCurrentUser(resolvedStartFolder)) {
    return undefined;
  }
  const foldersToSearch =
    repositoryRoot === undefined
      ? [resolvedStartFolder]
      : foldersFromStartUpToAncestor(resolvedStartFolder, repositoryRoot);
  return foldersToSearch
    .map((folder) => join(folder, '.env'))
    .find(isRegularFileOwnedByCurrentUser);
}

/**
 * Fills in only the named API key variables that are missing or blank, so a
 * .env in a cloned repository cannot change anything else about the process
 * (NODE_TLS_REJECT_UNAUTHORIZED, for example). Only names ending in _API_KEY
 * are ever read, so a judges.yaml cannot pull another secret such as GH_TOKEN
 * out of the file. The file is not opened when nothing is missing. Returns the
 * names it filled in; values are never returned.
 */
export function loadApiKeysFromEnvFile(
  envFilePath: string,
  apiKeyNames: ReadonlyArray<string>,
  environment: NodeJS.ProcessEnv,
): string[] {
  const missingKeyNames = apiKeyNames.filter(
    (apiKeyName) =>
      ENV_FILE_KEY_NAME_PATTERN.test(apiKeyName) && (environment[apiKeyName] ?? '').trim() === '',
  );
  if (missingKeyNames.length === 0) {
    return [];
  }
  const variablesInFile = parseEnv(readEnvFileOwnedByCurrentUser(envFilePath));
  const filledInNames: string[] = [];
  for (const apiKeyName of missingKeyNames) {
    const valueInFile = variablesInFile[apiKeyName];
    if (valueInFile !== undefined && valueInFile.trim() !== '') {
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
    if (reachedHomeFromBelow || !isOwnedByCurrentUser(currentFolder)) {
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

function realPathOrResolved(folder: string): string {
  const resolvedFolder = resolve(folder);
  return existsSync(resolvedFolder) ? realpathSync(resolvedFolder) : resolvedFolder;
}

/** lstat, not stat, so a symlink is never followed. */
function isRegularFileOwnedByCurrentUser(path: string): boolean {
  const fileStatus = lstatSync(path, { throwIfNoEntry: false });
  return (fileStatus?.isFile() ?? false) && isOwnedByCurrentUser(path);
}

function isOwnedByCurrentUser(path: string): boolean {
  // Windows has no user ids; ownership checks only apply where they exist.
  if (process.getuid === undefined) {
    return true;
  }
  const pathStatus = lstatSync(path, { throwIfNoEntry: false });
  return pathStatus !== undefined && pathStatus.uid === process.getuid();
}

/**
 * Opens the file once and checks that very file, so it cannot be swapped for
 * a symlink or another file between the check and the read.
 */
function readEnvFileOwnedByCurrentUser(envFilePath: string): string {
  // O_NOFOLLOW refuses a symlink; it is undefined on Windows, where 0 adds nothing.
  const fileDescriptor = openSync(envFilePath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const openedFileStatus = fstatSync(fileDescriptor);
    const ownedByCurrentUser =
      process.getuid === undefined || openedFileStatus.uid === process.getuid();
    if (!openedFileStatus.isFile() || !ownedByCurrentUser) {
      throw new Error('not a regular file owned by you');
    }
    return readFileSync(fileDescriptor, 'utf8');
  } finally {
    closeSync(fileDescriptor);
  }
}
