from contextlib import closing
import http.client
import json
from pathlib import Path
import sqlite3
import tempfile
import threading
import unittest
from unittest.mock import patch

import account


class Accounts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = account.ThreadingHTTPServer(("127.0.0.1", 0), account.Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        db = patch.object(account, "DATABASE", str(Path(folder.name) / "users.db"))
        db.start()
        self.addCleanup(db.stop)
        account.initialize()
        account.attempts.clear()

    def request(self, route, data=None, cookie="", status=200, origin=account.ORIGIN):
        conn = http.client.HTTPConnection(*self.server.server_address, timeout=10)
        self.addCleanup(conn.close)
        conn.request("GET" if data is None else "POST", account.PREFIX + route,
                     json.dumps(data) if data is not None else None,
                     {"Cookie": cookie, "Origin": origin, "Content-Type": "application/json"})
        response = conn.getresponse()
        body = json.loads(response.read())
        self.assertEqual(status, response.status, body)
        self.assertIn("no-store", response.getheader("Cache-Control"))
        if status != 200:
            self.assertIn("error", body)
        raw = response.getheader("Set-Cookie", "")
        if raw:
            for part in ("__Host-", "HttpOnly", "Secure", "SameSite=Lax", "Path=/"):
                self.assertIn(part, raw)
        return body, raw.partition(";")[0]

    def test_account_lifecycle(self):
        creds = {"email": " Test.1+gpu@Example.com ", "password": "sample-test-1", "channel": "fake"}
        self.assertEqual(self.request("health")[0], {"ok": True})
        body, first = self.request("register", creds)
        self.assertEqual(set(body["user"]), {"id", "username", "createdAt", "channel"})
        self.assertEqual(body["user"]["channel"], "zjyccloud")
        account.initialize()
        self.assertEqual(self.request("me", cookie=first)[0], body)
        self.assertEqual(body["user"]["username"], "test.1+gpu@example.com")
        self.request("register", {**creds, "email": "test.1+gpu@example.com"}, status=409)
        self.request("login", {**creds, "password": "incorrect-password"}, status=401)
        _, second = self.request("login", {"username": "TEST.1+gpu@example.com", "password": creds["password"]})
        other, separate = self.request("register", {**creds, "email": "test2@example.com"})
        self.assertNotEqual(body["user"]["id"], other["user"]["id"])
        change = {"oldPassword": creds["password"], "newPassword": "next-test-password"}
        self.request("password", {**change, "oldPassword": "wrong-password"}, first, 403)
        self.request("password", change, status=401)
        _, third = self.request("password", change, first)
        for old in [first, second]:
            self.assertIsNone(self.request("me", cookie=old)[0]["user"])
        self.assertEqual(self.request("me", cookie=third)[0], body)
        self.assertEqual(self.request("me", cookie=separate)[0], other)
        self.request("login", creds, status=401)
        self.request("login", {**creds, "password": change["newPassword"]})
        self.request("logout", {}, third)
        self.assertIsNone(self.request("me", cookie=third)[0]["user"])
        with closing(sqlite3.connect(account.DATABASE)) as db, db:
            db.execute("UPDATE sessions SET expires=0")
        self.assertIsNone(self.request("me", cookie=separate)[0]["user"])

    def test_legacy_login_only(self):
        creds = {"username": "Test_1", "password": "sample-test-1"}
        self.request("register", creds, status=400)
        salt = bytes(16)
        with closing(sqlite3.connect(account.DATABASE)) as db, db:
            db.execute("INSERT INTO users VALUES (?,?,?,?,?,?)",
                       ("old", "Test_1", salt, account.derive(creds["password"], salt), "zjyccloud", "2026"))
        self.assertEqual(self.request("login", creds)[0]["user"]["id"], "old")

    def test_email_format(self):
        for email in (None, "demo", "a@b", "a..b@example.com", "a@-bad.com", "x@y@z.com",
                      "a"*65+"@example.com", "a@"+"abc."*63+"com", "a@b..com"):
            self.request("register", {"email": email, "password": "sample-test-1"}, status=400)

    def test_rejections(self):
        self.request("register", {}, status=403, origin="https://example.test")
        self.request("login", status=405)
        self.request("register", {"email": "demo@example.com", "password": "short"}, status=400)
        self.request("register", {"username": "<html>", "password": "sample-test-1"}, status=400)
        self.request("register", {"username": "aaa", "password": "X"*5000}, status=413)
        self.request("health", {}, status=405)
        self.request("unknown", status=404)
        for _ in range(8):
            self.request("register", {}, status=400)
        self.request("register", {}, status=429)


if __name__ == "__main__":
    unittest.main()
