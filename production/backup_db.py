"""Encrypted SQLite snapshots for the account service. Run outside the web root.

Generate a dedicated RSA certificate and passphrase-protected key OFFLINE:
  openssl req -new -x509 -newkey rsa:3072 -days 3650 -subj /CN=zjyc-backup -keyout private.pem -out public.pem
Keep the key offline. Only copy public.pem to the server. Use OpenSSL 3.x.
  python3 backup_db.py backup --db users.sqlite3 --directory backups --cert public.pem --keep 14
  python3 backup_db.py restore --archive ARCHIVE.cms --key private.pem --output recovered.sqlite3
Restore only to a new path on a trusted offline machine. Verify the archive
hash against a separately retained log before recovery. Run backups serially.
"""
import argparse
from contextlib import closing
from datetime import datetime, timezone
import hashlib
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import tempfile


ARCHIVE = re.compile(r"zjyc-v1-[0-9]{8}T[0-9]{12}Z-([0-9a-f]{64})\.cms")


def checksum(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def check(db):
    if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise ValueError("Invalid SQLite snapshot")
    if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'").fetchone():
        raise ValueError("Missing account table")


def publish(temp, target):
    # Publish only a fully written, verified file and never replace existing data.
    temp.chmod(0o600)
    with temp.open("rb+") as stream:
        os.fsync(stream.fileno())
    os.link(temp, target)
    if os.name == "posix":
        fd = os.open(target.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)


def backup(db, directory, cert, keep=14):
    if keep < 1:
        raise ValueError("Keep at least one snapshot")
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    if directory.is_symlink() or (os.name == "posix" and directory.stat().st_mode & 0o077):
        raise PermissionError("Use a dedicated private backup directory (0700)")
    # Use a private scratch directory (TMPDIR may point at a restricted tmpfs).
    with tempfile.TemporaryDirectory(prefix="zjyc-db-") as scratch, \
            tempfile.TemporaryDirectory(dir=directory) as staging:
        plain = Path(scratch) / "snapshot.sqlite3"
        encrypted = Path(staging) / "encrypted.cms"
        with closing(sqlite3.connect(db.resolve(strict=True).as_uri() + "?mode=ro", uri=True)) as src, \
                closing(sqlite3.connect(plain)) as snapshot:
            src.backup(snapshot, pages=256)
            check(snapshot)
        subprocess.run(["openssl", "cms", "-encrypt", "-binary", "-aes-256-gcm",
                        "-in", plain, "-outform", "DER", "-out", encrypted, "-recip", cert,
                        "-keyopt", "rsa_padding_mode:oaep", "-keyopt", "rsa_oaep_md:sha256"],
                       check=True, timeout=300, stdin=subprocess.DEVNULL)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        target = directory / f"zjyc-v1-{stamp}-{checksum(encrypted)}.cms"
        publish(encrypted, target)
    # Never delete the freshly created archive, even if the clock moved back.
    others = sorted((p for p in directory.iterdir() if p != target and ARCHIVE.fullmatch(p.name)
                     and not p.is_symlink() and p.is_file()), reverse=True)
    for path in others[keep - 1:]:
        if checksum(path) == ARCHIVE.fullmatch(path.name).group(1):
            path.unlink()
    return target


def restore(archive, key, output, passphrase_stdin=False):
    match = ARCHIVE.fullmatch(archive.name)
    if not match or checksum(archive) != match.group(1):
        raise ValueError("Archive filename or checksum mismatch")
    if output.exists() or output.is_symlink():
        raise FileExistsError(output)
    with tempfile.TemporaryDirectory(dir=output.parent) as staging:
        plain = Path(staging) / "recovered.sqlite3"
        # CMS can write unauthenticated bytes before tag verification finishes.
        # Do not open SQLite or publish anything until OpenSSL reports success.
        subprocess.run(["openssl", "cms", "-decrypt", "-binary", "-inform", "DER",
                        "-in", archive, "-inkey", key, "-out", plain,
                        *(["-passin", "stdin"] if passphrase_stdin else [])], check=True)
        with closing(sqlite3.connect(plain.resolve().as_uri() + "?mode=ro", uri=True)) as recovered:
            check(recovered)
        publish(plain, output)
    return output


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(required=True)
    for fn, paths in [(backup, ("db", "directory", "cert")), (restore, ("archive", "key", "output"))]:
        sub = commands.add_parser(fn.__name__)
        sub.set_defaults(callback=fn)
        for name in paths:
            sub.add_argument("--" + name, type=Path, required=True)
        if fn is backup:
            sub.add_argument("--keep", type=int, default=14)
        else:
            sub.add_argument("--passphrase-stdin", action="store_true")
    options = vars(parser.parse_args())
    print(options.pop("callback")(**options))
