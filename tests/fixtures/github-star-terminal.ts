import { isatty } from 'node:tty';
import { createProgram } from '../../src/cli-program.js';
import { promptGithubStar } from '../../src/utils/github-star.js';

if (process.stdin.isTTY && process.env.STAR_TERMINAL_START_RAW === '1') {
  process.stdin.setRawMode(true);
}

/** Reports the state before runtime shutdown can reset the terminal. */
function terminalState(): string {
  const { stdin: input } = process;
  if (!isatty(input.fd)) return 'detached';
  return input.isRaw ? 'raw' : 'cooked';
}

const program = createProgram({
  async promptGithubStar() {
    await promptGithubStar();
    process.stderr.write(`star hook completed: ${terminalState()}\n`);
  },
});

program.parse();
process.exitCode = Number(process.env.STAR_TERMINAL_EXIT_CODE);
