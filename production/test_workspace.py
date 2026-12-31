import unittest

import account
import test_account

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


    def test_retired_routes(self):
        cookie = self.register()
        for route in ("agent.md", "aiyc.py", "mcp", "workspace", "dashboard", "keys", "billing", "messages", "deployments", "badge"):
            self.request(route, cookie=cookie, status=404)
        for route in ("create", "release", "power", "save-image", "recharge", "deploy", "recommend", "issue-key", "mcp"):
            self.request(route, {}, cookie, 404)
