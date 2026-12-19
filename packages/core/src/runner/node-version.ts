/**
 * Node 26.0.0 to 26.15.0 have a critical JSON.parse flaw (CVE-2026-143945)
 * that can run code from crafted JSON. judgekappa parses JSON from model
 * servers and from shared run files, so it refuses to run on those versions.
 * Returns why this Node version is refused, or undefined when it is fine.
 */
export function problemWithNodeVersion(nodeVersion: string): string | undefined {
  const [major = 0, minor = 0, patch = 0] = nodeVersion
    .replace(/^v/, '')
    .split('.')
    .map((versionPart) => Number.parseInt(versionPart, 10));
  const hasJsonParseFlaw = major === 26 && (minor < 15 || (minor === 15 && patch < 1));
  if (!hasJsonParseFlaw) {
    return undefined;
  }
  return `Node ${nodeVersion} has a critical JSON.parse security flaw (CVE-2026-143945), so judgekappa will not run on it. Update to Node 26.15.1 or newer, or use Node 22 or 24.`;
}
