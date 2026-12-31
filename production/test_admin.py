"""Administrator HTTP integration with disposable accounts, SQLite and mocked email."""
from contextlib import closing
import hashlib
import json
import sqlite3
import unittest
from unittest.mock import patch

import account
import test_agent


ADMIN = "super@example.com"
MEMBER = "member@example.com"
PASSWORD = "sample-test-1"


class AdminAPI(unittest.TestCase):
    setUpClass = classmethod(test_agent.AgentAPI.setUpClass.__func__)
    tearDownClass = classmethod(test_agent.AgentAPI.tearDownClass.__func__)
    request = test_agent.AgentAPI.request
    issue = test_agent.AgentAPI.issue
    owner = test_agent.AgentAPI.owner
    cli = test_agent.AgentAPI.cli
    key = test_agent.AgentAPI.key
    plan = test_agent.AgentAPI.plan

    def setUp(self):
        test_agent.AgentAPI.setUp(self)
        binding = patch.object(account, "ADMIN_EMAIL_HASH", hashlib.sha256(ADMIN.encode()).hexdigest())
        binding.start()
        self.addCleanup(binding.stop)

    def elevate(self, cookie):
        self.request("code", dict(purpose="admin-access", password=PASSWORD), cookie)
        code = self.sender.call_args.args[2]
        self.request("admin-verify", dict(code=code), cookie)
        return code

    def test_admin_step_up(self):
        uid, cookie = self.owner(ADMIN)
        params = dict(userId=uid, view="overview")
        self.request("admin", params, cookie, 403)
        self.request("admin-action", dict(userId=uid), cookie, 403)
        self.request("code", dict(purpose="admin-access", password="incorrect-password"), cookie, 401)
        _, other = self.request("login", dict(email=ADMIN, password=PASSWORD))
        self.request("code", dict(purpose="admin-access", password=PASSWORD), cookie)
        code = self.sender.call_args.args[2]
        self.request("admin-verify", dict(code=code), other, 400)
        self.request("admin-verify", dict(code=code), cookie)
        self.request("admin-verify", dict(code=code), cookie, 400)
        self.request("admin", params, cookie)
        self.request("admin", params, other, 403)
        with patch.dict(account.admin_access, {}, clear=True):
            self.request("admin", params, cookie, 403)

    def test_admin_context_and_notice(self):
        uid, cookie = self.owner(ADMIN)
        self.request("code", dict(purpose="admin-access", password=PASSWORD), cookie)
        data = dict(code=self.sender.call_args.args[2])
        with patch.object(account.login_alerts, "enqueue") as notify:
            self.request("admin-verify", data, cookie, 400, headers={"User-Agent": "different"})
            notify.assert_not_called()
            self.request("admin-verify", data, cookie)
            notify.assert_called_once_with((ADMIN, "elevated"))
            self.request("admin", dict(userId=uid, view="overview"), cookie, 403,
                         headers={"X-Real-IP": "192.0.2.44"})
            notify.assert_called_with((ADMIN, "changed"))
            self.assertFalse(self.request("me", cookie=cookie)[0]["user"]["adminVerified"])

    def test_admin_timeout_and_logout(self):
        uid, cookie = self.owner(ADMIN)
        self.elevate(cookie)
        with patch.object(account.time, "monotonic", return_value=account.time.monotonic()+1801):
            self.request("admin", dict(userId=uid, view="overview"), cookie, 403)
        self.request("logout", {}, cookie)
        self.request("admin", dict(userId=uid, view="overview"), cookie, 401)

    def users(self):
        self.aid, self.admin = self.owner(ADMIN.upper())
        self.uid, self.member = self.owner(MEMBER)
        self.elevate(self.admin)

    def view(self, view, **params):
        return self.request("admin", dict(userId=self.aid, view=view, **params), self.admin)[0]

    def act(self, action, **changes):
        data = dict(userId=self.aid, action=action, target=self.uid, reason="test operation")
        return self.request("admin-action", {**data, **changes}, self.admin)[0]

    def test_partner_upgrade_preserves_existing_session(self):
        self.users()
        with closing(sqlite3.connect(account.DATABASE)) as db:
            db.execute("DROP TABLE partner_members")
        account.initialize()
        original = self.request("partner", {}, self.member)[0]["partner"]
        account.initialize()
        self.assertEqual(original, self.request("partner", {}, self.member)[0]["partner"])
        self.assertFalse(original["referred"])
        self.assertEqual(original["invited"], 0)
        self.request("partner-click", {"channelCode": original["channelCode"]}, self.member,
                     status=403, origin="https://other.example")
        self.assertEqual(self.view("detail", target=self.uid)["profile"]["partnerClicks"], 0)

    def test_partner_registration_and_click_attribution(self):
        self.request("partner", {}, status=401)
        self.request("partner-click", {}, status=401)
        self.users()
        first = self.request("partner", {}, self.member)[0]["partner"]
        email = "friend@example.com"
        form = dict(email=email, code=self.issue(email), password=PASSWORD)
        self.request("register", dict(form, inviteCode="DEMO-10"), status=400)
        friend, cookie = self.request("register", dict(form, inviteCode=first["inviteCode"]))
        second = self.request("partner", {}, cookie)[0]["partner"]
        self.assertTrue(second["referred"])
        self.assertNotEqual(first["inviteCode"], second["inviteCode"])
        self.assertNotEqual(first["channelCode"], second["channelCode"])
        self.assertEqual(self.request("partner", {}, self.member)[0]["partner"]["invited"], 1)
        self.request("partner-click", dict(channelCode=first["channelCode"]), cookie, status=409)
        self.request("partner-click", dict(channelCode=second["channelCode"], userId=self.uid), cookie)
        profile = self.view("detail", target=friend["user"]["id"])["profile"]
        self.assertEqual(profile["invitedBy"], MEMBER)
        self.assertEqual(profile["partnerClicks"], 1)
        self.assertTrue(profile["lastClick"])
        self.assertEqual(self.view("detail", target=self.uid)["profile"]["partnerClicks"], 0)
        self.assertEqual(self.view("users", q=second["channelCode"])["rows"][0]["id"], profile["id"])
        self.request("logout", {}, cookie)
        self.request("partner", {}, cookie, status=401)
        _, again = self.request("login", dict(username=email, password=PASSWORD, inviteCode="invalid"))
        self.assertEqual(self.request("partner", {}, again)[0]["partner"], second)

    def test_unverified_address_cannot_administer(self):
        with closing(sqlite3.connect(account.DATABASE)) as db, db:
            db.execute("INSERT INTO users VALUES (?,?,?,?,?,?)",
                       ("old", ADMIN, bytes(16), account.derive(PASSWORD, bytes(16)),
                        "zjyccloud", "2026-01-01T00:00:00+00:00"))
        account.initialize()
        creds = dict(email=ADMIN, password=PASSWORD)
        body, old = self.request("login", creds)
        self.assertFalse(body["user"].get("isAdmin"))
        self.request("admin", dict(userId="old", view="overview"), old, 403)
        _, cookie = self.request("login", creds)
        code = self.issue(ADMIN, "verify", cookie)
        result, _ = self.request("verify", dict(code=code), cookie)
        self.assertTrue(result["user"]["isAdmin"])
        self.assertIsNone(self.request("me", cookie=old)[0]["user"])

    def test_existing_verified_account_promoted_once(self):
        with patch.object(account, "ADMIN_EMAIL_HASH", "0" * 64):
            uid, cookie = self.owner(ADMIN)
        # Recreate the pre-admin schema inside the disposable database.
        with closing(sqlite3.connect(account.DATABASE)) as db, db:
            db.executescript("DROP TABLE admin_roles; DROP TABLE banned_users; "
                             "DROP TABLE login_events; DROP TABLE admin_audit;")
        account.initialize()
        with closing(sqlite3.connect(account.DATABASE + ".before-admin")) as backup:
            self.assertEqual(backup.execute("PRAGMA integrity_check").fetchone(), ("ok",))
            self.assertEqual(backup.execute("SELECT id FROM users").fetchall(), [(uid,)])
            self.assertEqual(backup.execute("SELECT user_id FROM sessions").fetchall(), [(uid,)])
        self.assertIsNone(self.request("me", cookie=cookie)[0]["user"])
        result, cookie = self.request("login", dict(email=ADMIN, password=PASSWORD))
        self.assertTrue(result["user"]["isAdmin"])
        account.initialize()
        self.elevate(cookie)
        self.request("admin", dict(userId=uid, view="overview"), cookie)

    def test_operator_permissions(self):
        self.users()
        address = "operations@example.com"
        with patch.object(account, "OPERATOR_EMAIL_HASH", hashlib.sha256(address.encode()).hexdigest()):
            uid, cookie = self.owner(address)
            account.initialize()
            self.assertEqual(self.request("me", cookie=cookie)[0]["user"]["adminRole"], "operator")
            self.request("admin", dict(view="users", userId=uid), cookie, 403)
            self.elevate(cookie)
            for view in ("users", "orders", "logins"):
                self.request("admin", dict(view=view, userId=uid), cookie)
            for view in ("keys", "overview", "audit", "instances"):
                self.request("admin", dict(view=view, userId=uid, adminRole="owner"), cookie, 403)
            detail, _ = self.request("admin", dict(view="detail", userId=uid, target=self.uid), cookie)
            self.assertFalse({"keys", "instances"} & detail.keys())
            for op in ("kick", "ban", "unban"):
                for target in (self.aid, uid, self.uid):
                    self.request("admin-action", dict(userId=uid, target=target, action=op, reason="test"),
                                 cookie, 200 if target == self.uid else 403)
            self.assertEqual(self.view("audit")["total"], 3)
        account.initialize()
        self.request("admin", dict(view="users", userId=uid), cookie, 403)

    def test_authorization_and_protection(self):
        self.users()
        self.assertTrue(self.request("me", cookie=self.admin)[0]["user"]["isAdmin"])
        self.assertFalse(self.request("me", cookie=self.member)[0]["user"].get("isAdmin"))
        action = dict(userId=self.aid, action="ban", target=self.uid, reason="test operation")
        for route, body in (("admin", dict(userId=self.aid, view="users")), ("admin-action", action)):
            self.request(route, body, status=401)
            self.request(route, body, self.admin, 403, origin="https://untrusted.example")
            self.request(route, dict(body, userId=self.uid), self.admin, 403)
            self.request(route, dict(body, userId=self.uid, isAdmin=True), self.member, 403)
            self.request(route, body, self.member, 403)
        for operation in ("ban", "kick"):
            self.request("admin-action", dict(action, target=self.aid, action=operation), self.admin, 403)
        self.request("admin-action", dict(action, reason="  "), self.admin, 400)
        self.assertEqual(self.view("audit")["total"], 0)
        self.assertEqual(self.request("me", cookie=self.member)[0]["user"]["id"], self.uid)

    def test_kick_ban_and_audit(self):
        self.users()
        secret = self.key((self.uid, self.member))
        creds = dict(email=MEMBER, password=PASSWORD)
        _, second = self.request("login", creds)
        self.assertTrue(self.act("kick")["ok"])
        for cookie in (self.member, second):
            self.assertIsNone(self.request("me", cookie=cookie)[0]["user"])
        self.cli("deployments", secret=secret)
        _, third = self.request("login", creds)
        plan = self.plan()
        self.act("ban")
        self.request("admin-action", dict(userId=self.aid, target=self.uid, action="ban",
                                          reason="duplicate"), self.admin, 409)
        self.assertIsNone(self.request("me", cookie=third)[0]["user"])
        self.request("login", creds, status=403)
        self.cli("deployments", secret=secret, status=(401, 403))
        self.cli("deploy", plan, secret, (401, 403))
        self.assertEqual(self.view("overview")["stats"]["banned"], 1)
        self.act("unban")
        self.assertIsNone(self.request("me", cookie=third)[0]["user"])
        self.request("login", creds)
        self.cli("deployments", secret=secret)
        rows = self.view("audit")["rows"]
        self.assertEqual([r["action"] for r in rows], ["unban", "ban", "kick"])
        for row in rows:
            self.assertEqual((row["actor"], row["email"], row["reason"]), (ADMIN, MEMBER, "test operation"))

    def test_views_and_personal_login_history(self):
        self.users()
        secret = self.key((self.uid, self.member), limit=2000)
        instance = self.cli("deploy", self.plan(), secret)["deployment"]
        self.request("login", dict(email=MEMBER, password=PASSWORD))
        self.request("login-history", status=401)
        history = self.request("login-history", cookie=self.member)[0]["events"]
        self.assertEqual([e["action"] for e in history], ["login", "register"])
        summary = self.view("overview")
        for name, n in dict(users=2, today=2, active=2, banned=0, instances=1, running=1, keys=1, orders=1).items():
            self.assertEqual(summary["stats"][name], n, name)
        self.assertTrue(summary["trend"])
        self.assertTrue(summary["stock"])
        users = self.view("users", q="MEMBER@")
        self.assertEqual(users["total"], 1)
        self.assertEqual(users["rows"][0]["id"], self.uid)
        self.assertEqual(self.view("users", q=self.aid)["rows"][0]["email"], ADMIN)
        detail = self.view("detail", target=self.uid)
        self.assertEqual(detail["profile"]["email"], MEMBER)
        self.assertEqual(detail["instances"][0]["id"], instance["id"])
        for view in ("logins", "instances", "orders", "keys"):
            result = self.view(view)
            self.assertEqual(result["total"], 3 if view == "logins" else 1, view)
            self.assertEqual(len(detail[view]), 2 if view == "logins" else 1)
            for value in (result, detail, users):
                for sensitive in (secret, PASSWORD, '"verifier"', '"digest"', '"salt"'):
                    self.assertNotIn(sensitive, json.dumps(value))


if __name__ == "__main__":
    unittest.main()
