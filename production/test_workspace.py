"""Exercise the rental API over HTTP with temporary SQLite databases and real sessions."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
import sqlite3
import unittest
from unittest.mock import patch

import account
import test_account


SPEC = {"name": "训练", "node": 5, "image": 0, "disk": 100, "count": 2}
CREATE = {**SPEC, "requestId": "test-request-001"}
LEGACY = {**SPEC, "on": True}


class Workspace(unittest.TestCase):
    # Reuse the server fixture without inheriting the entire account test suite.
    setUpClass = classmethod(test_account.Accounts.setUpClass.__func__)
    tearDownClass = classmethod(test_account.Accounts.tearDownClass.__func__)
    raw_request = test_account.Accounts.request
    issue = test_account.Accounts.issue

    def setUp(self):
        test_account.Accounts.setUp(self)
        self.owners = {}

    def request(self, route, data=None, cookie="", status=200, origin=account.ORIGIN):
        if cookie and route in account.WORKSPACE_ACTIONS and data is not None:
            data = {"userId": self.owners[cookie], **data}
        body, new_cookie = self.raw_request(route, data, cookie, status, origin)
        if new_cookie and route in ("register", "login"):
            self.owners[new_cookie] = body["user"]["id"]
        return body, new_cookie

    def register(self, email="first@example.com"):
        return self.request("register", {"email": email, "code": self.issue(email),
                                         "password": "sample-test-1"})[1]

    def workspace(self, cookie):
        return self.request("workspace", cookie=cookie)[0]

    def test_auth_required(self):
        for action, data in (("workspace", None), ("create", CREATE), ("power", {}),
                             ("release", {}), ("profile", {}), ("import", {}), ("restart", {}),
                             ("save-image", {}), ("delete-image", {}), ("expand", {}), ("billing", None),
                             ("recharge", {}), ("dashboard", None), ("messages", None), ("badge", None),
                             ("read-message", {}), ("settings", None), ("save-settings", {})):
            with self.subTest(action=action):
                self.request(action, data, status=401)
        cookie = self.register()
        self.raw_request("create", CREATE, cookie, 403)
        self.request("create", {**CREATE, "userId": "wrong-user"}, cookie, 403)
        self.request("create", CREATE, cookie, 403, origin="https://example.test")
        self.request("logout", {}, cookie)
        self.request("workspace", cookie=cookie, status=401)

    def test_cross_session_and_retries(self):
        first = self.register()
        second = self.request("login", {"username": "first@example.com", "password": "sample-test-1"})[1]
        before = self.workspace(first)
        self.assertFalse(before["imported"])
        self.assertEqual(before["instances"], [])
        self.assertEqual(before["available"], [6, 4, 8, 4, 5, 2])
        for nickname in ("云", "创" * 24):
            saved, _ = self.request("profile", {"nickname": nickname}, first)
            self.assertEqual(saved["profile"]["nickname"], nickname)
        created, _ = self.request("create", CREATE, first)
        instance, = created["instances"]
        self.assertTrue(instance["id"])
        self.assertTrue(instance["createdAt"])
        self.assertTrue(instance["on"])
        for key, value in SPEC.items():
            self.assertEqual(instance[key], value)
        account.initialize()
        self.assertEqual(created, self.workspace(second))
        self.assertEqual(created, self.request("create", CREATE, second)[0])
        self.request("create", {**CREATE, "disk": 200}, second, 409)
        self.assertEqual(self.workspace(first)["instances"], [instance])

    def test_shared_inventory_and_ownership(self):
        alice, bob = self.register(), self.register("second@example.com")
        self.request("profile", {"nickname": "私有昵称"}, alice)
        result, _ = self.request("create", CREATE, alice)
        ref = {"id": result["instances"][0]["id"]}
        other = self.workspace(bob)
        self.assertNotEqual(other["profile"]["nickname"], "私有昵称")
        self.assertEqual(other["instances"], [])
        self.assertEqual(other["available"][5], 0)
        self.request("power", {**ref, "on": False}, bob, 404)
        self.request("release", ref, bob, 404)
        self.request("create", CREATE, bob, 409)
        self.assertEqual(result, self.workspace(alice))
        self.request("power", {**ref, "on": False}, alice)
        self.assertEqual(self.workspace(bob)["available"][5], 2)
        other, _ = self.request("create", CREATE, bob)
        self.request("power", {**ref, "on": True}, alice, 409)
        self.request("release", {"id": other["instances"][0]["id"]}, bob)
        self.request("power", {**ref, "on": True}, alice)
        self.assertEqual(self.workspace(bob)["available"][5], 0)
        self.request("release", ref, alice)
        self.assertEqual(self.workspace(alice)["instances"], [])
        self.assertEqual(self.request("create", CREATE, alice)[0]["instances"], [])
        self.assertEqual(self.workspace(bob)["available"][5], 2)

    def test_boot_and_restart(self):
        alice, bob = self.register(), self.register("bob@example.com")
        state, _ = self.request("create", CREATE, alice)
        instance, = state["instances"]
        ref = {"id": instance["id"]}
        self.assertEqual(instance["startedAt"], instance["createdAt"])
        self.request("restart", ref, bob, 404)
        self.raw_request("restart", ref, alice, 403)
        self.assertEqual(state, self.request("power", {**ref, "on": True}, alice)[0])
        restarted, _ = self.request("restart", ref, alice)
        first = restarted["instances"][0]["startedAt"]
        self.assertGreater(first, instance["startedAt"])
        self.assertEqual(restarted["available"], state["available"])
        account.initialize()
        self.assertEqual(restarted, self.workspace(alice))
        off, _ = self.request("power", {**ref, "on": False}, alice)
        self.assertIsNone(off["instances"][0]["startedAt"])
        self.request("restart", ref, alice, 409)
        self.assertEqual(off, self.workspace(alice))
        on, _ = self.request("power", {**ref, "on": True}, alice)
        self.assertGreater(on["instances"][0]["startedAt"], first)
        self.request("release", ref, alice)
        self.request("restart", ref, alice, 404)
        with closing(sqlite3.connect(account.DATABASE)) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM instance_boots").fetchone()[0], 0)

    def test_boot_migration(self):
        cookie = self.register()
        state, _ = self.request("create", CREATE, cookie)
        with closing(sqlite3.connect(account.DATABASE)) as db, db:
            db.execute("DROP TABLE instance_boots")
        account.initialize()
        state["instances"][0]["startedAt"] = None
        self.assertEqual(self.workspace(cookie), state)
        with closing(sqlite3.connect(account.DATABASE + ".before-boots")) as db:
            self.assertEqual(db.execute("SELECT id FROM simulated_instances").fetchone()[0],
                             state["instances"][0]["id"])
            self.assertIsNone(db.execute("SELECT 1 FROM sqlite_master WHERE name='instance_boots'").fetchone())

    def test_concurrent_retries(self):
        cookie = self.register()
        with ThreadPoolExecutor(max_workers=3) as pool:
            results = list(pool.map(lambda _: self.request("create", CREATE, cookie)[0], range(3)))
        self.assertEqual(len(results[0]["instances"]), 1)
        self.assertEqual(results, [self.workspace(cookie)] * 3)

    def test_upgrade_backs_up_existing_accounts(self):
        cookie = self.register()
        source = account.DATABASE
        legacy = str(Path(source).with_name("legacy.db"))
        with closing(sqlite3.connect(source)) as original, closing(sqlite3.connect(legacy)) as old, old:
            for table in ("users", "sessions", "verified_email"):
                old.execute(original.execute("SELECT sql FROM sqlite_master WHERE name=?", (table,)).fetchone()[0])
                for row in original.execute(f"SELECT * FROM {table}"):
                    old.execute(f"INSERT INTO {table} VALUES ({','.join('?' for _ in row)})", row)
        with patch.object(account, "DATABASE", legacy):
            account.initialize()
            self.assertTrue(self.workspace(cookie)["user"]["emailVerified"])
            self.request("create", CREATE, cookie)
            account.initialize()
            self.assertEqual(len(self.workspace(cookie)["instances"]), 1)
            with closing(sqlite3.connect(legacy + ".before-workspace")) as backup:
                self.assertEqual(backup.execute("PRAGMA integrity_check").fetchone(), ("ok",))
                self.assertEqual(backup.execute("SELECT id FROM users").fetchone()[0], self.owners[cookie])
                self.assertIsNone(backup.execute("SELECT 1 FROM sqlite_master WHERE name='rental_profiles'").fetchone())

    def test_import_atomic_and_idempotent(self):
        first, second = self.register(), self.register("second@example.com")
        self.request("create", CREATE, first)
        invalid = {"instances": [LEGACY, {**LEGACY, "count": -1}], "offset": 0, "final": True}
        self.request("import", invalid, second, 400)
        self.assertFalse(self.workspace(second)["imported"])
        self.assertEqual(self.workspace(second)["instances"], [])
        data = {"instances": [LEGACY, {**LEGACY, "name": "关机实例", "node": 1, "on": False}],
                "offset": 0, "final": True}
        result, _ = self.request("import", data, second)
        self.assertTrue(result["imported"])
        self.assertEqual(len(result["instances"]), 2)
        self.assertFalse(any(row["on"] for row in result["instances"]))
        self.assertEqual(result["available"], [6, 4, 8, 4, 5, 0])
        account.initialize()
        self.assertEqual(result, self.request("import", data, second)[0])
        self.assertFalse(self.workspace(first)["imported"])

    def test_resume_import(self):
        cookie = self.register()
        batch = {"instances": [{**LEGACY, "name": str(n)} for n in range(10)],
                 "offset": 0, "final": False}
        first, _ = self.request("import", batch, cookie)
        self.assertFalse(first["imported"])
        self.assertEqual(first["importOffset"], 10)
        self.assertEqual(first["instances"], [])
        self.assertEqual(first["available"][5], 2)
        account.initialize()
        self.assertEqual(first, self.workspace(cookie))
        self.assertEqual(first, self.request("import", batch, cookie)[0])
        self.request("import", {**batch, "offset": 8}, cookie, 409)
        self.request("import", {**batch, "instances": [LEGACY]}, cookie, 409)
        result, _ = self.request("import", {"instances": [LEGACY], "offset": 10, "final": True}, cookie)
        self.assertTrue(result["imported"])
        self.assertEqual(len(result["instances"]), 11)
        self.assertEqual(sum(row["on"] for row in result["instances"]), 1)
        self.assertTrue(all(row["startedAt"] is None for row in result["instances"]))

    def test_import_limit(self):
        cookie = self.register()
        for offset in range(0, 90, 10):
            self.request("import", {"instances": [LEGACY]*10, "offset": offset, "final": False}, cookie)
        self.request("import", {"instances": [LEGACY]*9, "offset": 90, "final": False}, cookie)
        self.request("import", {"instances": [LEGACY]*2, "offset": 99, "final": True}, cookie, 409)
        self.request("import", {"instances": [LEGACY], "offset": 99, "final": False}, cookie, 409)
        state = self.workspace(cookie)
        self.assertEqual(state["instances"], [])
        self.assertEqual(state["importOffset"], 99)
        final, _ = self.request("import", {"instances": [LEGACY], "offset": 99, "final": True}, cookie)
        self.assertEqual(len(final["instances"]), 100)

    def test_market_configurations(self):
        cookie = self.register()
        for image in range(8):
            config = dict(name=f"训练-{image}", node=2, image=image, disk=(50,100,200,500)[image%4],
                          count=(1,2,4,8)[image%4], requestId=f"market-create-{image:04}")
            result, _ = self.request("create", config, cookie)
            saved = self.workspace(cookie)["instances"][0]
            for field in ("disk", "count", "name", "node", "image"):
                self.assertEqual(saved[field], config[field])
            self.assertEqual(result["available"][2], 8 - config["count"])
            self.request("release", {"id": saved["id"]}, cookie)

    def test_inventory_changed_before_confirmation(self):
        first, second = self.register(), self.register("other@example.com")
        self.assertEqual(self.workspace(second)["available"][5], 2)
        created, _ = self.request("create", CREATE, first)
        self.request("create", CREATE, second, 409)
        self.assertEqual(self.workspace(second)["instances"], [])
        self.request("release", {"id": created["instances"][0]["id"]}, first)
        self.assertEqual(len(self.request("create", CREATE, second)[0]["instances"]), 1)

    def test_personal_image_lifecycle(self):
        alice, bob = self.register(), self.register("bob@example.com")
        source = self.request("create", CREATE, alice)[0]["instances"][0]
        ref = {"id": source["id"]}
        save = {**ref, "name": "模型环境", "description": " 训练配置 "}
        self.request("save-image", save, alice, 409)
        self.request("power", {**ref, "on": False}, alice)
        self.request("save-image", save, bob, 404)
        for invalid in ({"name": ""}, {"name": "x"*33}, {"description": "x"*121}):
            self.request("save-image", {**save, **invalid}, alice, 400)
        image, = self.request("save-image", save, alice)[0]["personalImages"]
        self.assertRegex(image["id"], "^[0-9a-f]{32}$")
        self.assertEqual(image["sourceId"], source["id"])
        self.assertEqual(image["sourceName"], source["name"])
        self.assertEqual(image["description"], "训练配置")
        self.assertEqual(image["image"], source["image"])
        self.request("save-image", save, alice, 409)
        self.assertEqual(self.workspace(bob)["personalImages"], [])
        self.request("release", ref, alice)
        self.request("save-image", save, alice, 404)
        clone = {**CREATE, "personalImageId": image["id"], "requestId": "test-request-002", "disk": 50}
        self.request("create", clone, bob, 404)
        self.request("create", {**clone, "image": 2}, alice, 400)
        created, = self.request("create", clone, alice)[0]["instances"]
        self.assertEqual(created["disk"], 50)
        self.assertEqual(created["personalImageId"], image["id"])
        self.assertEqual(created["personalImageName"], image["name"])
        self.request("create", {**clone, "personalImageId": None}, alice, 409)
        delete = {"id": image["id"]}
        self.request("delete-image", delete, bob, 404)
        state, _ = self.request("delete-image", delete, alice)
        self.assertEqual(state["personalImages"], [])
        self.assertEqual(state["instances"], [created])
        account.initialize()
        self.assertEqual(self.request("create", clone, alice)[0], state)
        self.request("create", {**clone, "requestId": "test-request-003"}, alice, 404)

    def test_personal_image_limit(self):
        cookie = self.register()
        source = self.request("create", CREATE, cookie)[0]["instances"][0]
        self.request("power", {"id": source["id"], "on": False}, cookie)
        with closing(sqlite3.connect(account.DATABASE)) as db, db:
            db.executemany("INSERT INTO personal_images VALUES (?,?,?,?,?,?,NULL)",
                           [(f"{i:032x}", self.owners[cookie], source["id"], str(i), "", source["createdAt"])
                            for i in range(50)])
        data = {"id": source["id"], "name": "new"}
        self.request("save-image", data, cookie, 409)
        self.request("delete-image", {"id": "0"*32}, cookie)
        self.assertEqual(len(self.request("save-image", data, cookie)[0]["personalImages"]), 50)

    def test_expand_preserves_create_request(self):
        alice, bob = self.register(), self.register("bob@example.com")
        state, _ = self.request("create", CREATE, alice)
        row, = state["instances"]
        ref = {"id": row["id"]}
        data = {**ref, "disk": 130}
        self.request("expand", data, bob, 404)
        for invalid in (101, 510, "130", True, None):
            self.request("expand", {**ref, "disk": invalid}, alice, 400)
        enlarged, _ = self.request("expand", data, alice)
        self.assertEqual(enlarged["instances"], [{**row, "disk": 130}])
        self.assertEqual(enlarged["available"], state["available"])
        self.assertEqual(self.request("expand", data, alice)[0], enlarged)
        self.request("expand", {**ref, "disk": 100}, alice, 409)
        self.request("power", {**ref, "on": False}, alice)
        final, _ = self.request("expand", {**ref, "disk": 500}, alice)
        self.assertEqual(final["instances"][0]["disk"], 500)
        account.initialize()
        self.assertEqual(self.request("create", CREATE, alice)[0], final)
        self.request("create", {**CREATE, "disk": 500}, alice, 409)
        self.request("release", ref, alice)
        self.request("expand", data, alice, 404)

    def test_images_migration(self):
        cookie = self.register()
        state, _ = self.request("create", CREATE, cookie)
        with closing(sqlite3.connect(account.DATABASE)) as db, db:
            for table in ("instance_images", "personal_images", "expanded_disks"):
                db.execute("DROP TABLE " + table)
        account.initialize()
        self.assertEqual(state, self.workspace(cookie))
        with closing(sqlite3.connect(account.DATABASE + ".before-images")) as db:
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchone(), ("ok",))
            self.assertEqual(db.execute("SELECT id FROM simulated_instances").fetchone()[0],
                             state["instances"][0]["id"])

    def test_recharge_isolated_and_idempotent(self):
        alice, bob = self.register(), self.register("second@example.com")
        body = {"amount": 1055, "requestId": "a"*32}
        for bad in (True, -10, 99, 1000001, 200.5, "500"):
            self.request("recharge", {**body, "amount": bad}, alice, 400)
        self.request("recharge", {**body, "requestId": ""}, alice, 400)
        self.request("recharge", {**body, "userId": self.owners[bob]}, alice, 403)
        with ThreadPoolExecutor(2) as pool:
            for result in pool.map(lambda _: self.request("recharge", body, alice)[0], range(2)):
                self.assertEqual(result["balance"], 1055)
                self.assertEqual(len(result["orders"]), 1)
        self.request("recharge", {**body, "amount": 200}, alice, 409)
        self.assertEqual(self.request("billing", cookie=bob)[0]["orders"], [])
        self.assertEqual(self.request("recharge", body, bob)[0]["credited"], 1055)

    def test_simulated_usage(self):
        alice, bob = self.register(), self.register("second@example.com")
        def bill():
            return self.request("billing", cookie=alice)[0]
        iid = self.request("create", CREATE, alice)[0]["instances"][0]["id"]
        ref = {"id": iid}
        self.request("create", CREATE, alice)
        self.request("power", {**ref, "on": True}, alice)
        self.assertEqual(len(bill()["orders"]), 1)
        self.assertEqual(bill()["hourly"], 3600)
        with closing(sqlite3.connect(account.DATABASE)) as db, db:
            db.execute("UPDATE billing_orders SET created_at='2020-01-01T00:00:00+00:00' WHERE instance_id=?", (iid,))
        self.request("restart", ref, alice)
        first = bill()["orders"][1]
        self.assertTrue(first["endedAt"])
        self.assertEqual(first["amount"], first["seconds"])
        self.assertGreater(first["amount"], 0)
        self.request("power", {**ref, "on": False}, alice)
        stopped = bill()
        self.assertEqual(stopped["hourly"], 0)
        self.assertEqual(stopped["balance"], -stopped["spent"])
        self.request("power", {**ref, "on": True}, alice)
        self.request("release", ref, alice)
        account.initialize()
        final = bill()
        self.assertEqual(final["orders"][1:], stopped["orders"])
        self.assertTrue(all(x["endedAt"] for x in final["orders"]))
        self.assertEqual(final["hourly"], 0)
        self.assertEqual(self.request("billing", cookie=bob)[0]["orders"], [])

    def test_billing_upgrade(self):
        cookie = self.register()
        self.request("create", CREATE, cookie)
        with closing(sqlite3.connect(account.DATABASE)) as db, db:
            db.execute("DROP TABLE billing_orders")
            db.execute("UPDATE instance_boots SET started_at='2020-01-01T00:00:00+00:00'")
        account.initialize()
        account.initialize()
        order, = self.request("billing", cookie=cookie)[0]["orders"]
        self.assertLess(order["seconds"], 60)
        self.assertTrue(Path(account.DATABASE + ".before-billing").is_file())

    def test_settings_partial_updates_are_private(self):
        alice, bob = self.register(), self.register("second@example.com")
        defaults = dict(company="", role="", email="", usage=True, recharge=True, warning=True)
        self.assertEqual(self.request("settings", cookie=alice)[0]["settings"], defaults)
        self.request("save-settings", {"userId": self.owners[bob], "company": "x"}, alice, 403)
        self.request("save-settings", {"nickname": " 云 ", "company": " 研发组 ", "role": " 工程师 "}, alice)
        self.request("save-settings", {"email": " Example@Example.COM "}, alice)
        self.request("save-settings", {"warning": False}, alice)
        account.initialize()
        session = self.request("login", {"username": "first@example.com", "password": "sample-test-1"})[1]
        result = self.request("settings", cookie=session)[0]
        self.assertEqual(result["profile"]["nickname"], "云")
        self.assertEqual(result["settings"], dict(defaults, company="研发组", role="工程师",
                                                   email="example@example.com", warning=False))
        self.assertEqual(result["user"]["username"], "first@example.com")
        self.assertTrue(result["user"]["emailVerified"])
        self.assertEqual(self.request("settings", cookie=bob)[0]["settings"], defaults)
        self.assertEqual(self.request("save-settings", {"email": ""}, alice)[0]["settings"]["email"], "")

    def test_settings_invalid_updates_roll_back(self):
        cookie = self.register()
        before = self.request("settings", cookie=cookie)[0]
        for invalid in ({}, {"nickname": ""}, {"nickname": "组长", "email": "x@y"},
                        {"nickname": "x"*25}, {"company": "x"*41}, {"role": "x"*25},
                        {"company": None}, {"email": 1}, {"role": "a\nb"}, {"usage": 0},
                        {"recharge": "false"}, {"warning": None}, {"system": False}):
            self.request("save-settings", invalid, cookie, 400)
        self.assertEqual(before, self.request("settings", cookie=cookie)[0])

    def test_notification_preferences_and_upgrade(self):
        cookie = self.register()
        with closing(sqlite3.connect(account.DATABASE)) as db, db:
            db.execute("DROP TABLE user_settings")
        account.initialize()
        self.assertTrue(Path(account.DATABASE + ".before-settings").is_file())
        self.request("create", CREATE, cookie)
        self.request("recharge", {"amount": 1000, "requestId": "f"*32}, cookie)
        self.request("save-settings", dict(warning=False, usage=False, recharge=False), cookie)
        for action in ("dashboard", "messages"):
            result = self.request(action, cookie=cookie)[0]
            self.assertEqual([m["kind"] for m in result["messages"]], ["system"])
            self.assertEqual(result["summary"]["warning"], "low")
            self.assertEqual(result["summary"]["unread"], 1)
        self.request("read-message", {"id": "all"}, cookie)
        self.assertEqual(self.request("badge", cookie=cookie)[0]["unread"], 0)
        self.request("save-settings", {"recharge": True}, cookie)
        self.assertEqual(self.request("badge", cookie=cookie)[0]["unread"], 1)
        self.assertEqual([m["kind"] for m in self.request("messages", cookie=cookie)[0]["messages"]],
                         ["recharge", "system"])

    def test_message_reads_are_private_and_persistent(self):
        alice, bob = self.register(), self.register("second@example.com")
        fresh = self.request("messages", cookie=alice)[0]
        system, = fresh["messages"]
        self.assertEqual(system["kind"], "system")
        self.assertFalse(system["read"])
        self.assertEqual(fresh["summary"]["unread"], 1)
        self.request("read-message", {"id": "all", "userId": self.owners[bob]}, alice, 403)
        self.request("read-message", {"id": "missing"}, alice, 404)
        for _ in range(2):
            result = self.request("read-message", {"id": system["id"]}, alice)[0]
            self.assertEqual(result["summary"]["unread"], 0)
            self.assertTrue(result["messages"][0]["read"])
        account.initialize()
        second = self.request("login", {"username": "first@example.com", "password": "sample-test-1"})[1]
        self.assertEqual(self.request("dashboard", cookie=second)[0]["summary"]["unread"], 0)
        credit = {"amount": 500, "requestId": "b"*32}
        self.request("recharge", credit, second)
        self.request("recharge", credit, second)
        inbox = self.request("messages", cookie=alice)[0]
        self.assertEqual(inbox["summary"]["unread"], 1)
        payment, = [m for m in inbox["messages"] if m["kind"] == "recharge"]
        self.request("read-message", {"id": payment["id"]}, bob, 404)
        self.assertEqual(self.request("messages", cookie=bob)[0]["summary"]["unread"], 1)
        self.assertEqual(self.request("read-message", {"id": "all"}, second)[0]["summary"]["unread"], 0)
        self.assertTrue(all(m["read"] for m in self.request("messages", cookie=alice)[0]["messages"]))
        self.assertEqual(self.request("badge", cookie=alice)[0]["unread"], 0)
        self.assertEqual(self.request("badge", cookie=bob)[0]["unread"], 1)

    def test_dashboard_warning_lifecycle(self):
        cookie = self.register()

        def dashboard(warning):
            data = self.request("dashboard", cookie=cookie)[0]
            summary = data["summary"]
            self.assertEqual(summary["warning"], warning)
            self.assertEqual(any(m["kind"] == "warning" for m in data["messages"]), bool(warning))
            self.assertLessEqual(len(data["messages"]), 3)
            return data

        self.assertEqual(dashboard(None)["instances"], [])
        iid = self.request("create", CREATE, cookie)[0]["instances"][0]["id"]
        active = dashboard("empty")
        self.assertEqual(active["summary"]["hourly"], 3600)
        self.assertEqual(active["summary"]["current"], active["summary"]["spent"])
        self.assertTrue(any(m["kind"] == "usage" for m in active["messages"]))
        self.request("read-message", {"id": "all"}, cookie)
        self.assertEqual(dashboard("empty")["summary"]["unread"], 0)
        self.request("recharge", {"amount": 1000, "requestId": "c"*32}, cookie)
        low = dashboard("low")["summary"]
        self.assertEqual(low["unread"], 2)
        self.assertEqual(low["balance"], 1000 - low["spent"])
        self.request("power", {"id": iid, "on": False}, cookie)
        stopped = dashboard(None)["summary"]
        self.assertEqual(stopped["hourly"], 0)
        self.assertEqual(stopped["current"], 0)
        self.request("power", {"id": iid, "on": True}, cookie)
        dashboard("low")
        self.request("recharge", {"amount": 5000, "requestId": "d"*32}, cookie)
        final = dashboard(None)
        inbox = self.request("messages", cookie=cookie)[0]
        self.assertGreater(len(inbox["messages"]), 3)
        self.assertEqual(final["summary"]["unread"], inbox["summary"]["unread"])
        self.assertFalse(any(m["kind"] == "warning" for m in inbox["messages"]))

    def test_validation(self):
        cookie = self.register()
        for key, value in (("requestId", "short"), ("requestId", "a"*65), ("requestId", "!"*16),
                           ("count", 3), ("count", True), ("disk", 42), ("node", -1),
                           ("node", 6), ("image", 8), ("image", False), ("name", "x"*49)):
            with self.subTest(key=key, value=value):
                self.request("create", {**CREATE, key: value}, cookie, 400)
        for nickname in (" ", None, "x"*25):
            self.request("profile", {"nickname": nickname}, cookie, 400)
        self.assertEqual(self.workspace(cookie)["instances"], [])
        row = self.request("create", CREATE, cookie)[0]["instances"][0]
        self.request("power", {"id": row["id"], "on": "false"}, cookie, 400)
        self.assertTrue(self.workspace(cookie)["instances"][0]["on"])


if __name__ == "__main__":
    unittest.main()
