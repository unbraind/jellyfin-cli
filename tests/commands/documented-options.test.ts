import { readdirSync, readFileSync } from 'node:fs';
import type { Command } from 'commander';
import { expect, it } from 'vitest';
import { createProgram } from '../../src/cli-program.js';
import { READ_ONLY_ALLOWED } from '../../src/utils/read-only-policy.js';

/**
 * Finds the command invoked by a reference example.
 * @param root - The production Commander tree.
 * @param example - An invocation as written in the API reference.
 * @returns The command, or undefined for a missing command.
 */
function findCommand(root: Command, example: string): Command | undefined {
  let command = root;
  for (const token of example.split(/\s+/).slice(1)) {
    if (/^[-<[{'"]/.test(token)) break;
    const subcommand = command.commands.find((child) =>
      child.name() === token || child.aliases().includes(token),
    );
    if (!subcommand) return command.commands.length === 0 ? command : undefined;
    command = subcommand;
  }
  return command;
}

it('keeps API reference examples and option tables aligned with Commander help', () => {
  const program = createProgram();
  const markdown = readFileSync('docs/api.md', 'utf8');
  const gaps: string[] = [];
  let examples = 0;
  for (const block of markdown.split(/^#{1,6} /m).slice(1)) {
    const [heading = ''] = block.split('\n', 1);
    const commands = [...block.matchAll(/^jf .+$/gm)].map(([line]) => line.split(/\s+#/)[0] ?? '');
    const tableFlags = [...block.matchAll(/^\|\s*\x60(-[^\x60]+)\x60\s*\|/gm)]
      .flatMap(([, cell = '']) => [...cell.matchAll(/(?:^|[\s,])(-{1,2}[\w-]+)/g)])
      .map(([, flag]) => flag);
    examples += commands.length;
    const tableCommand = heading === 'Global Options' ? 'jf' : (commands.length === 1
      ? commands[0] : 'jf ' + heading);
    const invocations = new Set(commands);
    if (tableCommand && tableFlags.length > 0) invocations.add(tableCommand);
    for (const example of invocations) {
      const command = findCommand(program, example);
      if (!command) {
        gaps.push(heading + ': missing command for ' + example);
        continue;
      }
      const helpFlags = new Set(command.helpInformation().split('\n')
        .filter((line) => /^\s+-/.test(line))
        .flatMap((line) => line.trim().split(/\s{2,}/)[0]?.match(/-{1,2}[\w-]+/g) ?? []));
      const exampleFlags = [...example.matchAll(/(?:\s|\[)(-{1,2}[\w-]+)/g)]
        .map(([, flag]) => flag);
      for (const flag of new Set([...exampleFlags, ...(example === tableCommand ? tableFlags : [])])) {
        if (flag && !helpFlags.has(flag)) gaps.push(heading + ': ' + flag + ' absent from help');
      }
    }
  }
  expect(examples).toBeGreaterThan(400);
  expect(gaps).toEqual([]);
});

it('keeps retired Live TV routes out of request wrappers, help, and documentation', () => {
  const program = createProgram();
  const apiReference = readFileSync('docs/api.md', 'utf8');
  const commandIndex = readFileSync('docs/README.md', 'utf8');
  for (const [group, name] of [['livetv', 'recording-groups'], ['livetv-admin', 'series-recordings']]) {
    expect(findCommand(program, `jf ${group} ${name}`)).toBeUndefined();
    expect(READ_ONLY_ALLOWED.has(`${group} ${name}`)).toBe(false);
    expect(apiReference).not.toContain(`${group} ${name}`);
    expect(commandIndex).not.toContain(`${group} ${name}`);
  }
  for (const file of readdirSync('src/api').filter((name) => name.endsWith('.ts'))) {
    expect(readFileSync('src/api/' + file, 'utf8')).not.toMatch(/\/LiveTv\/Recordings\/(Groups|Series)\b/i);
  }
});

it('documents the required device and playback session for the 10.11 compatibility route', () => {
  const program = createProgram();
  const cancel = findCommand(program, 'jf videos cancel-transcoding');
  expect(cancel?.options.filter((option) => option.mandatory).map((option) => option.long))
    .toEqual(['--device', '--play-session-id']);
  expect(cancel?.helpInformation()).toContain('Jellyfin 10.11 compatibility');
  const docs = readFileSync('docs/api.md', 'utf8');
  expect(docs).toContain('jf videos cancel-transcoding --device <id> --play-session-id <id>');
  expect(docs).toContain('Jellyfin 12.4.0 stable OpenAPI omits this compatibility endpoint');
  expect(docs).not.toContain('--network-path');
  expect(findCommand(program, 'jf library add-path')?.helpInformation()).not.toContain('--network-path');
});

it('documents whole-library plugin scope and mandatory confirmation for all four actions', () => {
  const program = createProgram();
  const apiReference = readFileSync('docs/api.md', 'utf8');
  const commandIndex = readFileSync('docs/README.md', 'utf8');
  for (const action of ['merge-episodes', 'merge-movies', 'split-episodes', 'split-movies']) {
    const example = 'jf videos ' + action;
    const command = findCommand(program, example);
    expect(command?.registeredArguments).toEqual([]);
    expect(command?.options.filter((option) => option.mandatory).map((option) => option.long)).toEqual(['--confirm']);
    const help = command?.helpInformation().replace(/\s+/g, ' ');
    expect(help).toContain('library-wide');
    expect(help).toContain('Merge Versions plugin');
    expect(apiReference).toContain(example + ' --confirm');
    expect(commandIndex).toContain(example + ' --confirm');
  }
  for (const version of ['10.11.0.1', '12.0.0', '12.0.1']) {
    expect(apiReference).toContain('Plugin ' + version + ' controller');
  }
  expect(apiReference).toContain('bodyless POSTs');
});

it('explains HLS route compatibility and full configuration replacement', () => {
  const program = createProgram();
  const apiReference = readFileSync('docs/api.md', 'utf8');
  expect(apiReference).toContain('Jellyfin 10.11.11 controller | Jellyfin 12.4.0 stable OpenAPI');
  expect(apiReference).toContain('Playback on Jellyfin 12.4.0\nis unverified for all five shapes');
  expect(apiReference).toContain('the handler rejects the `.m3u8` extension with HTTP 400');
  expect(apiReference).toContain('forwards all fields from supplied JSON');
  expect(apiReference).toContain('A partial object can reset omitted');
  const legacyHelp = findCommand(program, 'jf media hls-legacy-url')?.helpInformation();
  expect(legacyHelp).toContain('10.11.11 rejects it');
  expect(legacyHelp).not.toContain('--media-source');
  expect(findCommand(program, 'jf media hls-audio-segment-url')?.helpInformation()).not.toContain('--max-bitrate');
  expect(findCommand(program, 'jf system update-config')?.helpInformation()).toContain('Replace server application configuration');
});

it('keeps the typed configuration aligned with the reviewed metadata path fields', () => {
  const declaration = readFileSync('src/types/server.ts', 'utf8');
  expect(declaration).toMatch(/^\s+MetadataPath\?: string \| null;/m);
  expect(declaration).not.toMatch(/^\s+MetadataNetworkPath\??:/m);
});

it('documents URL printer prerequisites and controller-specific query changes', () => {
  const program = createProgram();
  const apiReference = readFileSync('docs/api.md', 'utf8');
  for (const example of ['jf media item-file-url', 'jf items download-url']) {
    const help = findCommand(program, example)?.helpInformation().replace(/\s+/g, ' ');
    expect(help).toContain('requires an API key or username and password');
    expect(help).toContain('ApiKey query credential');
  }
  for (const example of ['jf trickplay hls-url', 'jf trickplay tile-url']) {
    expect(findCommand(program, example)?.helpInformation()).toContain('authenticate when fetching it');
  }
  expect(findCommand(program, 'jf media kodi-strm-url')?.helpInformation()).toContain('requires a server that provides this route');
  expect(findCommand(program, 'jf media audio-stream-url')?.helpInformation()).toContain('direct streams only');
  expect(apiReference).toContain('URL printers never\ndiscover users');
  expect(apiReference).toContain('Jellyfin 10.11.11 and 12.4.0 accept `ApiKey` with legacy authorization disabled.');
  expect(apiReference).toContain('sets `videoBitRate`');
  expect(apiReference).toContain('sets `audioBitRate`');
  expect(apiReference).toContain('audio accepts `maxStreamingBitrate` and an optional configured `userId`');
  expect(apiReference).toContain('Width appears in the\nroute and `mediaSourceId` is the optional query parameter.');
});
