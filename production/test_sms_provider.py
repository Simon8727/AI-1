import hashlib
import hmac
import os
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs

import sms_provider as sms


CONFIG = dict(SMS_ACCESS_KEY_ID="test-id", SMS_ACCESS_KEY_SECRET="test-secret",
              SMS_SIGN_NAME="短信 测试", SMS_TEMPLATE_CODE="SMS_123")


@patch.dict(os.environ, CONFIG, clear=True)
@patch.object(sms, "HTTPSConnection")
class SmsProviderTests(unittest.TestCase):
    def test_unavailable(self, connect):
        self.assertTrue(sms.ready())
        for name in CONFIG:
            with patch.dict(os.environ, {name: ""}):
                self.assertFalse(sms.ready())
                with self.assertRaises(RuntimeError):
                    sms.send("13000000000", "012345")
        connect.assert_not_called()

    def test_public_login_with_distinct_numbers(self, connect):
        conn = connect.return_value
        conn.getresponse.return_value.status = 200
        conn.getresponse.return_value.read.return_value = b'{"Code":"OK"}'
        for phone in ("13000000000", "18900000001"):
            sms.send(phone, "123456")
            self.assertEqual(parse_qs(conn.request.call_args.args[1][2:])["PhoneNumbers"], [phone])
        self.assertEqual(conn.request.call_count, 2)

    def test_role_rotation(self, connect):
        import tempfile
        import json
        from pathlib import Path
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "sms.json"
            with patch.dict(os.environ, SMS_ROLE_FILE=str(path)):
                self.assertFalse(sms.ready())
                data = dict(Expiration="2020-01-01T00:00:00Z", AccessKeyId="example",
                            AccessKeySecret="fake", SecurityToken="mock-token")
                path.write_text(json.dumps(data))
                self.assertFalse(sms.ready())
                data["Expiration"] = "2099-01-01T00:00:00Z"
                path.write_text(json.dumps(data))
                reply = connect.return_value.getresponse.return_value
                reply.status = 200
                reply.read.return_value = b'{"Code":"OK"}'
                sms.send("13000000000", "123456")
                headers = connect.return_value.request.call_args.kwargs["headers"]
                self.assertIn("x-acs-security-token", headers["Authorization"])
                self.assertEqual(headers["x-acs-security-token"], "mock-token")
                self.assertNotIn("mock-token", connect.return_value.request.call_args.args[1])

    def test_invalid_input(self, connect):
        for phone, code in [("13000000000,13100000000", "123456"), ("13000000000", "12345")]:
            with self.assertRaises(ValueError):
                sms.send(phone, code)
        connect.assert_not_called()

    def test_relay_preserves_tls_hostname(self, connect):
        reply = connect.return_value.getresponse.return_value
        reply.status = 200
        reply.read.return_value = b'{"Code":"OK"}'
        with patch.dict(os.environ, SMS_LOOPBACK_PROXY="1"):
            sms.send("13000000000", "012345")
        connect.assert_called_once_with(sms.HOST, port=18443, timeout=5)

    def test_send(self, connect):
        conn = connect.return_value
        reply = conn.getresponse.return_value
        reply.status = 200
        reply.read.return_value = b'{"Code":"OK"}'
        self.assertIsNone(sms.send("13000000000", "012345"))
        connect.assert_called_once_with("dysmsapi.aliyuncs.com", port=443, timeout=5)
        conn.close.assert_called_once()
        args, kwargs = conn.request.call_args
        self.assertEqual(args[0], "POST")
        self.assertTrue(args[1].startswith("/?PhoneNumbers="))
        query = args[1][2:]
        self.assertIn("%20", query)
        self.assertEqual(parse_qs(query), {
            "PhoneNumbers": ["13000000000"], "SignName": ["短信 测试"],
            "TemplateCode": ["SMS_123"], "TemplateParam": ['{"code":"012345"}']})
        h = kwargs["headers"]
        names = "host;x-acs-action;x-acs-content-sha256;x-acs-date;x-acs-signature-nonce;x-acs-version"
        empty = hashlib.sha256(b"").hexdigest()
        canonical = (f"POST\n/\n{query}\nhost:dysmsapi.aliyuncs.com\nx-acs-action:SendSms\n"
                     f"x-acs-content-sha256:{empty}\nx-acs-date:{h['x-acs-date']}\n"
                     f"x-acs-signature-nonce:{h['x-acs-signature-nonce']}\n"
                     f"x-acs-version:2017-05-25\n\n{names}\n{empty}")
        message = "ACS3-HMAC-SHA256\n" + hashlib.sha256(canonical.encode()).hexdigest()
        signature = hmac.digest(b"test-secret", message.encode(), "sha256").hex()
        self.assertEqual(h["Authorization"],
                         f"ACS3-HMAC-SHA256 Credential=test-id,SignedHeaders={names},Signature={signature}")

    def test_fail_closed(self, connect):
        conn = connect.return_value
        reply = conn.getresponse.return_value
        for status, body in [(302, b'{"Code":"OK"}'), (200, b'{"Code":"Denied"}'),
                             (200, b"invalid"), (200, b"null"), (503, b"")]:
            reply.status = status
            reply.read.return_value = body
            with self.assertRaisesRegex(RuntimeError, "^短信发送失败$"):
                sms.send("13000000000", "012345")
        conn.request.side_effect = TimeoutError("test-secret")
        with self.assertRaisesRegex(RuntimeError, "^短信发送失败$") as caught:
            sms.send("13000000000", "012345")
        self.assertIsNone(caught.exception.__context__)
        self.assertEqual(conn.request.call_count, 6)
