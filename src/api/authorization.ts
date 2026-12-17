import packageJson from '../../package.json' with { type: 'json' };

const clientIdentity = [
  'MediaBrowser Client="jellyfin-cli"',
  'Device="CLI"',
  'DeviceId="jellyfin-cli"',
  `Version="${packageJson.version}"`,
].join(', ');

/**
 * Builds Jellyfin's MediaBrowser header, whose quoted values the server URL-decodes.
 * @param token - An API key or session token. Password login sends identity alone.
 * @returns The Authorization header value.
 */
export function buildClientAuthorization(token?: string): string {
  return token ? `${clientIdentity}, Token="${encodeURIComponent(token)}"` : clientIdentity;
}
