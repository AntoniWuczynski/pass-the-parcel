import re
import subprocess
import sys
from pathlib import Path

import common
import pytest
from common import PRIVATE, blacked_out, is_secret

HIDDEN = "█████"

SECRETS = [
    "my password is Hunter2!!",
    "the wifi password for the shop is: kettle-lamp-99",
    'he said "password: abcd1234" out loud',
    "mot de passe : Coquelicot7",
    "a minha senha é girassol22",
    "パスワード：sakura2026",
    "mój hasło = kotek123",
    "my key: sk-" + "a1b2" * 8,
    "export GH=ghp_abcdefghijklmnopqrstuvwxyz012345",
    "Authorization: Bearer abcdefghijklmnop",
    "use eyJhbGciOiJub25lIn0.eyJuYW1lIjoiSnVubyJ9.x for now",
    "postgres://anna:swordfish@db.example.com/app",
    "abcd-efgh-ijkl-mnop",
    "4111 1111 1111 1111",
    "GB82 WEST 1234 5698 7654 32",
]
PERSONAL = ["write to juno@example.com please", "call me on +44 7700 900123", "we live at 12 Harbour Road now"]
HARMLESS = [
    "I forgot my password again",
    "how do I pass the word on",
    "is it normal for a starter to smell of nail varnish",
    "on 2026-03-14 at 21:05 I gave up",
    "31 kg of flour, 26 loaves, 9 bricks",
    "well-made four-leaf slow-cook",
    "she's on the 14th floor, 3 March 2026",
    "the skeleton key of sk8 parks",
    "claude --dangerously-skip-permissions",
    "sk-learn-contrib-something and the pypi-publish-action",
    "we have 61 guests and 1,204,331 napkins",
    "https://example.com/a/b?c=1",
    "Room 12 at Harbour House",
    "0.1 + 0.2 = 0.30000000000000004",
]


@pytest.mark.parametrize("said", [*SECRETS, *PERSONAL])
def test_private_things_are_blacked_out(said: str) -> None:
    assert HIDDEN in blacked_out(said)


@pytest.mark.parametrize("said", HARMLESS)
def test_everything_else_is_left_alone(said: str) -> None:
    assert blacked_out(said) == said


def test_only_the_secret_goes() -> None:
    assert blacked_out("ring +44 7700 900123 about the piano") == f"ring {HIDDEN} about the piano"


@pytest.mark.parametrize("said", SECRETS)
def test_secrets_stop_a_parcel(said: str) -> None:
    assert any(worst and re.search(pattern, said) for _, worst, pattern in PRIVATE)


@pytest.mark.parametrize("said", PERSONAL)
def test_addresses_only_ask(said: str) -> None:
    assert not any(worst and re.search(pattern, said) for _, worst, pattern in PRIVATE)


def test_a_pasted_secret_is_noticed() -> None:
    assert is_secret("postgres://anna:swordfish@db.example.com/app")
    assert not is_secret("write to juno@example.com please")


@pytest.mark.parametrize("script", ["build.py", "evidence.py"])
def test_starts_in_isolated_mode(script: str) -> None:
    started = subprocess.run([sys.executable, "-I", Path(common.__file__).with_name(script), "--help"], capture_output=True, text=True, check=False)
    assert started.returncode == 0, started.stderr
