"""Exercise setup through a real terminal using synthetic credentials only."""
import http.server
import json
import os
import pty
import select
import resource
import signal
import subprocess
import sys
import tempfile
import termios
import threading
import time

SECRET = "synthetic-terminal-credential"
PASSWORD = " synthetic pässword 🔑 "
STREAM_ERRORS = ("input-error", "output-error", "input-epipe", "output-reset")
PROMPTS = (
    (b"Enter Jellyfin server URL", b"): "),
    (b"Default output format", b"): "),
    (b"Request timeout", b"): "),
    (b"Authentication method", b"(1/2): "),
    (b"Enter Username:", b" "),
    (b"Enter API Key:", b" "),
    (b"Enter Password:", b" "),
)


class MockServer(http.server.BaseHTTPRequestHandler):
    """Serve only the setup endpoints on loopback."""

    def log_message(self, *_args):
        """Keep request details out of test output."""

    def respond(self, value, status=200):
        """Write a JSON response."""
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(value).encode())

    def do_GET(self):
        """Validate the synthetic key before returning users."""
        self.server.requests.append(self.path)
        if self.path == "/System/Info/Public":
            self.respond({"ServerName": "Mock", "Version": "10.11.11", "Id": "mock"})
        elif self.path == "/Users":
            header = str(dict(self.headers))
            if SECRET not in header and "mock-access-token" not in header:
                self.respond({}, 401)
            else:
                self.respond([{"Id": "test-user", "Name": "test"}])
        else:
            self.respond({}, 404)

    def do_POST(self):
        """Validate that password editing preserved the intended value."""
        self.server.requests.append(self.path)
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
        if self.path == "/Users/AuthenticateByName" and body.get("Pw") == PASSWORD:
            self.respond({"User": {"Id": "test-user", "Name": "test"}, "AccessToken": "mock-access-token"})
        else:
            self.respond({}, 401)


