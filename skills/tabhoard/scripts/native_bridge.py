"""One explicitly connected Chrome profile, one private local socket, no network listener."""

import contextlib
import fcntl
import json
import os
from pathlib import Path
import select
import socket
import struct
import sys

LIMIT = 1024 * 1024
REPLY_LIMIT = 64 * LIMIT


def state_dir():
    return Path(
        os.environ.get("TABHOARD_STATE_DIR", Path.home() / ".local/state/tabhoard")
    )


def frame(data):
    payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
    return struct.pack("=I", len(payload)) + payload


def read_frame(stream, limit):
    header = stream.read(4)
    if len(header) != 4:
        raise EOFError("Connection ended")
    (size,) = struct.unpack("=I", header)
    if size > limit:
        raise ValueError(
            "Request exceeds the bridge size limit. Select a smaller batch."
        )
    data = stream.read(size)
    if len(data) != size:
        raise EOFError("Incomplete message")
    return json.loads(data)


def exchange(request):
    data = frame(request)
    if len(data) - 4 > LIMIT:
        raise ValueError("Select a smaller bookmark batch (1 MiB per request).")
    with socket.socket(socket.AF_UNIX) as client:
        client.settimeout(180)
        try:
            client.connect(str(state_dir() / "bridge.sock"))
        except (FileNotFoundError, ConnectionRefusedError) as err:
            raise ValueError(
                "Open TabHoard in the intended Chrome profile and choose Connect skill."
            ) from err
        client.sendall(data)
        with client.makefile("rb") as stream:
            response = read_frame(stream, REPLY_LIMIT)
    if "error" in response:
        raise ValueError(response["error"])
    return response["result"]


def serve():
    os.umask(0o077)
    root = state_dir()
    root.mkdir(parents=True, exist_ok=True, mode=0o700)
    path = root / "bridge.sock"
    with (
        (root / "bridge.lock").open("a") as lock,
        socket.socket(socket.AF_UNIX) as server,
    ):
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        path.unlink(missing_ok=True)
        server.bind(str(path))
        server.listen(2)
        try:
            stdout, stdin = sys.stdout.buffer, sys.stdin.buffer
            stdout.write(frame({"ready": True}))
            stdout.flush()
            while True:
                ready, _, _ = select.select([server, stdin], [], [], 660)
                if stdin in ready or not ready:
                    return
                client, _ = server.accept()
                with client, client.makefile("rb") as stream:
                    client.settimeout(180)
                    try:
                        request = read_frame(stream, LIMIT)
                        stdout.write(frame(request))
                        stdout.flush()
                        reply = read_frame(stdin, REPLY_LIMIT)
                    except (ValueError, socket.timeout) as err:
                        reply = {"error": str(err)}
                    with contextlib.suppress(BrokenPipeError, ConnectionResetError):
                        client.sendall(frame(reply))
        finally:
            path.unlink(missing_ok=True)


if __name__ == "__main__":
    serve()
