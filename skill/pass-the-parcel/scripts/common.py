"""What the scripts here share: reading JSON without guessing, and knowing a secret when they see one."""

from __future__ import annotations

import io
import json
import re
import sys
from pathlib import Path
from typing import Union, cast

Json = Union[None, bool, int, float, str, list["Json"], dict[str, "Json"]]
Table = dict[str, "Json"]


def load(path: Path) -> Json:
    return cast("Json", json.loads(path.read_text(encoding="utf-8")))


def table(value: Json) -> Table:
    return value if isinstance(value, dict) else {}


def items(value: Json) -> list[Json]:
    return value if isinstance(value, list) else []


def text(value: Json) -> str:
    return value if isinstance(value, str) else ""


def number(value: Json) -> float | None:
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def speak() -> None:
    """Prints any language on any machine."""
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")


PASSWORD = "|".join(("password", "passcode", "passwort", "wachtwoord", "contraseña", "senha", "mot de passe", "hasło", "пароль", "パスワード", "密码", "密碼"))
SECRETS = (
    r"-----BEGIN",
    # Keys have a digit in them somewhere, and --dangerously-skip-permissions has none.
    r"\b(?:(?:sk|pk|pypi|glpat|xox[abp])[-_]|(?:gh[opsu]|github_pat|hf|npm)_|AKIA|AIza)(?=[-_A-Za-z]*\d)[-_A-Za-z0-9]{12,}",
    r"\beyJ[-_A-Za-z0-9]{10,}\.[-_A-Za-z0-9]{10,}",
    r"\bBearer\s+\S{12,}",
    r"\w://[^\s/:@]+:[^\s/@]+@",
    # What Apple calls an app-specific password.
    r"\b[a-z]{4}(?:-[a-z]{4}){3}\b",
    rf"(?i:(?:{PASSWORD})[^\n]{{0,40}}?(?:\b(?:is|ist|es|est|é)\b|[:=：])\s*\S{{4,}})",
)
# What it is, whether it is a secret, and what it looks like.
PRIVATE = (
    ("a password, key or token", True, "|".join(SECRETS)),
    ("a card or account number", True, r"(?<![\d.])(?:\d[ -]?){13,19}\b|\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}\b"),
    ("an email address", False, r"[\w.+-]+@[\w-]+\.[\w.]{2,}"),
    ("a phone number", False, r"(?<![\d.-])(?!\d{4}-\d\d-\d\d\b)\+?\d[\d ()-]{8,}\d(?![\d-])"),
    ("a street address", False, r"\b\d{1,4}[a-z]? [A-Z]\w+ (?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Close|Way|Court)\b"),
)


def is_secret(said: str) -> bool:
    return re.search("|".join(SECRETS), said) is not None


def blacked_out(said: str) -> str:
    for _, _, pattern in PRIVATE:
        said = re.sub(pattern, "\u2588" * 5, said)
    return said
