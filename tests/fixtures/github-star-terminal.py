"""Drive the optional star prompt through real Unix PTYs with an isolated gh stub."""
import json
import os
from pathlib import Path
import pty
import re
import select
import resource
import signal
import subprocess
import sys
import tempfile
import termios
import time

PROMPT = b"   Star the repo now with gh? [Y/n] "
LOOKUP = "api user/starred/unbraind/jellyfin-cli"
STAR = "api --method PUT user/starred/unbraind/jellyfin-cli"
BANNER = ("\n⭐  If you find jellyfin-cli useful, please star it on GitHub!\n"
          "   https://github.com/unbraind/jellyfin-cli\n\n").encode()


def read_terminal(master, output):
    """Drain available output while leaving the slave open for termios checks."""
    if select.select([master], [], [], 0.05)[0]:
        output.extend(os.read(master, 65536))


def exercise(command, mode, installed):
    """Compare command output and status before and after the optional prompt."""
    with tempfile.TemporaryDirectory(prefix="jf-star-terminal-") as root:
        home, bin_dir, calls = (Path(root) / name for name in ("home", "bin", "calls"))
        home.mkdir()
        bin_dir.mkdir()
        stub = bin_dir / "gh"
        stub.write_text(
            '#!/bin/sh\nprintf "%s\\n" "$*" >> "$STAR_TERMINAL_GH_LOG"\n'
            'case "$*" in\n'
            '  --version|"auth status"|"api --method PUT user/starred/unbraind/jellyfin-cli") exit 0 ;;\n'
            '  *) exit 1 ;;\nesac\n',
            encoding="utf-8",
        )
        stub.chmod(0o755)
        env = {key: value for key, value in os.environ.items()
               if not key.startswith(("JELLYFIN_", "JF_", "GH_", "GITHUB_"))}
        env.update(HOME=str(home), XDG_CONFIG_HOME=str(home), JELLYFIN_CONFIG_DIR=str(home),
                   PATH=str(bin_dir) + os.pathsep + env.get("PATH", os.defpath),
                   STAR_TERMINAL_GH_LOG=str(calls),
                   STAR_TERMINAL_EXIT_CODE="7" if not installed and mode in ("signal", "sighup", "hangup", "output-hangup") else "0",
                   STAR_TERMINAL_START_RAW="1" if mode == "raw-signal" else "0")
        args = command + ["config", "list", "--format", "toon" if mode == "eof" else "json"]
        baseline = subprocess.run(args, stdin=subprocess.DEVNULL, capture_output=True, env=env, timeout=15)
        assert not calls.exists(), "A noninteractive command invoked gh"
        output = bytearray()
        master, slave = pty.openpty()
        # Exercise stdin and stdout failures independently, plus a shared controlling PTY.
        split = mode in ("hangup", "output-hangup")
        out_master, out_slave = pty.openpty() if split else (master, slave)
        initial = termios.tcgetattr(slave)
        output_initial = termios.tcgetattr(out_slave)
        if mode == "sighup":
            args = [sys.executable, str(Path(__file__).with_name("controlling-terminal.py")), *args]
        try:
            with subprocess.Popen(args, stdin=slave, stdout=out_slave, stderr=subprocess.PIPE, env=env) as proc:
                try:
                    deadline = time.monotonic() + 15
                    while PROMPT not in output and proc.poll() is None and time.monotonic() < deadline:
                        read_terminal(out_master, output)
                    assert PROMPT in output, f"{mode}: prompt missing from {output!r}"
                    assert termios.tcgetattr(slave) != initial, "Prompt did not enter raw mode"
                    if mode in ("hangup", "sighup"):
                        os.close(master)
                        master = None
                        if not split:
                            out_master = None
                    elif mode == "output-hangup":
                        os.close(out_master)
                        out_master = None
                        # Readline redraws this input to the now-disconnected stdout.
                        os.write(master, b"x")
                    elif mode in ("signal", "raw-signal"):
                        proc.send_signal(signal.SIGINT)
                    else:
                        os.write(master, {"interrupt": b"\x03", "eof": b"\x04", "no": b"n\r", "yes": b"\r"}[mode])
                    _, diagnostic = proc.communicate(timeout=5)
                    if out_master is not None:
                        read_terminal(out_master, output)
                finally:
                    if proc.poll() is None:
                        proc.kill()
                        proc.wait()
            assert proc.returncode == baseline.returncode, (mode, proc.returncode, diagnostic)
            text = re.sub(rb"\x1b\[\d*[GJ]", b"", output.replace(b"\r\n", b"\n"))
            assert text.partition(PROMPT)[0] == baseline.stdout + BANNER, (mode, text, baseline.stdout)
            if master is not None:
                assert termios.tcgetattr(slave) == initial, f"{mode}: stdin modes were not restored"
            if out_master is not None:
                assert termios.tcgetattr(out_slave) == output_initial, f"{mode}: stdout modes changed"
            expected_calls = ["--version", "auth status", LOOKUP]
            if mode == "yes":
                expected_calls.append(STAR)
            assert calls.read_text(encoding="utf-8").splitlines() == expected_calls, mode
            settings = home / "settings.json"
            if mode in ("yes", "no"):
                cache = json.loads(settings.read_text(encoding="utf-8"))
                assert cache["githubStarPrompted"] is True, cache
                assert cache.get("githubStarred", False) == (mode == "yes"), cache
            else:
                assert not settings.exists(), f"{mode}: dismissal was remembered"
                suffix = text.partition(PROMPT)[2]
                # Bun can terminate the prompt line while dismissing it.
                assert not suffix.strip(), (mode, suffix)
            state = {"raw-signal": b"raw", "hangup": b"detached", "sighup": b"detached"}.get(mode, b"cooked")
            complete = b"star hook completed: " + state + b"\n"
            expected_diagnostic = baseline.stderr if installed else complete
            assert diagnostic == expected_diagnostic, (
                f"{mode}: star hook did not complete with restored terminal mode", diagnostic
            )
        finally:
            if split:
                if out_master is not None:
                    os.close(out_master)
                os.close(out_slave)
            if master is not None:
                os.close(master)
            os.close(slave)


if __name__ == "__main__":
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    case, kind, *runtime = sys.argv[1:]
    exercise(runtime, case, installed=kind == "installed")
