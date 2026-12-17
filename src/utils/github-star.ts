import { spawnSync } from 'node:child_process';
import { closeSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { isatty } from 'node:tty';
import { isGithubStarPrompted, isGithubStarred, markGithubStarPrompted, markGithubStarred } from './config.js';

const REPO = 'unbraind/jellyfin-cli';
const REPO_URL = 'https://github.com/unbraind/jellyfin-cli';

function ghSpawn(args: string[]): boolean {
  const result = spawnSync('gh', args, { stdio: 'pipe', timeout: 5000 });
  return result.status === 0 && !result.error;
}

function isGhAvailable(): boolean {
  return ghSpawn(['--version']);
}

function isGhLoggedIn(): boolean {
  return ghSpawn(['auth', 'status']);
}

function isRepoStarred(): boolean {
  return ghSpawn(['api', `user/starred/${REPO}`]);
}

function starRepo(): boolean {
  return ghSpawn(['api', '--method', 'PUT', `user/starred/${REPO}`]);
}

/**
 * Checks whether stdin and stdout can still support an interactive prompt.
 * @returns Whether the command can ask for an answer.
 */
function canPrompt(): boolean {
  const { stdin: input, stdout: output } = process;
  return Boolean(input.isTTY && output.isTTY && !input.readableEnded && !input.destroyed);
}

/**
 * Closes a hung-up terminal before older Node versions try to reset it on exit.
 * @param fd - The descriptor that previously referred to the input terminal.
 */
function closeDetachedTerminal(fd: number): void {
  try {
    closeSync(fd);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EBADF') throw error;
  }
}

/**
 * Reads an answer and restores terminal mode after an answer or dismissal.
 * @param question - Text displayed while waiting for input.
 * @returns The trimmed answer, or undefined if the prompt was dismissed.
 */
async function prompt(question: string): Promise<string | undefined> {
  const { stdin: input, stdout: output } = process;
  const wasRaw = input.isRaw;
  const wasTTY = isatty(input.fd);
  const terminalDisconnected = (): boolean => wasTTY && !isatty(input.fd);
  const rl = createInterface({ input, output });
  const controller = new AbortController();
  const dismiss = (): void => controller.abort();
  let inputError: Error | undefined;
  const onError = (error: Error): void => {
    // A PTY hangup can invalidate stdin before the runtime reports EOF.
    if (!terminalDisconnected()) inputError = error;
    dismiss();
  };

  input.once('close', dismiss);
  process.once('SIGINT', dismiss);
  rl.once('SIGINT', dismiss);
  rl.once('close', dismiss);
  rl.on('error', onError);
  try {
    return (await rl.question(question, { signal: controller.signal })).trim();
  } catch (error) {
    if (inputError) throw inputError;
    if (!controller.signal.aborted) throw error;
    return undefined;
  } finally {
    input.removeListener('close', dismiss);
    process.removeListener('SIGINT', dismiss);
    rl.removeListener('SIGINT', dismiss);
    rl.removeListener('close', dismiss);
    rl.close();
    rl.removeListener('error', onError);
    if (terminalDisconnected()) {
      closeDetachedTerminal(input.fd);
    } else if (input.isRaw !== wasRaw) {
      input.setRawMode(wasRaw ?? false);
    }
  }
}

function printManualStarMessage(reason: string): void {
  console.log(`\n⭐  If you find jellyfin-cli useful, please star it on GitHub!`);
  console.log(`   ${reason}`);
  console.log(`   ${REPO_URL}\n`);
}

/**
 * Checks if the user has starred the jellyfin-cli GitHub repo and prompts them
 * to do so if they haven't. Only runs when:
 * - Terminal is interactive (TTY)
 * - `gh` CLI is available and authenticated
 * - The repo has not been starred yet
 */
export async function promptGithubStar(): Promise<void> {
  if (!canPrompt()) return;

  // Check local cache first to avoid slow API calls on every run.
  if (isGithubStarred() || isGithubStarPrompted()) return;

  // gh CLI must be available and authenticated.
  if (!isGhAvailable()) {
    printManualStarMessage('gh is not installed, so open this link manually:');
    markGithubStarPrompted();
    return;
  }
  if (!isGhLoggedIn()) {
    printManualStarMessage('gh is not authenticated, so open this link manually:');
    markGithubStarPrompted();
    return;
  }

  // Check the actual star status via GitHub API.
  if (isRepoStarred()) {
    markGithubStarred();
    markGithubStarPrompted();
    return;
  }

  // Prompt the user
  console.log(`\n⭐  If you find jellyfin-cli useful, please star it on GitHub!`);
  console.log(`   ${REPO_URL}\n`);
  const answer = await prompt('   Star the repo now with gh? [Y/n] ');
  if (answer === undefined) return;

  if (!answer || answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes') {
    if (starRepo()) {
      console.log('   ✓ Starred! Thank you — it really helps 🙏\n');
      markGithubStarred();
      markGithubStarPrompted();
    } else {
      console.log(`   Could not star automatically. Visit: ${REPO_URL}\n`);
      markGithubStarPrompted();
    }
  } else {
    console.log(`   No problem! You can star later at: ${REPO_URL}\n`);
    markGithubStarPrompted();
  }
}
