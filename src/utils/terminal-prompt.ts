import { closeSync } from 'node:fs';
import { constants } from 'node:os';
import { stdin, stdout, stderr } from 'node:process';
import { createInterface, type Interface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { isatty } from 'node:tty';

/**
 * Recognizes transport errors that end an interactive terminal session.
 * @param error - Error from terminal I/O.
 * @returns Whether the error represents a hangup.
 */
function isHangup(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  return code === 'EIO' || code === 'EPIPE' || code === 'ECONNRESET';
}

/**
 * Releases a disconnected TTY before Node tries to restore its saved settings at exit.
 * @param fd - The descriptor that referred to the TTY when the prompt began.
 */
function closeDetachedTerminal(fd: number): void {
  if (isatty(fd)) return;
  try {
    closeSync(fd);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EBADF') throw error;
  }
}

/**
 * Reads one answer, returning undefined for interrupt, EOF, or terminal hangup.
 * @param question - Text displayed while waiting for input.
 * @param hidden - Whether terminal echo should be suppressed.
 * @returns The answer as entered, or undefined if the prompt was dismissed.
 */
export async function readTerminalAnswer(question: string, hidden = false): Promise<string | undefined> {
  const terminalFds = [stdin.fd, stdout.fd, stderr.fd].filter(isatty);
  const inputTTY = terminalFds.includes(stdin.fd);
  const outputTTY = terminalFds.includes(stdout.fd);
  const wasRaw = stdin.isRaw;
  const inputClosedAtStart = stdin.closed;
  const outputClosedAtStart = stdout.closed;
  const controller = new AbortController();
  const dismiss = (): void => controller.abort();
  let failure: unknown;
  const handleError = (error: unknown, tty: boolean): void => {
    if (!tty || !isHangup(error)) failure ??= error;
    dismiss();
  };
  const onInputError = (error: unknown): void => {
    // Bun reports a raw-mode ioctl error without an errno code.
    const rawModeHangup = inputTTY && !isatty(stdin.fd) && error instanceof Error
      && error.message === `setRawMode failed with errno: ${constants.errno.EIO}`;
    if (rawModeHangup) dismiss();
    else handleError(error, inputTTY);
  };
  const onOutputError = (error: Error): void => handleError(error, outputTTY);
  let inputClosed!: () => void;
  let outputClosed!: () => void;
  const inputDone = new Promise<void>((resolve) => { inputClosed = resolve; });
  const outputDone = new Promise<void>((resolve) => { outputClosed = resolve; });

  // Own both error listeners before readline begins reading and until its
  // pending stream errors have been delivered, even after readline closes.
  stdin.on('error', onInputError);
  stdout.on('error', onOutputError);
  stdin.once('close', inputClosed);
  stdin.once('close', dismiss);
  stdout.once('close', outputClosed);
  process.on('SIGINT', dismiss);
  if (inputTTY || outputTTY) process.on('SIGHUP', dismiss);

  let rl: Interface | undefined;
  let answer: string | undefined;
  try {
    const output = hidden ? new Writable({ write(_chunk, _encoding, done) { done(); } }) : stdout;
    rl = createInterface({ input: stdin, output, terminal: stdin.isTTY });
    rl.on('error', onInputError);
    rl.once('SIGINT', dismiss);
    rl.once('close', dismiss);
    if (hidden) stdout.write(question);
    answer = await rl.question(hidden ? '' : question, { signal: controller.signal });
  } catch (error) {
    if (!controller.signal.aborted || !(error instanceof Error) || error.name !== 'AbortError') {
      handleError(error, inputTTY || outputTTY);
    }
  } finally {
    rl?.removeListener('close', dismiss);
    try {
      rl?.close();
      if (stdin.isTTY && isatty(stdin.fd) && stdin.isRaw !== wasRaw) {
        stdin.setRawMode(wasRaw ?? false);
      }
    } catch (error) {
      onInputError(error);
    }
    try {
      const inputDetached = inputTTY && !isatty(stdin.fd);
      const outputDetached = outputTTY && !isatty(stdout.fd);
      if (inputDetached || outputDetached) dismiss();
      if (inputDetached) stdin.destroy();
      if (outputDetached) stdout.destroy();
      if (hidden && !outputDetached && !stdout.destroyed) {
        await new Promise<void>((resolve) => {
          stdout.write('\n', (error) => {
            if (error) onOutputError(error);
            resolve();
          });
        });
      }
      if (stdin.destroyed && !inputClosedAtStart) await inputDone;
      if ((outputDetached || stdout.destroyed) && !outputClosedAtStart) await outputDone;
      for (const fd of terminalFds) closeDetachedTerminal(fd);
    } finally {
      rl?.removeListener('SIGINT', dismiss);
      rl?.removeListener('error', onInputError);
      stdin.removeListener('error', onInputError);
      stdout.removeListener('error', onOutputError);
      stdin.removeListener('close', inputClosed);
      stdin.removeListener('close', dismiss);
      stdout.removeListener('close', outputClosed);
      process.removeListener('SIGINT', dismiss);
      process.removeListener('SIGHUP', dismiss);
    }
  }

  if (failure !== undefined) throw failure;
  return controller.signal.aborted ? undefined : answer;
}
