import { readFileSync } from 'node:fs';
import type { Command } from 'commander';
import { expect, it } from 'vitest';
import { createProgram } from '../../src/cli-program.js';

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
