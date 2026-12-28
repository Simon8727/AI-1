"""Aliyun SendSms, mainland numbers and a single approved ${code} template."""
from contextlib import closing
from datetime import datetime, timezone
from hashlib import sha256
import hmac
from http.client import HTTPSConnection, HTTPException
import json
import os
import re
import secrets
from pathlib import Path
import time
from urllib.parse import quote, urlencode


HOST = "dysmsapi.aliyuncs.com"
ALGORITHM = "ACS3-HMAC-SHA256"
EMPTY_HASH = sha256(b"").hexdigest()


def _settings():
    key, secret, sign, template = (os.getenv(key, "").strip() for key in (
        "SMS_ACCESS_KEY_ID", "SMS_ACCESS_KEY_SECRET", "SMS_SIGN_NAME", "SMS_TEMPLATE_CODE"))
    if os.getenv("SMS_ROLE_FILE"):
        try:
            data = json.loads(Path(os.environ["SMS_ROLE_FILE"]).read_bytes())
            expires = datetime.strptime(data["Expiration"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
            values = [data[k] for k in ("AccessKeyId", "AccessKeySecret", "SecurityToken")]
            if expires.timestamp() > time.time() + 60 and all(isinstance(v, str) and v and v.isascii()
                                                               and not re.search(r"\s", v) for v in values):
                return (*values, sign, template)
        except (OSError, KeyError, ValueError, TypeError):
            pass
        return "", "", "", sign, template
    return key, secret, "", sign, template


def ready():
    return _configured(_settings())


def _configured(settings):
    key, secret, _, sign, template = settings
    return bool(key and secret and sign and re.fullmatch(r"SMS_[0-9]+", template))


def _headers(query, key, secret, token=""):
    # ACS3 signs the exact encoded query, canonical headers and body hash.
    headers = {
        "host": HOST,
        "x-acs-action": "SendSms",
        "x-acs-content-sha256": EMPTY_HASH,
        "x-acs-date": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "x-acs-signature-nonce": secrets.token_hex(16),
        "x-acs-version": "2017-05-25",
    }
    if token:
        headers["x-acs-security-token"] = token
    names = ";".join(sorted(headers))
    fields = "".join(f"{k}:{v}\n" for k, v in sorted(headers.items()))
    canonical = "\n".join(("POST", "/", query, fields, names, EMPTY_HASH))
    message = ALGORITHM + "\n" + sha256(canonical.encode()).hexdigest()
    signature = hmac.new(secret.encode(), message.encode(), sha256).hexdigest()
    headers["Authorization"] = (
        f"{ALGORITHM} Credential={key},SignedHeaders={names},Signature={signature}")
    return headers


def send(phone, code):
    settings = _settings()
    if not _configured(settings):
        raise RuntimeError("短信服务未配置")
    if not (isinstance(phone, str) and re.fullmatch(r"1[3-9][0-9]{9}", phone)
            and isinstance(code, str) and re.fullmatch(r"[0-9]{6}", code)):
        raise ValueError("短信参数错误")
    allow = os.getenv("SMS_TEST_PHONE_SHA256")
    if allow and not hmac.compare_digest(sha256(phone.encode()).hexdigest(), allow):
        raise RuntimeError("短信登录正在验证")
    key, secret, token, sign, template = settings
    query = urlencode(sorted({
        "PhoneNumbers": phone,
        "SignName": sign,
        "TemplateCode": template,
        "TemplateParam": json.dumps({"code": code}, separators=(",", ":")),
    }.items()), quote_via=quote)
    # Never follow redirects or retry an ambiguous (possibly billed) request.
    try:
        # The loopback relay passes TLS through. SNI and hostname validation stay on HOST.
        port = 18443 if os.getenv("SMS_LOOPBACK_PROXY") == "1" else 443
        with closing(HTTPSConnection(HOST, port=port, timeout=5)) as conn:
            conn.request("POST", "/?" + query, headers=_headers(query, key, secret, token))
            response = conn.getresponse()
            if response.status == 200:
                result = json.loads(response.read(16384))
                if isinstance(result, dict) and result.get("Code") == "OK":
                    return
    except (OSError, HTTPException, ValueError, RecursionError):
        pass
    raise RuntimeError("短信发送失败")
