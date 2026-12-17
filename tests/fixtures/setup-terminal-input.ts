import { stdin } from 'node:process';

let inputEnded = false;
stdin.once('end', () => {
  inputEnded = true;
});

process.on('exit', () => {
  // The runtime can reset raw mode as it exits, before the PTY parent can inspect it.
  if (stdin.isRaw && !inputEnded) {
    throw new Error('Setup left stdin in raw mode before process exit.');
  }
});

stdin.on('keypress', (character: string | undefined) => {
  if (character === '!') stdin.emit('error', new Error('Synthetic setup input failure.'));
});
