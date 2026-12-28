"""OSS requests are intercepted locally. CMS encryption uses a disposable certificate."""
import base64
import hashlib
import hmac
from io import BytesIO
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import backup_db
import oss_upload as oss


class UploadTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not shutil.which("openssl") and os.name == "nt":
            git = Path(os.environ["ProgramFiles"]) / "Git/usr/bin"
            env = patch.dict(os.environ, PATH=str(git) + os.pathsep + os.environ["PATH"])
            env.start()
            cls.addClassCleanup(env.stop)
        if not shutil.which("openssl"):
            raise unittest.SkipTest("OpenSSL 3 is required")
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        root = Path(temp.name)
        cls.key, cls.cert = root / "key.pem", root / "public.pem"
        subprocess.run(["openssl", "req", "-new", "-x509", "-nodes", "-newkey", "rsa:2048",
                        "-subj", "/CN=mock", "-keyout", cls.key, "-out", cls.cert, "-days", "1"],
                       check=True, capture_output=True)

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.db, self.directory = self.root / "db", self.root / "archives"
        db = sqlite3.connect(self.db)
        db.execute("CREATE TABLE users (id TEXT)")
        db.execute("INSERT INTO users VALUES ('sample')")
        db.commit()
        db.close()
        self.file = backup_db.backup(self.db, self.directory, self.cert)
        self.role = self.root / "role.json"
        self.credentials = dict(AccessKeyId="test-id", AccessKeySecret="dummy", SecurityToken="token-test",
                                Expiration="2099-01-01T00:00:00Z")
        self.role.write_text(json.dumps(self.credentials))
        self.args = ("test-bucket", "cn-beijing", self.directory, self.role)
        self.client = self.enterContext(patch.object(oss, "HTTPSConnection"))
        self.conn = self.client.return_value
        self.reply = self.conn.getresponse.return_value
        self.reply.status = 200
        self.reply.read.side_effect = BytesIO(self.file.read_bytes()).read
        self.state = self.directory / ".oss-uploaded"

    def test_canonical_request_from_aliyun_doc(self):
        # 20250411 canonical request digest from OSS V4 Authorization documentation.
        headers = {"content-disposition": "attachment", "content-length": "3",
                   "content-md5": "ICy5YqxZB1uWSwcVLSNLcA==", "content-type": "text/plain",
                   "x-oss-content-sha256": oss.PAYLOAD, "x-oss-date": "20250411T064124Z"}
        scope = "20250411/cn-hangzhou/oss/aliyun_v4_request"
        key = b"aliyun_v4dummy"
        for elem in scope.split("/"):
            key = hmac.new(key, elem.encode(), hashlib.sha256).digest()
        message = (f"OSS4-HMAC-SHA256\n20250411T064124Z\n{scope}\n"
                   "c46d96390bdbc2d739ac9363293ae9d710b14e48081fcb22cd8ad54b63136eca")
        self.assertEqual(oss.signature("PUT", "/examplebucket/exampleobject", "cn-hangzhou", headers,
                                       "content-disposition;content-length", "dummy"),
                         hmac.new(key, message.encode(), hashlib.sha256).hexdigest())

    def test_readback_and_restore(self):
        self.assertEqual(oss.upload(*self.args, verify_download=True), "OSS_READBACK_OK")
        put, get = self.conn.request.call_args_list
        remote = "/account/" + self.file.name
        self.assertEqual(put.args, ("PUT", remote))
        self.assertEqual(get.args, ("GET", remote))
        self.client.assert_called_with("test-bucket.oss-cn-beijing.aliyuncs.com", timeout=30)
        h = put.kwargs["headers"]
        self.assertEqual(h["x-oss-security-token"], "token-test")
        self.assertEqual(h["x-oss-forbid-overwrite"], "true")
        self.assertNotIn("token-test", h["Authorization"])
        self.assertIn("AdditionalHeaders=host", h["Authorization"])
        self.assertEqual(base64.b64decode(h["content-md5"]), hashlib.md5(self.file.read_bytes()).digest())
        archive = self.root / self.file.name
        archive.write_bytes(put.kwargs["body"])
        recovered = backup_db.restore(archive, self.key, self.root / "new.db")
        db = sqlite3.connect(recovered)
        self.assertEqual(db.execute("SELECT * FROM users").fetchall(), [("sample",)])
        db.close()
        self.assertEqual(oss.upload(*self.args), "OSS_ALREADY_SENT")
        self.assertEqual(self.conn.request.call_count, 2)
        self.assertEqual(set(self.directory.iterdir()), {self.file, self.state})

    def test_latest_only(self):
        latest = backup_db.backup(self.db, self.directory, self.cert)
        self.assertEqual(oss.upload(*self.args), "OSS_UPLOAD_OK")
        self.conn.request.assert_called_once()
        self.assertEqual(self.conn.request.call_args.args, ("PUT", "/account/" + latest.name))
        self.reply.read.side_effect = BytesIO(latest.read_bytes()).read
        self.assertEqual(oss.upload(*self.args, verify_download=True), "OSS_READBACK_OK")
        self.assertEqual(self.conn.request.call_count, 2)

    def test_forbid_overwrite_and_recover_after_interruption(self):
        self.reply.status = 409
        with self.assertRaises(RuntimeError):
            oss.upload(*self.args)
        self.assertFalse(self.state.exists())
        self.reply.status = 200
        conflict = BytesIO()
        conflict.status = 409
        self.conn.getresponse.side_effect = [conflict, self.reply]
        self.assertEqual(oss.upload(*self.args, verify_download=True), "OSS_READBACK_OK")

    def test_failed_readback(self):
        self.reply.read.side_effect = BytesIO(b"wrong-content").read
        with self.assertRaises(ValueError):
            oss.upload(*self.args, verify_download=True)
        self.assertEqual(list(self.directory.iterdir()), [self.file])

    def test_local_rejection(self):
        self.credentials["Expiration"] = "2020-01-01T00:00:00Z"
        self.role.write_text(json.dumps(self.credentials))
        with self.assertRaisesRegex(ValueError, "expired"):
            oss.upload(*self.args)
        self.file.write_bytes(b"wrong")
        with self.assertRaisesRegex(ValueError, "checksum"):
            oss.upload(*self.args)
        self.file.rename(self.file.with_name(self.file.name[:-68] + hashlib.sha256(b"wrong").hexdigest() + ".cms"))
        with self.assertRaisesRegex(ValueError, "CMS"):
            oss.upload(*self.args)
        self.client.assert_not_called()

    def test_reject_redirect(self):
        self.reply.status = 302
        with self.assertRaisesRegex(RuntimeError, "HTTP 302"):
            oss.upload(*self.args)
        self.client.assert_called_once()
        self.assertFalse(self.state.exists())
        self.reply.read.assert_not_called()


if __name__ == "__main__":
    unittest.main()
