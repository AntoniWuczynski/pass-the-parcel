import re
import subprocess
import sys
from pathlib import Path
from time import perf_counter
from typing import cast

import common
import pytest
from common import PRIVATE, blacked_out, is_secret

HIDDEN = "█████"
MADE_UP = "a1b2" * 8

# ‹› mark what nobody may see.
SECRETS = [
    "my password is ‹Hunter2!!›",
    "my password is still ‹Hunter2!!›",
    "the password is now ‹Hunter2!!› and it works",
    "my password:\n‹Hunter2!!›",
    "password ‹Hunter2!!› does not work",
    "change the password to ‹Hunter2!!›",
    "the wifi password for the shop is: ‹kettle-lamp-99›",
    'he said "password: ‹abcd1234›" out loud',
    '{"user": "anna", "password": "‹abcd1234›"}',
    "pwd=‹Hunter2!!›",
    "anna, pass: ‹Hunter2!!›",
    "SMTP_PASS=‹kettle99›",
    "PIN: ‹4821›",
    "my pin is ‹4821›",
    "mein Passwort ist ‹Sommer22›",
    "mot de passe : ‹Coquelicot7›",
    "a minha senha é ‹girassol22›",
    "la mia password è ‹Girasole22›",
    "mitt lösenord är ‹Sommar22!›",
    "min adgangskode er ‹Sommer22›",
    "moje heslo je ‹Kocicka22›",
    "mój hasło = ‹kotek123›",
    "пароль — ‹sakura2026›",
    "şifrem ‹sakura2026›",
    "mật khẩu là ‹sakura2026›",
    "รหัสผ่านคือ ‹sakura2026›",
    "הסיסמה היא ‹sakura2026›",
    "كلمة المرور هي ‹sakura2026›",
    "パスワード：‹sakura2026›",
    "비밀번호는 ‹sakura2026›",
    "密码是‹sakura2026›",
    f"my key: ‹sk-{MADE_UP}›",
    "export GH=‹ghp_abcdefghijklmnopqrstuvwxyz012345›",
    f"stripe ‹rk_live_{MADE_UP}› and google ‹ya29.{MADE_UP}›",
    f"AWS_SECRET_ACCESS_KEY=‹{MADE_UP}/x+y›",
    f'client_secret: "‹{MADE_UP}›"',
    "JWT_SECRET=‹swordfishswordfish›",
    f"https://example.com/reset?token=‹{MADE_UP}›",
    "Authorization: Bearer ‹abcdefghijklmnop›",
    f"authorization: basic ‹{MADE_UP}›",
    "use ‹eyJhbGciOiJub25lIn0.eyJuYW1lIjoiSnVubyJ9.xyz› for now",
    "postgres://anna:‹swordfish›@db.example.com/app",
    "postgres://anna:‹sword/fish›@db.example.com/app",
    "‹abcd-efgh-ijkl-mnop›",
    "‹4111 1111 1111 1111›",
    "‹GB82 WEST 1234 5698 7654 32›",
    "here:\n-----BEGIN " + "OPENSSH PRIVATE KEY-----\n‹bm90aGluZw\nbm90aGluZw›\n-----END OPENSSH PRIVATE KEY-----\nwhat now",
    "-----BEGIN " + "RSA PRIVATE KEY-----\n‹cut short before the end›",
]
# Hidden to be safe, but too vague to tell anybody that they gave a password away.
MAYBE = ["my password is ‹correct horse battery staple›", "the password anna gave me, ‹kettle77›, is no good", "the password ‹48213› again"]
PERSONAL = ["write to ‹juno@example.com› please", "長い文章のあとに" * 20 + "‹juno@example.com›", "call me on ‹+44 7700 900123›", "we live at ‹12 Harbour Road› now"]
COMPLAINTS = [
    "the password field is not aligned",
    "password reset for localhost:3000 is broken",
    "the password is wrong again, that makes 14 times",
    "password: z.string().min(8)",
    "password must be 12 characters",
]
HARMLESS = [
    "I forgot my password again",
    "how do I pass the word on",
    "make sure all tests pass on python3.12",
    "pin the version to 24",
    "is it normal for a starter to smell of nail varnish",
    "on 2026-03-14 at 21:05 I gave up",
    "31 kg of flour, 26 loaves, 9 bricks",
    "well-made four-leaf slow-cook",
    "she's on the 14th floor, 3 March 2026",
    "the skeleton key of sk8 parks",
    "turkey: 2026-12-25, donkey: whenever it likes",
    "MAX_TOKENS=32000",
    "claude --dangerously-skip-permissions",
    "sk-learn-contrib-something and the pypi-publish-action",
    "we have 61 guests and 1,204,331 napkins",
    "https://example.com/a/b?c=1",
    "http://localhost:5173/@vite/client",
    "http://localhost:5173/?key=home&tab=2",
    "Room 12 at Harbour House",
    "0.1 + 0.2 = 0.30000000000000004",
]


def unmarked(said: str) -> str:
    return re.sub("[‹›]", "", said)


@pytest.mark.parametrize("marked", [*SECRETS, *MAYBE, *PERSONAL])
def test_private_things_are_blacked_out(marked: str) -> None:
    after = blacked_out(unmarked(marked))
    assert HIDDEN in after
    for secret in cast("list[str]", re.findall("‹([^›]+)›", marked)):
        assert not any(word in after for word in re.split(r"[\s/]+", secret))


@pytest.mark.parametrize("said", HARMLESS)
def test_everything_else_is_left_alone(said: str) -> None:
    assert blacked_out(said) == said


def test_only_the_secret_goes() -> None:
    assert blacked_out("ring +44 7700 900123 about the piano") == f"ring {HIDDEN} about the piano"


@pytest.mark.parametrize("marked", SECRETS)
def test_secrets_stop_a_parcel(marked: str) -> None:
    assert any(worst and re.search(pattern, unmarked(marked)) for _, worst, pattern in PRIVATE)


@pytest.mark.parametrize("marked", [*MAYBE, *PERSONAL, *COMPLAINTS, *HARMLESS])
def test_nothing_else_does(marked: str) -> None:
    assert not any(worst and re.search(pattern, unmarked(marked)) for _, worst, pattern in PRIVATE)


def test_a_pasted_secret_is_noticed() -> None:
    assert is_secret("postgres://anna:swordfish@db.example.com/app")
    assert not is_secret("write to juno@example.com please")


@pytest.mark.parametrize("run", ["a", "1", "a1", "a-", "a.", "1-", "://a:", "key=", "pass:", "sk-"])
def test_a_long_run_without_a_break_does_not_hold_everything_up(run: str) -> None:
    start = perf_counter()
    _ = blacked_out(run * (60_000 // len(run)))
    assert perf_counter() - start < 2


@pytest.mark.parametrize("script", ["build.py", "evidence.py"])
def test_starts_in_isolated_mode(script: str) -> None:
    started = subprocess.run([sys.executable, "-I", Path(common.__file__).with_name(script), "--help"], capture_output=True, text=True, check=False)
    assert started.returncode == 0, started.stderr
