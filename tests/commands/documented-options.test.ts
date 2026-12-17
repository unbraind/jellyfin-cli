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
