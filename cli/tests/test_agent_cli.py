"""End-to-end tests against a disposable local HTTP fixture."""
import io
import json
import os
import sys
import tempfile
import threading
import unittest
from contextlib import redirect_stdout, redirect_stderr
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from aiyc_cli import agent


class Stub(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        data = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        self.server.calls.append((self.path, self.headers.get("Authorization"), json.loads(data or b"{}")))
        if self.server.redirect:
            self.send_response(302)
            self.send_header("Location", "/other")
            self.end_headers()
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{"plans": [], "deployments": []}')

    do_POST = do_GET


class AgentCLI(unittest.TestCase):
    def setUp(self):
        server = HTTPServer(("127.0.0.1", 0), Stub)
        server.calls = []
        server.redirect = False
        threading.Thread(target=server.serve_forever, args=(0.02,), daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.server = server
        self.endpoint = f"http://127.0.0.1:{server.server_port}/account-api/"
        self.token = "aiyc_sim_" + "A" * 43
        env = patch.dict(os.environ, AIYC_AGENT_KEY=self.token, no_proxy="127.0.0.1")
        env.start()
        self.addCleanup(env.stop)

    def invoke(self, *args, status=0):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            self.assertEqual(agent.main(["--endpoint", self.endpoint, *args]), status)
        self.assertNotIn(self.token, out.getvalue() + err.getvalue())
        return json.loads(err.getvalue() if status else out.getvalue())

    def test_standalone(self):
        with tempfile.TemporaryDirectory() as root:
            Path(root, "requirements.txt").write_text("peft\nprivate-data", encoding="utf8")
            response = self.invoke("recommend", "--project", root, "--budget", "4.09")
        self.assertEqual(self.server.calls[0], ("/account-api/recommend", None,
            dict(task="finetune", budget=409, vram=24, count=1)))
        self.assertRegex(response["requestId"], "^[0-9a-f]{32}$")
        args = ["deploy", "--node", "1", "--request-id", response["requestId"]]
        with self.assertRaises(SystemExit), redirect_stderr(io.StringIO()):
            self.invoke(*args)
        self.assertEqual(len(self.server.calls), 1)
        self.invoke(*args, "--confirm")
        self.assertEqual(self.server.calls[1][1], "Bearer " + self.token)
        self.assertTrue(self.server.calls[1][2]["confirm"])
        self.invoke("list")
        self.assertEqual(self.server.calls[2], ("/account-api/deployments", "Bearer " + self.token, {}))

    def test_invalid_inputs_do_not_connect(self):
        self.invoke("recommend", "--budget", "1.009", status=1)
        self.invoke("deploy", "--confirm", "--node", "0", "--request-id", "bad", status=1)
        self.endpoint = "https://zjyccloud.com.example.org/account-api/"
        self.invoke("list", status=1)
        self.assertFalse(self.server.calls)

    def test_no_redirect(self):
        self.server.redirect = True
        self.invoke("list", status=1)
        self.assertEqual(len(self.server.calls), 1)

    def test_package_entry(self):
        from click.testing import CliRunner
        from aiyc_cli.main import cli
        with patch.dict(os.environ, AIYC_ENDPOINT="", AIYC_TOKEN=""):
            result = CliRunner().invoke(cli, ["agent", "--endpoint", self.endpoint, "recommend", "--task", "image"])
        self.assertEqual(result.exit_code, 0, result.output)
        self.assertEqual(json.loads(result.output)["input"]["task"], "image")
