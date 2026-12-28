"""Upload one locally encrypted account archive to a private OSS bucket.

Uses the existing short-lived ECS role file. No listing, overwrite or deletion.
--verify-download requires GetObject in addition to PutObject.
"""
import argparse
import base64
from contextlib import closing
from datetime import datetime, timezone
import hashlib
import hmac
from http.client import HTTPSConnection, HTTPException
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

ARCHIVE = re.compile(r"zjyc-v1-[0-9]{8}T[0-9]{12}Z-([0-9a-f]{64})\.cms")
MAX_SIZE = 64 * 1024 * 1024
ALGORITHM = "OSS4-HMAC-SHA256"
PAYLOAD = "UNSIGNED-PAYLOAD"


def read_role(path):
    role = json.loads(path.read_bytes())
    expiry = datetime.strptime(role["Expiration"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    credentials = tuple(role[k] for k in ("AccessKeyId", "AccessKeySecret", "SecurityToken"))
    if (expiry - datetime.now(timezone.utc)).total_seconds() < 60 or not all(
            isinstance(v, str) and v and v.isascii() and not re.search(r"\s", v) for v in credentials):
        raise ValueError("Invalid or expired ECS role")
    return credentials


def signature(method, resource, region, headers, additional, secret):
    # OSS V4, no query string. Generated paths only contain URI-safe ASCII.
    stamp = headers["x-oss-date"]
    scope = (stamp[:8], region, "oss", "aliyun_v4_request")
    fields = "".join(f"{k}:{v}\n" for k, v in sorted(headers.items()))
    canonical = "\n".join((method, resource, "", fields, additional, PAYLOAD))
    to_sign = "\n".join((ALGORITHM, stamp, "/".join(scope), hashlib.sha256(canonical.encode()).hexdigest()))
    key = ("aliyun_v4" + secret).encode()
    for item in scope:
        key = hmac.digest(key, item.encode(), "sha256")
    return hmac.digest(key, to_sign.encode(), "sha256").hex()


def request(method, bucket, region, path, role_file, body=None, target=None):
    key, secret, token = read_role(role_file)
    host = f"{bucket}.oss-{region}.aliyuncs.com"
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    headers = {"host": host, "x-oss-date": stamp, "x-oss-content-sha256": PAYLOAD,
               "x-oss-security-token": token}
    if method == "PUT":
        md5 = hashlib.md5(body, usedforsecurity=False).digest()
        headers.update({"content-md5": base64.b64encode(md5).decode(),
                        "content-type": "application/octet-stream", "x-oss-forbid-overwrite": "true"})
    signed = signature(method, f"/{bucket}{path}", region, headers, "host", secret)
    headers["Authorization"] = (f"{ALGORITHM} Credential={key}/{stamp[:8]}/{region}/oss/aliyun_v4_request,"
                                f"AdditionalHeaders=host,Signature={signed}")
    with closing(HTTPSConnection(host, timeout=30)) as conn:
        conn.request(method, path, body=body, headers=headers)
        response = conn.getresponse()
        if response.status != 200:
            # Never log the response body, which can include signed headers.
            if method == "PUT" and response.status == 409:
                return False
            raise RuntimeError(f"OSS {method} HTTP {response.status}")
        if method == "GET":
            with target.open("xb") as output:
                while block := response.read(65536):
                    if output.tell() + len(block) > MAX_SIZE:
                        raise ValueError("Download size limit exceeded")
                    output.write(block)
    return True


def encrypted_archive(path):
    if path.is_symlink() or not path.is_file() or not 0 < path.stat().st_size <= MAX_SIZE:
        raise ValueError("Invalid archive path or size")
    body = path.read_bytes()
    if hashlib.sha256(body).hexdigest() != ARCHIVE.fullmatch(path.name)[1]:
        raise ValueError("Local archive checksum mismatch")
    # Accept the authEnvelopedData/AES-256-GCM profile emitted by backup_db.py.
    # Re-encoding also excludes trailing bytes after an otherwise valid CMS message.
    if (bytes.fromhex("060b2a864886f70d0109100117") not in body[:24]
            or bytes.fromhex("060960864801650304012e") not in body[:4096]):
        raise ValueError("Unexpected CMS profile")
    parsed = subprocess.run(["openssl", "cms", "-cmsout", "-inform", "DER", "-outform", "DER"],
                            input=body, capture_output=True, check=True, timeout=30)
    if parsed.stdout != body:
        raise ValueError("Non-canonical CMS archive")
    return body


def remember(path, marker):
    with tempfile.TemporaryDirectory(dir=path.parent) as scratch:
        tmp = Path(scratch) / "marker"
        with tmp.open("x", encoding="ascii") as stream:
            stream.write(marker)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(tmp, path)


def upload(bucket, region, directory, role_file, state=None, verify_download=False):
    if not (re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]", bucket)
            and re.fullmatch(r"cn-[a-z0-9-]{1,40}", region)):
        raise ValueError("Invalid OSS destination")
    if directory.is_symlink() or (os.name == "posix" and directory.stat().st_mode & 0o077):
        raise ValueError("Use a private backup directory")
    state = state or directory / ".oss-uploaded"
    path = max((p for p in directory.iterdir() if ARCHIVE.fullmatch(p.name)), default=None)
    if path is None:
        raise ValueError("No encrypted snapshot found")
    remote = "/account/" + path.name
    marker = f"{region}/{bucket}{remote}"
    sent = state.exists() and state.read_text("ascii") == marker
    if not sent:
        body = encrypted_archive(path)
        created = request("PUT", bucket, region, remote, role_file, body=body)
        if not created and not verify_download:
            raise RuntimeError("OSS object exists, verify by readback")
    if verify_download:
        with tempfile.TemporaryDirectory(dir=directory) as scratch:
            target = Path(scratch) / path.name
            request("GET", bucket, region, remote, role_file, target=target)
            encrypted_archive(target)
    if not sent:
        remember(state, marker)
    return "OSS_READBACK_OK" if verify_download else "OSS_ALREADY_SENT" if sent else "OSS_UPLOAD_OK"


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bucket", required=True)
    parser.add_argument("--region", default="cn-beijing")
    parser.add_argument("--directory", type=Path, default=Path("/var/backups/zjyc-account"))
    parser.add_argument("--role-file", type=Path, default=Path("/run/zjyc-sms/role.json"))
    parser.add_argument("--state", type=Path)
    parser.add_argument("--verify-download", action="store_true")
    try:
        print(upload(**vars(parser.parse_args())))
    except RuntimeError as error:
        raise SystemExit(str(error)) from None
    except (OSError, HTTPException, ValueError, TypeError, KeyError, subprocess.SubprocessError) as error:
        raise SystemExit("OSS archive check or transfer failed: " + type(error).__name__) from None
