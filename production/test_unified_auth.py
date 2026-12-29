"""HTTP regression tests for shared login credentials. No external deliveries."""
from contextlib import closing
import sqlite3
import unittest
from unittest.mock import patch

import account
import test_account


PHONE = "13800000002"
EMAIL = "unified@example.com"
PASSWORD = "sample-unified-password"
NEW_PASSWORD = "replacement-password"


class UnifiedAuth(unittest.TestCase):
    setUpClass = classmethod(test_account.Accounts.setUpClass.__func__)
    tearDownClass = classmethod(test_account.Accounts.tearDownClass.__func__)
    request = test_account.Accounts.request
    issue = test_account.Accounts.issue

    def setUp(self):
        test_account.Accounts.setUp(self)
        self.enterContext(patch.object(account.sms_provider, "ready", return_value=True))
        self.sms = self.enterContext(patch.object(account.sms_provider, "send"))
        now = account.time.monotonic()
        self.clock = self.enterContext(patch.object(account.time, "monotonic", return_value=now))

    def sms_code(self, purpose):
        # Leave the one-minute delivery cooldown in place between challenges.
        self.clock.return_value += 61
        self.sms.reset_mock()
        self.request("sms-code", dict(phone=PHONE, purpose=purpose))
        self.sms.assert_called_once()
        self.assertEqual(self.sms.call_args.args[0], PHONE)
        return self.sms.call_args.args[1]

    def email_member(self):
        return self.request("register", dict(email=EMAIL, code=self.issue(EMAIL), password=PASSWORD))

    def partner(self, cookie):
        return self.request("partner", {}, cookie)[0]["partner"]

    def legacy_phone(self):
        # Existing SMS accounts have a non-password random verifier and a masked username.
        with closing(sqlite3.connect(account.DATABASE)) as db, db:
            db.execute("INSERT INTO users VALUES (?,?,?,?,?,?)",
                       ("old", "138****0002·old", bytes(16), bytes(32), "zjyccloud", "2026"))
            db.execute("INSERT INTO login_identities VALUES ('sms',?,'old')", (PHONE,))
            account.ensure_partner(db, "old")
            db.execute("UPDATE partner_members SET clicks=7 WHERE user_id='old'")
            row = db.execute("SELECT * FROM partner_members WHERE user_id='old'").fetchone()
        account.initialize()
        return row

    def test_phone_registration_invite_login_password_change_and_reset(self):
        _, inviter = self.email_member()
        registration = dict(phone=PHONE, password=PASSWORD, code=self.sms_code("register"),
                            inviteCode=self.partner(inviter)["inviteCode"])
        self.request("sms-login", dict(phone=PHONE, code=registration["code"]), status=400)
        body, first = self.request("register", registration)
        user = body["user"]
        self.assertFalse(user.get("needsPassword"))
        self.assertNotIn(PHONE, str(user))
        referral = self.partner(first)
        self.assertTrue(referral["referred"])
        self.assertEqual(self.partner(inviter)["invited"], 1)
        account.initialize()
        password_login = dict(username=PHONE, password=PASSWORD)
        self.request("login", dict(password_login, password=NEW_PASSWORD), status=401)
        signed_in, second = self.request("login", password_login)
        self.assertEqual(signed_in["user"], user)
        challenge = dict(phone=PHONE, code=self.sms_code("login"))
        self.request("reset", dict(challenge, password=NEW_PASSWORD), status=400)
        by_sms, third = self.request("sms-login", challenge)
        self.assertEqual(by_sms["user"], user)
        self.request("sms-login", challenge, status=400)
        _, fourth = self.request("password", dict(oldPassword=PASSWORD, newPassword=NEW_PASSWORD), third)
        for stale in (first, second, third):
            self.assertIsNone(self.request("me", cookie=stale)[0]["user"])
        self.request("login", password_login, status=401)
        _, fifth = self.request("login", dict(username=PHONE, password=NEW_PASSWORD))
        reset = dict(phone=PHONE, code=self.sms_code("reset"), password=PASSWORD)
        self.request("sms-login", dict(phone=PHONE, code=reset["code"]), status=400)
        self.request("reset", reset)
        self.request("reset", reset, status=400)
        for stale in (fourth, fifth):
            self.assertIsNone(self.request("me", cookie=stale)[0]["user"])
        after, cookie = self.request("login", password_login)
        self.assertEqual(after["user"], user)
        self.assertEqual(self.partner(cookie), referral)
        self.assertEqual(self.partner(inviter)["invited"], 1)

    def test_legacy_setup_preserves_original_identity_and_partner_history(self):
        original = self.legacy_phone()
        login, cookie = self.request("sms-login", dict(phone=PHONE, code=self.sms_code("login")))
        self.assertEqual(login["user"]["id"], "old")
        self.assertTrue(login["user"]["needsPassword"])
        self.request("set-password", dict(password=PASSWORD), status=401)
        self.request("set-password", dict(password="short"), cookie, 400)
        result, _ = self.request("set-password", dict(password=PASSWORD), cookie)
        self.assertFalse(result["user"].get("needsPassword"))
        account.initialize()
        after, session = self.request("login", dict(username=PHONE, password=PASSWORD))
        self.assertEqual(after["user"]["id"], "old")
        self.assertFalse(after["user"].get("needsPassword"))
        self.request("set-password", dict(password=NEW_PASSWORD), session, 403)
        with closing(sqlite3.connect(account.DATABASE)) as db:
            self.assertEqual(db.execute("SELECT * FROM partner_members WHERE user_id='old'").fetchone(), original)
            self.assertEqual(db.execute("SELECT count(*) FROM users").fetchone()[0], 1)

    def test_legacy_setup_requires_recent_sms_login(self):
        self.legacy_phone()
        _, cookie = self.request("sms-login", dict(phone=PHONE, code=self.sms_code("login")))
        self.clock.return_value += 301
        self.request("set-password", dict(password=PASSWORD), cookie, 403)
        self.assertTrue(self.request("me", cookie=cookie)[0]["user"]["needsPassword"])

    def test_unknown_accounts_do_not_get_login_or_reset_messages(self):
        for purpose in ("login", "reset"):
            self.request("sms-code", dict(phone=PHONE, purpose=purpose))
            self.request("code", dict(email=EMAIL, purpose=purpose))
        self.sms.assert_not_called()
        self.sender.assert_not_called()
        with closing(sqlite3.connect(account.DATABASE)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM users").fetchone()[0], 0)

    def test_bound_phone_is_a_login_alias_not_a_second_account(self):
        original, cookie = self.email_member()
        self.request("sms-code", dict(phone=PHONE, bind=True), cookie)
        _, bound = self.request("sms-bind", dict(phone=PHONE, code=self.sms.call_args.args[1]), cookie)
        self.assertFalse(self.request("me", cookie=bound)[0]["user"].get("needsPassword"))
        self.clock.return_value += 61
        self.sms.reset_mock()
        self.request("sms-code", dict(phone=PHONE, purpose="register"), status=409)
        self.sms.assert_not_called()
        by_phone, _ = self.request("login", dict(username=PHONE, password=PASSWORD))
        self.assertEqual(by_phone["user"]["id"], original["user"]["id"])
        by_sms, _ = self.request("sms-login", dict(phone=PHONE, code=self.sms_code("login")))
        self.assertEqual(by_sms["user"], original["user"])

    def test_password_change_revokes_outstanding_email_login_code(self):
        _, cookie = self.email_member()
        data = dict(email=EMAIL, code=self.issue(EMAIL, "login"))
        self.request("password", dict(oldPassword=PASSWORD, newPassword=NEW_PASSWORD), cookie)
        self.request("email-login", data, status=400)

    def test_email_code_login_is_single_use_and_not_a_password_reset(self):
        registered, _ = self.email_member()
        data = dict(email=EMAIL, code=self.issue(EMAIL, "login"))
        self.request("reset", dict(data, password=NEW_PASSWORD), status=400)
        login, session = self.request("email-login", data)
        self.assertEqual(login["user"], registered["user"])
        self.request("email-login", data, status=400)
        reset = dict(email=EMAIL, code=self.issue(EMAIL, "reset"), password=NEW_PASSWORD)
        self.request("email-login", reset, status=400)
        self.request("reset", reset)
        self.assertIsNone(self.request("me", cookie=session)[0]["user"])


if __name__ == "__main__":
    unittest.main()
