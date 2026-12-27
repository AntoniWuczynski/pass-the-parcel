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


# What a password is called in the languages that the page speaks.
CALLED = (
    "password|passwd|passcode|passphrase|passwort|kennwort|wachtwoord|passord|adgangskode|kodeord|lösenord|salasana|jelsz[óa]|"
    "mot de passe|contraseña|contrasenya|senha|palavra-passe|parolă|parola (?:mea|este)|hasł[aoe]|hesl[aoe]|парол[ьяюе]|şifre|κωδικό|"
    "kata sandi|mật khẩu|รหัสผ่าน|पासवर्ड|סיסמ[הא]|كلمة (?:المرور|السر)|パスワード|비밀번호|密[码碼]"
)
IS = r"\b(?:is|ist|lautet|es|és|est|é|è|este|jest|je|är|er|είναι|là|adalah|היא|هي)\b|は|[은는]|是|คือ"
# From the word to the place where the password should come. The colon of localhost:3000 is not meant.
UP_TO = rf"(?:{CALLED})(?:['\"”]?\s*[:=：]|[^\n]{{0,40}}?(?:{IS}|\bto\b|[:=：](?=\s)))"
# There is a digit in nearly every password and key, and in hardly any complaint about one. Without a limit, a page of key=key=key= takes minutes.
ODD = r"(?=[^\s()&]{0,80}\d)[^\s()&]"
MIXED = rf"(?=[^\s()&]{{0,80}}[^\W\d]){ODD}"
SECRETS = (
    r"-----BEGIN[\s\S]*?(?:-----END[^\n]*|\Z)",
    rf"(?i:{UP_TO}\W{{0,3}}(?:{ODD}{{4,}}|[^\W\d]{{1,12}}\s+{MIXED}{{4,}})[^\n]*)",
    rf"(?i:(?:{CALLED})\w{{0,3}}\s+(?:[–—-]\s+)?{MIXED}{{6,}})",
    rf"(?i:(?<![^\W_])(?:pwd|pw|pass)\s*(?:is\b|[:=])\s*{ODD}{{4,}})",
    r"(?i:\bpin(?:[ -](?:code|number|nummer))?\s*(?:is\b|[:=])?\s*\d{4,8}\b)",
    # Whatever is called a key and looks like one, and in capitals whatever it looks like.
    rf"(?i:(?:key|secret|token)['\"]?\s*[:=]\s*{MIXED}{{8,}})",
    r"(?:KEY|SECRET|TOKEN|PASS|PASSWORD|PWD)=[^\s()]{8,}",
    r"\b(?:(?:sk|pk|rk|pypi|glpat|xapp|xox[a-z]|GOCSPX)[-_]|(?:gh[oprsu]|github_pat|hf|npm|whsec|dop_v1)_|AKIA|ASIA|AIza|ya29\.|SG\.)(?=[-_A-Za-z]{0,80}\d)[-_A-Za-z0-9]{12,}(?:\.[-_A-Za-z0-9]+)*",
    r"\beyJ[-_A-Za-z0-9]{10,}(?:\.[-_A-Za-z0-9]+)+",
    r"\bBearer\s+\S{12,}",
    r"(?i:\b(?:bearer|basic)\s+(?=\S*\d)\S{12,})",
    # A name and a password in an address. What comes after the colon of localhost:3000/@you is neither.
    r"\w://[^\s/:@]*:(?!\d+/)[^\s@]{1,200}@",
    # What Apple calls an app-specific password.
    r"\b[a-z]{4}(?:-[a-z]{4}){3}\b",
)
# What it is, whether it is a secret, and what it looks like.
PRIVATE = (
    ("a password, key or token", True, "|".join(SECRETS)),
    ("a password", False, rf"(?i:(?:{CALLED})(?:[^\n]{{0,40}}?(?:{IS}|[:=：])\s*[^\n]+|[^\n]{{0,30}}?(?<!\S){ODD}{{4,}}))"),
    ("a card or account number", True, r"(?<![\d.])(?:\d[ -]?){13,19}\b|\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b"),
    ("an email address", False, r"[\w.+-]{1,64}@[\w-]+\.[\w.]{2,}"),
    ("a phone number", False, r"(?<![\d.-])(?!\d{4}-\d\d-\d\d\b)\+?\d[\d ()-]{8,}\d(?![\d-])"),
    ("a street address", False, r"\b\d{1,4}[a-z]? [A-Z]\w+ (?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Close|Way|Court)\b"),
)


def is_secret(said: str) -> bool:
    return re.search("|".join(SECRETS), said) is not None


def blacked_out(said: str) -> str:
    for _, _, pattern in PRIVATE:
        said = re.sub(pattern, "\u2588" * 5, said)
    return said
