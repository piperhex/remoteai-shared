const CDN = 'https://persistent.oaistatic.com/codex-app-prod/';
const RELEASE_MANIFEST = CDN + 'windows-release.json';
const INVALID_RELEASE = 'client.downloads.browser.failed';
export type InstallerArch = 'x64' | 'arm64';
export interface InstallerRelease {
  readonly arch: InstallerArch;
  readonly version: string;
  readonly url: string;
}

export function msixVersionParts(value: unknown) {
  if (typeof value !== 'string' || !/^\d{1,5}(\.\d{1,5}){3}$/.test(value)) return null;
  const parts = value.split('.').map(Number);
  return parts.every(part => part <= 65535) ? parts : null;
}

export function isInstallerUrl(url: string) {
  if (!url.startsWith(CDN)) return false;
  // Keep existing unversioned download records resumable.
  const match = /^(?:releases\/([^/]+)\/)?ChatGPT-(x64|arm64)\.msix$/.exec(url.slice(CDN.length));
  return !!match && (!match[1] || !!msixVersionParts(match[1]));
}

export function isValidInstaller({ arch, version, url }: InstallerRelease) {
  return (arch === 'x64' || arch === 'arm64') && !!msixVersionParts(version)
    && url === `${CDN}releases/${version}/ChatGPT-${arch}.msix`;
}

export function selectInstaller(manifest: unknown, arch: InstallerArch): InstallerRelease | null {
  if (!manifest || typeof manifest !== 'object' || !('schemaVersion' in manifest) || manifest.schemaVersion !== 1
    || ('packageIdentity' in manifest && manifest.packageIdentity !== 'OpenAI.Codex')
    || !('packageVersion' in manifest) || typeof manifest.packageVersion !== 'string'
    || !('packages' in manifest) || !Array.isArray(manifest.packages)) return null;
  const [entry, ...duplicates] = manifest.packages.filter(item => item?.architecture === arch);
  if (!entry || duplicates.length || typeof entry.downloadUrl !== 'string') return null;
  const release = { arch, version: manifest.packageVersion, url: entry.downloadUrl };
  return isValidInstaller(release) ? release : null;
}

export async function latestInstaller(arch: InstallerArch, signal = AbortSignal.timeout(15_000)) {
  const response = await fetch(RELEASE_MANIFEST, { credentials: 'omit', redirect: 'error',
    referrerPolicy: 'no-referrer', signal });
  if (!response.ok) throw new Error(INVALID_RELEASE);
  return selectInstaller(await response.json(), arch);
}

type WindowsInstaller = InstallerArch | 'choose' | null;
interface BrowserPlatform {
  platform: string;
  userAgent: string;
  userAgentData?: {
    platform: string;
    getHighEntropyValues?: (keys: string[]) => Promise<{ architecture?: string; bitness?: string; wow64?: boolean }>;
  };
}

export async function windowsInstaller(browser: BrowserPlatform, buildArch?: string): Promise<WindowsInstaller> {
  const hints = browser.userAgentData;
  const platform = hints?.platform || browser.platform;
  const windows = platform ? /^Win/i.test(platform) : /Windows NT/i.test(browser.userAgent);
  if (!windows) return null;
  // Windows browsers can report x64 in the user agent even on ARM. Prefer OS architecture hints.
  const cpu = await hints?.getHighEntropyValues?.(['architecture', 'bitness', 'wow64']).catch(() => undefined);
  if (cpu?.architecture === 'arm' && cpu.bitness === '64') return 'arm64';
  if (cpu?.architecture === 'x86' && (cpu.bitness === '64' || cpu.wow64)) return 'x64';
  if (cpu?.bitness === '32' && cpu.wow64 === false) return null;
  if (buildArch === 'aarch64' || buildArch === 'arm64') return 'arm64';
  if (buildArch === 'x86_64' || buildArch === 'x64') return 'x64';
  if (/arm64|aarch64/i.test(browser.userAgent)) return 'arm64';
  return 'choose';
}