def run_case(runtime, mode, redirected=False, alias=False, cancel_at=None):
    """Check secrecy, successful values, and terminal restoration on each exit."""
    master, slave = pty.openpty()
    initial = termios.tcgetattr(slave)
    terminal_output = bytearray()
    with tempfile.TemporaryDirectory(prefix="jf-terminal-") as home:
        env = {key: value for key, value in os.environ.items()
               if not key.startswith(("JELLYFIN_", "JF_", "GH_", "GITHUB_"))}
        # Setup's post-action star hook must not use the host's gh credentials
        # or open another prompt in this credential-entry regression fixture.
        # A PATH-local stub also prevents access to gh's saved login state.
        bin_dir = os.path.join(home, "bin")
        os.mkdir(bin_dir)
        gh = os.path.join(bin_dir, "gh")
        gh_calls_path = os.path.join(home, "gh-calls")
        with open(gh, "w", encoding="utf-8") as stub:
            stub.write('#!/bin/sh\nprintf "%s\\n" "$@" >> "$SETUP_TERMINAL_ISOLATED_GH_LOG"\nexit 1\n')
        os.chmod(gh, 0o755)
        env["SETUP_TERMINAL_ISOLATED_GH_LOG"] = gh_calls_path
        env["PATH"] = bin_dir + os.pathsep + env.get("PATH", os.defpath)
        env.update(HOME=home, XDG_CONFIG_HOME=home, JELLYFIN_CONFIG_DIR=home, NO_PROXY="127.0.0.1,localhost")
        if mode in STREAM_ERRORS:
            env["SETUP_TERMINAL_ERROR"] = mode
        with tempfile.TemporaryFile() as stdout, tempfile.TemporaryFile() as stderr:
            url = f"http://127.0.0.1:{server.server_port}"
            format_name = "toon" if alias and cancel_at else "json"
            args = runtime + ["setup"] + (["wizard"] if alias else []) + ["--format", format_name]
            if not cancel_at:
                args += ["--server", url]
            if not alias and not cancel_at:
                args += ["--output-format", "json", "--timeout", "1000"]
            if mode == "sighup":
                args = [sys.executable, os.path.join(os.path.dirname(__file__), "controlling-terminal.py"), *args]
            server.requests.clear()
            proc = subprocess.Popen(args, stdin=slave, stdout=stdout if redirected else slave,
                                    stderr=stderr, env=env)

            def capture():
                """Read available terminal output and redirected stdout without blocking."""
                if master is not None and select.select([master], [], [], 0.05)[0]:
                    terminal_output.extend(os.read(master, 65536))
                return (bytes(terminal_output) + os.pread(stdout.fileno(), 1000000, 0)
                        + os.pread(stderr.fileno(), 1000000, 0))

            def wait_for(marker):
                """Fail quickly if the CLI never reaches the expected prompt."""
                suffix = dict(PROMPTS)[marker]
                deadline = time.monotonic() + 15
                while time.monotonic() < deadline:
                    _, found, tail = capture().partition(marker)
                    if found and suffix in tail and termios.tcgetattr(slave)[3] & termios.ICANON == 0:
                        return
                    if proc.poll() is not None:
                        break
                raise AssertionError(f"Missing prompt {marker!r} in {mode}: {capture()!r}")

            try:
                if cancel_at:
                    prompts = [
                        (b"Enter Jellyfin server URL", url.encode()),
                        (b"Default output format", b"yaml"),
                        (b"Request timeout", b"1000"),
                        (b"Authentication method", b"2" if cancel_at == b"Enter API Key:" else b"1"),
                    ]
                    if cancel_at in (b"Enter Username:", b"Enter Password:"):
                        prompts.append((b"Enter Username:", b"test"))
                    if cancel_at in (b"Enter API Key:", b"Enter Password:"):
                        prompts.append((cancel_at, b""))
                    for marker, answer in prompts:
                        wait_for(marker)
                        if marker == cancel_at:
                            break
                        os.write(master, answer + b"\n")
                    if mode in ("hangup", "sighup"):
                        os.close(master)
                        master = None
                    elif mode == "signal":
                        proc.send_signal(signal.SIGINT)
                    else:
                        os.write(master, b"!" if mode in STREAM_ERRORS else {"interrupt": b"\x03", "eof": b"\x04"}[mode])
                    code = proc.wait(timeout=5)
                    diagnostic = os.pread(stderr.fileno(), 1000000, 0).decode()
                    unexpected_error = mode in ("input-error", "output-error")
                    expected_code = 1 if unexpected_error else 130
                    assert code == expected_code, f"{cancel_at!r} {mode} exited {code}: {diagnostic!r}"
                    if unexpected_error:
                        assert "Synthetic setup stream failure." in diagnostic, diagnostic
                        assert "Setup cancelled." not in diagnostic, diagnostic
                    elif format_name == "json":
                        assert diagnostic == '{\n  "error": "Setup cancelled."\n}\n', (cancel_at, mode, diagnostic)
                    else:
                        assert diagnostic == "type: error\ndata:\n  error: Setup cancelled.\n", (cancel_at, mode, diagnostic)
                    assert "error: setup left stdin in raw mode" not in diagnostic.lower(), diagnostic
                    assert not server.requests, f"{cancel_at!r} {mode} sent requests: {server.requests!r}"
                    assert not os.path.exists(os.path.join(home, "settings.json"))
                    assert not os.path.exists(gh_calls_path)
                    if master is not None:
                        assert termios.tcgetattr(slave) == initial, f"Terminal not restored at {cancel_at!r}"
                    return
                if alias:
                    wait_for(b"Default output format")
                    os.write(master, b"json\n")
                    wait_for(b"Request timeout")
                    os.write(master, b"1000\n")
                wait_for(b"Authentication method")
                password = mode == "password"
                os.write(master, b"1\n" if password else b"2\n")
                if password:
                    wait_for(b"Enter Username:")
                    os.write(master, b"test\n")
                wait_for(b"Enter Password:" if password else b"Enter API Key:")
                # Backspace must edit the value without exposing either representation.
                secret = PASSWORD if password else SECRET
                if mode != "empty":
                    os.write(master, secret.encode() + b"X\x7f")
                if mode == "interrupt":
                    os.write(master, b"\x03")
                elif mode == "eof":
                    os.write(master, b"\x15\x04")
                else:
                    os.write(master, b"\n")
                deadline = time.monotonic() + 15
                while proc.poll() is None and time.monotonic() < deadline:
                    capture()
                try:
                    code = proc.wait(timeout=1)
                except subprocess.TimeoutExpired as error:
                    raise AssertionError(f"CLI did not exit in {mode}: {capture()!r}") from error
                output = capture()
                assert secret.encode() not in output, f"Credential echoed in {mode}"
                final = termios.tcgetattr(slave)
                mask = termios.ECHO | termios.ICANON | termios.ISIG
                assert final[3] & mask == initial[3] & mask, f"Terminal not restored in {mode}"
                gh_calls = []
                if os.path.exists(gh_calls_path):
                    with open(gh_calls_path, encoding="utf-8") as logged:
                        gh_calls = logged.read().splitlines()
                # Only successful TTY setup reaches the hook. The isolated gh
                # reports unavailable, so auth/API commands must never follow.
                expected_gh_calls = ["--version"] if mode in ("key", "password") and not redirected else []
                assert gh_calls == expected_gh_calls, f"Unexpected isolated gh arguments in {mode}: {gh_calls!r}"
                path = os.path.join(home, "settings.json")
                if mode in ("interrupt", "eof", "empty"):
                    assert code != 0 and not os.path.exists(path), f"Cancellation saved credentials in {mode}"
                    if mode != "empty":
                        assert code == 130, f"Wrong cancellation exit status in {mode}"
                        assert b'"error": "Setup cancelled."' in output
                        assert b"AbortError" not in output and b"Unhandled rejection" not in output
                else:
                    assert code == 0, f"Setup failed in {mode}: {code}"
                    with open(path, encoding="utf-8") as saved:
                        config = json.load(saved)["defaultServer"]
                    assert config["password" if password else "apiKey"] == secret
            finally:
                if proc.poll() is None:
                    proc.kill()
                    proc.wait()
                if master is not None:
                    os.close(master)
                os.close(slave)


