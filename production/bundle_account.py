"""Build a self-contained account service for the restricted single-file SSH publisher."""
from pathlib import Path
import sys


def build():
    root = Path(__file__).resolve().parent
    source = (root / "account.py").read_bytes()
    for module in ("sms_provider", "login_alerts"):
        code = (root / (module + ".py")).read_bytes()
        compile(code, module + ".py", "exec")
        marker = ("import " + module).encode()
        if source.count(marker) != 1:
            raise ValueError("Missing import " + module)
        source = source.replace(marker, (
            f"import types\n{module} = types.ModuleType('{module}')\n"
            f"exec({code!r}, {module}.__dict__)").encode())
    admin = (root / "admin_backend.py").read_bytes()
    marker = b"from admin_backend import admin_request"
    if source.count(marker) != 1:
        raise ValueError("Missing admin import")
    source = source.replace(marker, admin)
    compile(source, "account.py", "exec")
    return source


if __name__ == "__main__":
    sys.stdout.buffer.write(build())
