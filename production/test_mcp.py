"""Exercise the public MCP transport and key-scoped tools against disposable SQLite state."""
from contextlib import closing
import http.client
import json
import unittest

import account
import test_agent


SPEC = dict(task="train", vram=24, count=1, budget=500)
VERSION = "2025-11-25"


class MCP(unittest.TestCase):
    setUpClass = classmethod(test_agent.AgentAPI.setUpClass.__func__)
    tearDownClass = classmethod(test_agent.AgentAPI.tearDownClass.__func__)
    setUp = test_agent.AgentAPI.setUp
    request = test_agent.AgentAPI.request
    issue = test_agent.AgentAPI.issue
    owner = test_agent.AgentAPI.owner
    key = test_agent.AgentAPI.key

    def post(self, message, key=None, status=200, **extra):
        headers = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream",
                   "MCP-Protocol-Version": VERSION, **extra}
        if key:
            headers["Authorization"] = "Bearer " + key
        with closing(http.client.HTTPConnection(*self.server.server_address, timeout=10)) as conn:
            conn.request("POST", account.PREFIX + "mcp", json.dumps(message), headers)
            response = conn.getresponse()
            raw = response.read()
            self.assertEqual(response.status, status)
            self.assertIsNone(response.getheader("Set-Cookie"))
            if key:
                self.assertNotIn(key.encode(), raw)
            if status == 202:
                self.assertFalse(raw)
            if status == 200:
                self.assertEqual(response.headers.get_content_type(), "application/json")
                data = json.loads(raw)
                self.assertEqual(data["jsonrpc"], "2.0")
                self.assertEqual(data["id"], message["id"])
                return data

    def rpc(self, method, params=None, key=None):
        return self.post(dict(jsonrpc="2.0", id="test-1", method=method, params=params or {}), key)

    def tool(self, name, arguments, key=None, error=False):
        result = self.rpc("tools/call", dict(name=name, arguments=arguments), key)["result"]
        self.assertEqual(result.get("isError", False), error, result)
        self.assertEqual(result["content"][0]["type"], "text")
        if not error:
            return result["structuredContent"]

    def plan(self):
        selection = self.tool("recommend_gpu", SPEC)
        self.assertRegex(selection["requestId"], "^[0-9a-f]{32}$")
        return dict(SPEC, node=selection["plans"][0]["node"], requestId=selection["requestId"], confirm=True)

    def test_transport(self):
        init = self.rpc("initialize", dict(protocolVersion=VERSION, capabilities={},
                                           clientInfo=dict(name="local-test", version="1")))["result"]
        self.assertEqual(init["protocolVersion"], VERSION)
        self.assertIn("tools", init["capabilities"])
        self.post(dict(jsonrpc="2.0", method="notifications/initialized"), status=202)
        self.assertEqual(self.rpc("ping")["result"], {})
        tools = self.rpc("tools/list")["result"]["tools"]
        self.assertTrue({"recommend_gpu", "create_instance", "list_instances", "deploy_environment",
                         "stop_instance", "release_instance"} <= {tool["name"] for tool in tools})
        for tool in tools:
            self.assertEqual(tool["inputSchema"]["type"], "object")
        self.assertEqual(self.rpc("missing/method")["error"]["code"], -32601)
        self.post(dict(jsonrpc="2.0", method="ping", id=4), status=403, Origin="https://other.test")

    def test_lifecycle(self):
        uid, cookie = self.owner()
        key, plan = self.key((uid, cookie)), self.plan()
        before = self.request("workspace", cookie=cookie)[0]["available"]
        created = self.tool("create_instance", plan, key)["deployment"]
        self.assertTrue(created["on"])
        self.assertFalse(created["ready"])
        self.assertFalse(self.request("workspace", cookie=cookie)[0]["instances"][0]["mcpReady"])
        self.assertEqual(self.tool("create_instance", plan, key)["deployment"]["id"], created["id"])
        after = self.request("workspace", cookie=cookie)[0]["available"]
        self.assertEqual(before[plan["node"]] - after[plan["node"]], 1)
        self.assertEqual(self.request("billing", cookie=cookie)[0]["hourly"], created["hourly"])
        self.tool("create_instance", self.plan(), key, error=True)  # aggregate key limit
        ref = dict(id=created["id"], confirm=True)
        for _ in range(2):
            self.assertTrue(self.tool("deploy_environment", ref, key)["deployment"]["ready"])
        self.assertTrue(self.request("workspace", cookie=cookie)[0]["instances"][0]["mcpReady"])
        self.tool("release_instance", ref, key, error=True)
        self.assertTrue(self.tool("list_instances", {}, key)["deployments"][0]["on"])
        self.assertFalse(self.tool("stop_instance", ref, key)["deployment"]["on"])
        self.assertEqual(self.request("workspace", cookie=cookie)[0]["available"], before)
        self.assertEqual(self.request("billing", cookie=cookie)[0]["hourly"], 0)
        self.assertTrue(self.tool("release_instance", ref, key)["deployment"]["released"])
        self.assertTrue(self.tool("release_instance", ref, key)["deployment"]["released"])
        self.assertTrue(self.tool("create_instance", plan, key)["deployment"]["released"])
        self.assertEqual(self.tool("list_instances", {}, key)["deployments"], [])
        self.assertEqual(self.request("workspace", cookie=cookie)[0]["instances"], [])

    def test_cli_instances_remain_outside_mcp_control(self):
        owner = self.owner()
        key, plan = self.key(owner), self.plan()
        cli_result = test_agent.AgentAPI.cli(self, "deploy", plan, key)["deployment"]
        self.assertFalse(cli_result["managed"])
        for action in ("stop_instance", "release_instance", "deploy_environment"):
            self.tool(action, dict(id=cli_result["id"], confirm=True), key, error=True)
        self.tool("create_instance", plan, key, error=True)
        self.assertTrue(self.tool("list_instances", {}, key)["deployments"][0]["on"])

    def test_protocol_errors(self):
        self.post(dict(jsonrpc="2.0", id=1, method="ping"), status=400,
                  **{"MCP-Protocol-Version": "unknown"})
        self.assertEqual(self.rpc("tools/call", ["invalid"])["error"]["code"], -32602)
        self.tool("recommend_gpu", dict(SPEC, extra=True), error=True)
        with closing(http.client.HTTPConnection(*self.server.server_address, timeout=10)) as conn:
            conn.request("GET", account.PREFIX + "mcp")
            self.assertEqual(conn.getresponse().status, 405)

    def test_key_boundaries(self):
        owner, other = self.owner(), self.owner("other@example.com")
        uid, cookie = owner
        key, plan = self.key(owner), self.plan()
        key_id = self.request("keys", cookie=cookie)[0]["keys"][0]["id"]
        for invalid in (None, "aiyc_sim_" + "a"*43, self.key(owner, "read")):
            self.tool("create_instance", plan, invalid, error=True)
        self.tool("create_instance", dict(plan, confirm=False), key, error=True)
        self.assertFalse(self.request("workspace", cookie=cookie)[0]["instances"])
        instance = self.tool("create_instance", plan, key)["deployment"]
        ref = dict(id=instance["id"], confirm=True)
        for wrong in (self.key(owner), self.key(other)):
            self.assertEqual(self.tool("list_instances", {}, wrong)["deployments"], [])
            for action in ("deploy_environment", "stop_instance", "release_instance"):
                self.tool(action, ref, wrong, error=True)
        self.tool("stop_instance", dict(ref, confirm=False), key, error=True)
        self.request("revoke-key", dict(userId=uid, id=key_id), cookie)
        self.tool("stop_instance", ref, key, error=True)
        self.tool("list_instances", {}, key, error=True)
        self.assertTrue(self.request("workspace", cookie=cookie)[0]["instances"][0]["on"])


if __name__ == "__main__":
    unittest.main()