# A runtime abort is asserted by status and diagnostic. It needs no core dump.
resource.setrlimit(resource.RLIMIT_CORE, (0, 0))

server = http.server.HTTPServer(("127.0.0.1", 0), MockServer)
server.requests = []
threading.Thread(target=server.serve_forever, daemon=True).start()
try:
    if sys.argv[1] in ("--hangup", "--sighup"):
        mode = sys.argv[1][2:]
        alias = sys.argv[2] == "wizard"
        failures = []
        for prompt, _ in PROMPTS:
            try:
                run_case(sys.argv[3:], mode, alias=alias, cancel_at=prompt)
            except AssertionError as error:
                failures.append(str(error))
        assert not failures, "\n".join(failures)
        print(f"7 setup {mode} cases passed")
    elif sys.argv[1] == "--cancel":
        entry = sys.argv[2]
        selected_entry = entry in ("setup", "wizard")
        aliases = (entry == "wizard",) if selected_entry else (False, True)
        runtime = sys.argv[3:] if selected_entry else sys.argv[2:]
        preload = "--preload" if os.path.basename(runtime[0]) == "bun" else "--import"
        fixture = os.environ.get(
            "SETUP_TERMINAL_PRELOAD",
            os.path.join(os.path.dirname(__file__), "setup-terminal-input.ts"),
        )
        runtime = runtime[:-1] + [preload, os.path.abspath(fixture), runtime[-1]]
        for alias in aliases:
            for prompt, _ in PROMPTS:
                for case in ("interrupt", "eof"):
                    run_case(runtime, case, alias=alias, cancel_at=prompt)
            for case in ("signal", "hangup"):
                run_case(runtime, case, redirected=True, alias=alias, cancel_at=PROMPTS[0][0])
            for case in STREAM_ERRORS:
                run_case(runtime, case, alias=alias, cancel_at=PROMPTS[0][0])
            print("18 setup cancellation cases passed, plus 2 unexpected stream error cases")
    else:
        for case in ("key", "password", "interrupt", "eof", "empty"):
            run_case(sys.argv[1:], case, alias=case == "password")
        run_case(sys.argv[1:], "key", redirected=True)
        print("6 terminal cases passed: key, password, interrupt, EOF, empty input, redirected stdout")
finally:
    server.shutdown()
    server.server_close()
