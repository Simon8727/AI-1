from contextlib import closing
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from backup_db import backup, checksum, restore


class BackupTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.name == "nt" and not shutil.which("openssl"):
            git_bin = Path(os.environ["ProgramFiles"]) / "Git" / "usr" / "bin"
            if (git_bin / "openssl.exe").is_file():
                env = patch.dict(os.environ, PATH=str(git_bin) + os.pathsep + os.environ["PATH"])
                env.start()
                cls.addClassCleanup(env.stop)
        if not shutil.which("openssl"):
            raise unittest.SkipTest("Install OpenSSL 3 to run encrypted backup tests")
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.key = Path(temp.name) / "test.key"
        cls.cert = Path(temp.name) / "test.pem"
        subprocess.run(["openssl", "req", "-new", "-x509", "-nodes", "-newkey", "rsa:2048",
                        "-subj", "/CN=test", "-keyout", cls.key, "-out", cls.cert, "-days", "1"],
                       check=True, capture_output=True)

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.db = self.root / "accounts.sqlite3"
        self.store = self.root / "backups"
        self.output = self.root / "restored.sqlite3"
        self.writer = sqlite3.connect(self.db)
        self.addCleanup(self.writer.close)
        self.writer.execute("PRAGMA journal_mode=WAL")
        self.writer.execute("CREATE TABLE users (email TEXT)")
        self.writer.execute("INSERT INTO users VALUES ('test-only@example.invalid')")
        self.writer.commit()

    def test_online_restore(self):
        self.writer.execute("INSERT INTO users VALUES ('uncommitted')")
        archive = backup(self.db, self.store, self.cert)
        self.assertNotIn(b"test-only", archive.read_bytes())
        self.assertEqual(list(self.store.iterdir()), [archive])
        restore(archive, self.key, self.output)
        with closing(sqlite3.connect(self.output)) as recovered:
            self.assertEqual(recovered.execute("SELECT * FROM users").fetchall(), [("test-only@example.invalid",)])
        with self.assertRaises(FileExistsError):
            restore(archive, self.key, self.output)

    def test_bad_tag_does_not_publish(self):
        archive = backup(self.db, self.store, self.cert)
        data = bytearray(archive.read_bytes())
        data[-1] ^= 1
        archive.write_bytes(data)
        with self.assertRaises(ValueError):
            restore(archive, self.key, self.output)
        renamed = archive.with_name(archive.name.rsplit("-", 1)[0] + "-" + checksum(archive) + ".cms")
        archive.rename(renamed)
        before = set(self.root.iterdir())
        with self.assertRaises(subprocess.CalledProcessError):
            restore(renamed, self.key, self.output)
        self.assertEqual(set(self.root.iterdir()), before)

    def test_retention_and_failure(self):
        first = backup(self.db, self.store, self.cert)
        other = self.store / "other.cms"
        other.write_bytes(b"unrelated")
        with self.assertRaises(subprocess.CalledProcessError):
            backup(self.db, self.store, other, keep=1)
        self.assertEqual(set(self.store.iterdir()), {first, other})
        with self.assertRaises(ValueError):
            backup(self.db, self.store, self.cert, keep=0)
        latest = backup(self.db, self.store, self.cert, keep=1)
        self.assertEqual(set(self.store.iterdir()), {latest, other})


if __name__ == "__main__":
    unittest.main()
