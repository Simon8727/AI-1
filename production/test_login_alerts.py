"""No live delivery. Use a disposable database, clock and SMTP transport."""
from contextlib import redirect_stdout
from io import StringIO
import os
import sqlite3
import unittest
from unittest.mock import patch

import login_alerts as alerts


class AlertTests(unittest.TestCase):
    address = "security@example.org"

    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT);
            CREATE TABLE verified_email (user_id TEXT PRIMARY KEY, address TEXT);
            CREATE TABLE login_events (id INTEGER PRIMARY KEY, user_id TEXT, action TEXT, ip TEXT, agent TEXT);
            INSERT INTO users VALUES ('u','security@example.org');
            INSERT INTO verified_email SELECT * FROM users;
        """)
        self.user = self.db.execute("SELECT * FROM users").fetchone()
        self.patch(patch.dict(os.environ, SMTP_HOST="smtp.test.invalid", SMTP_FROM="owner@example.org",
                              SMTP_USER="mock", SMTP_PASSWORD="hidden", LOGIN_ALERTS_ENABLED="1"))
        self.smtp = self.patch(patch.object(alerts.smtplib, "SMTP_SSL"))
        self.client = self.smtp.return_value.__enter__.return_value
        self.now = self.patch(patch.object(alerts.time, "monotonic", return_value=1000))
        self.patch(patch.object(alerts.threading.Thread, "start", lambda thread: thread.run()))
        alerts._sent.clear()
        alerts._failures.clear()
        self.addCleanup(alerts._sent.clear)
        self.addCleanup(alerts._failures.clear)

    def patch(self, patcher):
        self.addCleanup(patcher.stop)
        return patcher.start()

    def event(self, ip="192.0.2.5", agent="Firefox/120.1", action="login", admin=False):
        self.db.execute("INSERT INTO login_events(user_id,action,ip,agent) VALUES('u',?,?,?)",
                        (action, ip, agent))
        return alerts.success(self.db, self.user, admin)

    def test_history(self):
        self.assertIsNone(self.event(action="register"))
        self.assertIsNone(self.event(agent="Firefox/121.2"))
        self.assertEqual(self.event(ip="198.51.100.33"), (self.address, "network"))
        self.assertEqual(self.event(agent="Chromium/22"), (self.address, "device"))
        self.assertEqual(self.event("203.0.113.22", "Android", "sms-login"), (self.address, "both"))
        self.assertIsNone(self.event(action="sms-bind"))
        self.assertEqual(self.event(admin=True), (self.address, "admin"))

    def test_unverified_or_changed_address(self):
        for address in ("other@example.org", "bad\nBcc: test@example.org"):
            self.db.execute("UPDATE verified_email SET address=?", (address,))
            self.assertIsNone(self.event(admin=True))
        self.db.execute("DELETE FROM verified_email")
        for _ in range(5):
            alerts.failed(self.db, self.user)
            alerts.failed(self.db, None)
        self.smtp.assert_not_called()

    def test_failure_threshold_reset_cooldown_and_independent_success(self):
        for _ in range(4):
            alerts.failed(self.db, self.user)
        self.now.return_value += 601
        alerts.failed(self.db, self.user)
        self.event()
        for _ in range(4):
            alerts.failed(self.db, self.user)
        self.smtp.assert_not_called()
        for _ in range(6):
            alerts.failed(self.db, self.user)
        self.assertEqual(self.smtp.call_count, 1)
        for _ in range(2):
            alerts.enqueue(self.event(admin=True))
        self.assertEqual(self.smtp.call_count, 2)
        self.now.return_value += 901
        alerts.enqueue(self.event(admin=True))
        self.assertEqual(self.smtp.call_count, 3)

    def test_admin_events_have_distinct_cooldowns(self):
        for reason in ("admin", "elevated", "changed", "failed") * 2:
            alerts.enqueue((self.address, reason))
        self.assertEqual(self.client.send_message.call_count, 4)

    def test_tls_and_no_private_data(self):
        self.event()
        alerts.enqueue(self.event("198.51.100.1", "secret-device-string"))
        self.assertTrue(self.smtp.call_args.kwargs["context"].check_hostname)
        msg = self.client.send_message.call_args.args[0]
        self.assertEqual(msg["To"], self.address)
        self.assertIn("新", msg.get_content())
        for sensitive in ("secret-device-string", "198.51.100.1", "hidden", self.address):
            self.assertNotIn(sensitive, msg.get_content())

    def test_failure_is_nonfatal(self):
        self.smtp.side_effect = OSError("private")
        with redirect_stdout(StringIO()) as log:
            for i in range(4):
                self.now.return_value += 901
                alerts.enqueue(self.event(admin=True))
        self.assertEqual(self.smtp.call_count, 4)
        self.assertNotIn("private", log.getvalue())

    def test_disabled(self):
        for config in ({"LOGIN_ALERTS_ENABLED": "0"}, {"SMTP_PASSWORD": ""}, {"SMTP_HOST": "demo"}):
            with patch.dict(os.environ, **config):
                self.assertIsNone(self.event(admin=True))
                alerts.enqueue((self.address, "admin"))
        self.smtp.assert_not_called()


if __name__ == "__main__":
    unittest.main()
