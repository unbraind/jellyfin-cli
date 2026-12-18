import { expect, it } from 'vitest';

it.skipIf(process.platform === 'win32').each([
  'interrupt',
  'eof',
  'hangup',
  'sighup',
  'output-hangup',
  'signal',
  'raw-signal',
  'no',
  'yes',
])('completes the optional GitHub star prompt in a PTY (%s)', async (mode) => {
  const fixture = 'tests/fixtures/github-star-terminal.ts';
  const runtime = process.versions.bun
    ? [process.execPath, fixture]
    : [process.execPath, '--import', 'tsx', fixture];
  const child = Bun.spawn(['python3', 'tests/fixtures/github-star-terminal.py', mode, 'source', ...runtime], {
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [diagnostic, code] = await Promise.all([new Response(child.stderr).text(), child.exited]);
  expect(code, diagnostic).toBe(0);
}, 40000);
