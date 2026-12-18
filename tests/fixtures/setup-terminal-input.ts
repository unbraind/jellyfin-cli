import { stdin, stdout } from 'node:process';
import { isatty } from 'node:tty';

process.on('exit', () => {
  // The runtime can reset raw mode as it exits, before the PTY parent can inspect it.
  if (stdin.isRaw && isatty(stdin.fd)) {
    throw new Error('Setup left stdin in raw mode before process exit.');
  }
});

stdin.on('keypress', (character: string | undefined) => {
  if (character !== '!') return;
  const mode = process.env.SETUP_TERMINAL_ERROR;
  const stream = mode?.startsWith('output') ? stdout : stdin;
  const code = mode === 'input-epipe' ? 'EPIPE' : mode === 'output-reset' ? 'ECONNRESET' : 'EINVAL';
  stream.emit('error', Object.assign(new Error('Synthetic setup stream failure.'), { code }));
});
