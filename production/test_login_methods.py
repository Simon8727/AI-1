from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
import os
import account
import test_account


class LoginMethods(test_account.Accounts):
    def setUp(self):
        super().setUp()
        self.enterContext(patch.dict(os.environ, WECHAT_APP_ID="wx_demo", WECHAT_APP_SECRET="demo"))
        self.enterContext(patch.object(account.sms_provider, "ready", return_value=True))
        self.sms = self.enterContext(patch.object(account.sms_provider, "send"))
        self.wx = self.enterContext(patch.object(account, "wechat_subject", return_value="wx:demo"))
        self.phone = {"phone": "13800000001"}

    def test_sms(self):
        self.request("sms-code", {"phone":"invalid"}, status=400)
        self.request("sms-code", self.phone, origin="https://other.example", status=403)
        signup = dict(self.phone, purpose="register")
        self.request("sms-code", signup)
        self.request("sms-code", signup, status=429)
        payload = dict(self.phone, code=self.sms.call_args.args[1], password="sample-test-1")
        a, cookie = self.request("register", payload)
        self.assertEqual(a["user"]["loginMethod"], "sms")
        self.assertNotIn(self.phone["phone"], str(a))
        self.assertEqual(self.request("me", cookie=cookie)[0], a)
        self.request("sms-login", payload, status=400)
        account.codes.clear()
        self.request("sms-code", self.phone)
        b, _ = self.request("sms-login", dict(self.phone, code=self.sms.call_args.args[1]))
        self.assertEqual(a, b)

    def test_sms_delivery_failure(self):
        self.sms.side_effect = RuntimeError("provider private detail")
        signup = dict(self.phone, purpose="register")
        result, _ = self.request("sms-code", signup, status=503)
        self.assertNotIn("private detail", str(result))
        self.assertNotIn((self.phone["phone"], "sms-register"), account.codes)
        self.sms.side_effect = None
        self.request("sms-code", signup)
        code = self.sms.call_args.args[1]
        wrong = "000001" if code == "000000" else "000000"
        for _ in range(5):
            self.request("register", dict(self.phone, code=wrong, password="sample-test-1"), status=400)
        self.request("register", dict(self.phone, code=code, password="sample-test-1"), status=400)

    def test_sms_bind(self):
        email = "test@example.com"
        original, cookie = self.request("register", dict(email=email,password="sample-test-1",code=self.issue(email)))
        bind = dict(self.phone, bind=True)
        self.request("sms-code", bind, status=401)
        self.request("sms-code", bind, cookie)
        payload = dict(self.phone, code=self.sms.call_args.args[1])
        self.request("sms-login", payload, status=400)
        body, cookie = self.request("sms-bind", payload, cookie)
        self.assertEqual(original, body)
        self.assertTrue(self.request("providers", cookie=cookie)[0]["bound"]["sms"])
        account.codes.clear()
        self.request("sms-code", self.phone)
        self.assertEqual(self.request("sms-login", dict(self.phone, code=self.sms.call_args.args[1]))[0], original)

    def test_wechat(self):
        start, cookie = self.request("wechat-start", {})
        url = urlsplit(start["url"])
        self.assertEqual(url.hostname, "open.weixin.qq.com")
        payload = dict(code="fake", state=parse_qs(url.query)["state"][0])
        self.request("wechat-login", payload, status=400)
        self.wx.assert_not_called()
        body, session = self.request("wechat-login", payload, cookie)
        self.assertEqual(body["user"]["loginMethod"], "wechat")
        self.assertEqual(self.request("me", cookie=session)[0], body)
        self.request("wechat-login", payload, cookie, status=400)

    def test_disabled(self):
        with patch.object(account.sms_provider, "ready", return_value=False), patch.dict(os.environ, WECHAT_APP_ID=""):
            self.request("sms-code", self.phone, status=503)
            self.request("wechat-start", {}, status=503)
            self.sms.assert_not_called()
