"""Agent API integration with the real HTTP handler and disposable accounts."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.request import urlopen
import bundle_account
import unittest

import account
import test_account


TASK = dict(task="train", vram=24, count=1, budget=2000)


class AgentAPI(unittest.TestCase):
    setUpClass = classmethod(test_account.Accounts.setUpClass.__func__)
    tearDownClass = classmethod(test_account.Accounts.tearDownClass.__func__)
    setUp = test_account.Accounts.setUp
    request = test_account.Accounts.request
    issue = test_account.Accounts.issue

    def owner(self, email="owner@example.com"):
        result, cookie = self.request("register", dict(email=email, code=self.issue(email),
                                                        password="sample-test-1"))
        return result["user"]["id"], cookie

    def key(self, owner, scope="deploy", limit=300):
        uid, cookie = owner
        result, _ = self.request("issue-key", dict(userId=uid, name="test agent", scope=scope,
                                                   limit=limit), cookie)
        secret = result.pop("secret")
        self.assertTrue(secret)
        self.assertNotIn(secret, json.dumps(result))
        return secret

    def cli(self, route, data=None, secret=None, status=(200,)):
        # CLI requests carry neither a browser session nor an Origin.
        headers = {"Content-Type": "application/json"}
        if secret:
            headers["Authorization"] = "Bearer " + secret
        with closing(http.client.HTTPConnection(*self.server.server_address, timeout=10)) as conn:
            conn.request("GET" if data is None else "POST", account.PREFIX + route,
                         None if data is None else json.dumps(data), headers)
            response = conn.getresponse()
            body = json.loads(response.read())
            self.assertIn(response.status, status)
            self.assertIsNone(response.getheader("Set-Cookie"))
            self.assertIsNone(body.get("user"))
            if secret:
                self.assertNotIn(secret, json.dumps(body))
            return body

    def plan(self, **changes):
        task = {**TASK, **changes}
        selected = self.cli("recommend", task)["plans"][0]
        return dict(task, node=selected["node"], requestId="a"*32, confirm=True)

    def test_downloaded_cli(self):
        endpoint = "http://%s:%d/account-api/" % self.server.server_address
        with tempfile.TemporaryDirectory() as tmp:
            script = Path(tmp) / "aiyc.py"
            with urlopen(endpoint + "aiyc.py", timeout=5) as response:
                script.write_bytes(response.read())
            self.assertEqual(script.read_bytes(), account.agent_assets()["aiyc.py"])
            with urlopen(endpoint + "agent.md", timeout=5) as response:
                self.assertIn(b"aiyc.py recommend", response.read())
            bundled = {"__name__": "test_bundle", "__file__": "account.py"}
            exec(compile(bundle_account.build(), "account.py", "exec"), bundled)
            self.assertEqual(bundled["AGENT_ASSETS"], account.agent_assets())
            (Path(tmp) / "requirements.txt").write_text("diffusers", encoding="utf8")
            owner = self.owner()
            env = dict(os.environ, AIYC_AGENT_KEY=self.key(owner), PYTHONIOENCODING="utf-8")

            def run(*args):
                return json.loads(subprocess.check_output(
                    [sys.executable, str(script), "--endpoint", endpoint, *args],
                    env=env, cwd=tmp, timeout=10))

            plan = run("recommend", "--project", ".")
            self.assertEqual(plan["input"]["task"], "image")
            deployed = run("deploy", "--task", "image", "--node", str(plan["plans"][0]["node"]),
                           "--request-id", plan["requestId"], "--confirm")["deployment"]
            self.assertIn("ComfyUI", deployed["environment"])
            self.assertEqual(run("list")["deployments"], [deployed])

    def test_public_recommendation(self):
        for task in ("train", "inference", "image", "finetune"):
            plans = self.cli("recommend", dict(TASK, task=task, vram=48, count=2))["plans"]
            self.assertTrue(plans)
            prices = [p["hourly"] for p in plans]
            self.assertEqual(prices, sorted(prices))
            for p in plans:
                self.assertGreaterEqual(p["vram"], 48)
                self.assertGreaterEqual(p["available"], 2)
                self.assertEqual(p["hourly"], account.HOURLY_CENTS[p["node"]] * 2)
                self.assertLessEqual(p["hourly"], TASK["budget"])
                self.assertTrue(p["environment"] and p["reason"])
        self.assertEqual(self.cli("recommend", dict(TASK, vram=80, budget=200))["plans"], [])
        for field, invalid in (("count", True), ("task", "invalid"), ("budget", -1)):
            self.cli("recommend", {**TASK, field: invalid}, status=(400,))

    def test_key_isolation_and_revocation(self):
        alice, bob = self.owner(), self.owner("bob@example.com")
        self.request("keys", status=401)
        self.cli("deployments", status=(401,))
        self.request("issue-key", dict(userId=alice[0], name="demo", scope="deploy", limit=300),
                     bob[1], 403)
        secret = self.key(alice, scope="read")
        listed = self.request("keys", cookie=alice[1])[0]
        key, = listed["keys"]
        self.assertNotIn(secret, json.dumps(listed))
        self.assertEqual(self.request("keys", cookie=bob[1])[0]["keys"], [])
        self.assertEqual(self.cli("deployments", secret=secret)["deployments"], [])
        self.cli("deploy", self.plan(), secret, (403,))
        self.request("revoke-key", dict(userId=bob[0], id=key["id"]), bob[1], 404)
        self.request("revoke-key", dict(userId=alice[0], id=key["id"]), alice[1])
        self.cli("deployments", secret=secret, status=(401, 403))
        self.assertTrue(self.request("keys", cookie=alice[1])[0]["keys"][0]["revoked"])

    def test_deploy_retry_quota_and_accounting(self):
        alice = self.owner()
        secret, deploy = self.key(alice), self.plan()
        self.cli("deploy", dict(deploy, confirm=False), secret, (400, 403))
        self.assertFalse(self.request("workspace", cookie=alice[1])[0]["instances"])
        with ThreadPoolExecutor(2) as pool:
            first, retry = pool.map(lambda _: self.cli("deploy", deploy, secret)["deployment"], range(2))
        self.assertEqual(first["id"], retry["id"])
        self.assertTrue(first["steps"] and first["on"])
        self.cli("deploy", dict(deploy, requestId="b"*32), secret, (403, 409))
        account.initialize()
        self.assertEqual(self.cli("deployments", secret=secret)["deployments"][0]["id"], first["id"])
        instance, = self.request("workspace", cookie=alice[1])[0]["instances"]
        self.assertEqual(first["id"], instance["id"])
        self.assertEqual(first["hourly"], self.request("billing", cookie=alice[1])[0]["hourly"])
        self.assertEqual(self.cli("deployments", secret=self.key(alice, "read"))["deployments"], [])
        self.request("power", dict(userId=alice[0], id=first["id"], on=False), alice[1])
        self.assertFalse(self.cli("deployments", secret=secret)["deployments"][0]["on"])
        self.cli("deploy", dict(deploy, requestId="b"*32), secret)

    def test_web_deploy_rechecks_shared_inventory(self):
        uid, cookie = self.owner()
        # The RTX PRO 6000 pool contains exactly four 96 GB cards.
        plan = self.plan(vram=96, count=4, budget=4000)
        self.request("deploy", dict(plan, userId=uid), cookie, 403, origin="https://other.test")
        deployed = self.request("deploy", dict(plan, userId=uid), cookie)[0]["deployment"]
        self.assertEqual(self.request("keys", cookie=cookie)[0]["deployments"][0]["id"], deployed["id"])
        self.request("deploy", dict(plan, userId=uid, requestId="c"*32), cookie, 409)


if __name__ == "__main__":
    unittest.main()
