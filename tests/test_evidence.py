import json
import os
from datetime import datetime
from pathlib import Path
from time import perf_counter
from typing import cast

import evidence
import pytest
from common import Json, Table, items, load, number, table, text


class Shelf:
    """A folder to read from and what the script says about it."""

    def __init__(self, folder: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> None:
        self.folder: Path = folder
        self.monkeypatch: pytest.MonkeyPatch = monkeypatch
        self.capsys: pytest.CaptureFixture[str] = capsys
        monkeypatch.setenv("CLAUDE_CONFIG_DIR", str(folder))

    def put(self, name: str, content: str) -> str:
        path = self.folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        _ = path.write_text(content, encoding="utf-8")
        return str(path)

    def read(self, *arguments: str) -> tuple[int, str]:
        self.monkeypatch.setattr("sys.argv", ["evidence.py", *arguments, "--out", str(self.folder / "out"), "--year", "2026"])
        rights = os.umask(0o022)
        code = evidence.main()
        _ = os.umask(rights)
        return code, self.capsys.readouterr().out

    @property
    def counts(self) -> Table:
        return table(load(self.folder / "out/counts.json"))

    @property
    def said(self) -> list[str]:
        lines = (self.folder / "out/said.jsonl").read_text(encoding="utf-8").splitlines()
        return [text(table(cast("Json", json.loads(line))).get("text")) for line in lines]


@pytest.fixture
def shelf(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> Shelf:
    return Shelf(tmp_path, monkeypatch, capsys)


CHATS = """2026-01-04T21:12:00Z | My landlord and the piano
2026-07-02 23:30 | Seating | a plan with a bar in it

rubbish
2026-13-40 | a day that does not exist
2026-08-01T06:14:00Z | Harp at the wedding
2026-08-01T06:14:00Z | Harp at the wedding
2025-12-31 12:00 | last year
"""


def test_a_list_of_chats(shelf: Shelf) -> None:
    code, said = shelf.read("chats", shelf.put("list.txt", CHATS), "--tz", "Europe/London")
    assert code == 0
    assert "3 chats on 3 days, 4 January to 1 August 2026" in said
    assert "never more than one" in said
    assert "Each chat counts once" in said
    assert shelf.counts["from"] == "2026-01-04"
    assert shelf.counts["unit"] == "chats"
    hours = items(shelf.counts["hours"])
    # Half past eleven at night in July is half past midnight for somebody in London.
    assert (hours[21], hours[0], hours[7]) == (1, 1, 1)
    assert len(items(shelf.counts["days"])) == 210


def test_topics_are_sorted_by_words_and_the_rest_comes_last(shelf: Shelf) -> None:
    listed = shelf.put("list.txt", CHATS + "2026-09-09 | what is a yurt\n2026-09-10 | yurt again\n2026-09-11 | third yurt\n")
    code, said = shelf.read("chats", listed, "--topics", shelf.put("topics.txt", "the wedding: HARP, seating\npianos: piano\nnobody: ,\n"), "--rest", "o resto")
    assert code == 0
    assert "the wedding: 2 July to 1 August" in said
    names = table(shelf.counts["topics"])
    assert list(names) == ["the wedding", "pianos", "o resto"]
    assert sum(number(n) or 0 for n in items(names["o resto"])) == 3


def test_there_are_never_more_topics_than_colours(shelf: Shelf) -> None:
    listed = "".join(f"2026-02-{d:02} | chat {n} | topic number {n} with quite a long name\n" for n in range(1, 13) for d in range(1, n + 1))
    code, _ = shelf.read("chats", shelf.put("list.txt", listed))
    names = list(table(shelf.counts["topics"]))
    assert code == 0
    assert len(names) == 9
    assert names[-1] == "everything else"
    assert max(map(len, names)) <= 28


def test_months_that_were_cut_short_are_admitted(shelf: Shelf) -> None:
    _, said = shelf.read("chats", shelf.put("list.txt", CHATS + "2026-03 | more\n11|more\n04 | more or less a rota\n"))
    assert 'Cut short in Mar, Nov, so say "at least"' in said.replace("Mar, Apr, Nov", "wrong")


def test_the_year_may_be_left_out(shelf: Shelf) -> None:
    code, _ = shelf.read("chats", shelf.put("list.txt", "03-14 21:05 | Seating\n03-14T23:59:00Z | Bread\n"), "--tz", "+01:00")
    assert code == 0
    assert shelf.counts["from"] == "2026-03-14"
    assert shelf.counts["days"] == [1, 1]


def test_days_without_hours_do_not_pretend_to_be_noon(shelf: Shelf) -> None:
    code, said = shelf.read("chats", shelf.put("list.txt", "03-14 | Seating\n03-15 | Bread\n03-16 09:00 | Rice\n"))
    assert code == 0
    assert "hours" not in shelf.counts
    assert "22:00" not in said


def message(name: str, who: str, at: str, said: str, *, blocks: bool = True) -> Table:
    content: list[Json] = [{"type": "text", "text": said}] if blocks else []
    return {"uuid": name, "sender": who, "created_at": at, "text": "" if blocks else said, "content": content}


def test_an_export_in_several_parts(shelf: Shelf) -> None:
    starter = message("m1", "human", "2026-01-09T20:00:00.123456Z", "is it normal for a starter to smell of nail varnish")
    answer = message("m2", "assistant", "2026-01-09T20:00:10Z", "Yes.")
    shorter = message("m3", "human", "2026-01-09T20:03:00+00:00", "make it shorter", blocks=False)
    secret = message("m4", "human", "2026-07-01T23:30:00Z", "my password is Hunter2!!")
    first: Json = [{"uuid": "c1", "name": "Starter", "chat_messages": [starter, answer, shorter]}]
    second: Json = [{"uuid": "c1", "name": "Starter", "chat_messages": [starter]}, {"uuid": "c2", "chat_messages": [secret, {"sender": "human"}, None]}, "junk"]
    _ = shelf.put("data/one/conversations.json", json.dumps(first))
    _ = shelf.put("data/two/conversations.json", json.dumps(second))
    code, said = shelf.read("export", str(shelf.folder / "data"), "--tz", "Europe/London")
    assert code == 0
    assert "3 messages on 2 days" in said
    assert "Hunter2" not in said + "".join(shelf.said)
    assert shelf.said[:2] == ["is it normal for a starter to smell of nail varnish", "make it shorter"]
    copy = (shelf.folder / "out/said.txt").read_text(encoding="utf-8")
    assert "Fri 9 January, Starter\n20:00 is it normal" in copy
    assert "Hunter2" not in copy
    assert "typed in on 2 July. It is blacked out here" in said


def test_a_secret_is_blacked_out_wherever_it_stands(shelf: Shelf) -> None:
    key = "-----BEGIN " + "PRIVATE KEY-----\nbm90aGluZw\n-----END PRIVATE KEY-----"
    chat: Json = {"uuid": "c1", "name": "My password is Hunter2!! again", "chat_messages": [message("m1", "human", "2026-03-01T20:00:00Z", f"is this right\n{key}")]}
    _ = shelf.put("data/conversations.json", json.dumps([chat]))
    _, said = shelf.read("export", str(shelf.folder / "data"))
    everything = said + "".join(path.read_text(encoding="utf-8") for path in (shelf.folder / "out").iterdir())
    assert "is this right" in everything
    assert "Hunter2" not in everything
    assert "bm90" not in everything


def typed(said: str, at: int, project: str) -> str:
    return json.dumps({"display": said, "timestamp": at, "project": project, "sessionId": "s"})


def test_what_was_typed_into_claude_code(shelf: Shelf) -> None:
    march = 1773500000000
    lines = [
        typed("fix the tests", march, "/Users/you/work/harbour"),
        typed("[Pasted text #1 +20 lines] what does this mean", march + 1000, "/Users/you/work/harbour/.claude/worktrees/x"),
        typed("/clear", march + 2000, "/Users/you/work/harbour"),
        typed("/Users/you/a.txt is broken", march + 3000, "/Users/you"),
        "{ broken",
        typed("", march, "/Users/you"),
        "null",
    ]
    _ = shelf.put("history.jsonl", "\n".join(lines))
    code, _ = shelf.read("code")
    assert code == 0
    assert shelf.said == ["fix the tests", "what does this mean", "/Users/you/a.txt is broken"]
    # Claude Code keeps its own log for nobody else on the same computer either.
    assert {path.stat().st_mode & 0o077 for path in (shelf.folder / "out").iterdir()} == {0}
    assert {name: sum(number(n) or 0 for n in items(months)) for name, months in table(shelf.counts["topics"]).items()} == {"harbour": 2, "no project": 1}


@pytest.mark.parametrize(
    ("said", "words"),
    [
        ("Don't PANIC, it's 'fine' (42)", "don't panic it's fine"),
        ("हिन्दी में लिखो", "हिन्दी में लिखो"),
        ("もっと短く！", "も っ と 短 く"),
        ("กินข้าว", "กิ น ข้ า ว"),
        ("look at /Users/you/a b.txt and https://x.org/y or C:\\temp\\z, and/or this", "look at b txt and or and or this"),
        ("run /clear", "run clear"),
        ("見てhttps://x.org/y と", "見 て と"),
    ],
)
def test_words_in_any_script(said: str, words: str) -> None:
    assert evidence.bare(said) == words


def test_a_pasted_wall_of_letters_takes_no_time() -> None:
    start = perf_counter()
    _ = evidence.bare("a1" * 50_000)
    assert perf_counter() - start < 2


def many(*texts: str) -> list[evidence.Said]:
    return [evidence.Said(datetime(2026, 1 + i % 12, 1 + i % 28, 12, i % 60), said, str(i), "") for i, said in enumerate(texts)]


def test_phrases_are_habits_and_not_grammar() -> None:
    others = [f"the {a} in the {b}" for a in ("lamp", "boat", "soup", "fox") for b in ("shed", "sea", "attic", "pan", "box")]
    said = many(*(f"make it shorter, the {a} one" for a in ("first", "second", "last", "blue", "loud")), *others, "make it shorter " + "blah " * 90)
    assert evidence.phrases(said) == [(5, "make it shorter")]


def test_phrases_without_spaces() -> None:
    said = many(*(f"{a}をもっと短くして" for a in "春夏秋冬海山"), *(chr(0x4E00 + i) * 4 for i in range(40)))
    assert evidence.phrases(said)[0] == (6, "をもっと短くして")


def test_the_reading_copy_has_everything_once() -> None:
    said = many("ok", "the cat has been\ninside the piano", "OK!", "?!", "a" * 300, "もっと短く")
    assert list(evidence.reading_copy(said)) == [
        "All 4 different messages",
        "\nThu 1 January, 0",
        "12:00 ok  (2 times)",
        "\nMon 2 February, 1",
        "12:01 the cat has been inside the piano",
        "\nTue 5 May, 4",
        "12:04 " + "a" * 199 + "\u2026",
        "\nSat 6 June, 5",
        "12:05 もっと短く",
    ]


def test_the_reading_copy_fits_into_one_sitting(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(evidence, "SITTING", 60)
    lines = list(evidence.reading_copy(many("a very long story about a harp and a landlord", "the kettle is singing", "sent", "is it dry")))
    assert lines[0] == "The 3 shortest of 4 different messages"
    assert not any("landlord" in line for line in lines)


def test_finding_a_phrase(shelf: Shelf) -> None:
    listed = "".join(f"2026-0{m}-01 10:00 | please MAKE IT SHORTER, make it shorter ({m})\n" for m in range(1, 5))
    _ = shelf.read("chats", shelf.put("list.txt", listed + "2026-05-01 | no\n"))
    code, said = shelf.read("find", "make it shorter")
    assert code == 0
    assert '"make it shorter": 8 times in 4 of 5 messages' in said
    assert shelf.read("find", "campervan")[0] == 1


@pytest.mark.parametrize(
    ("what", "where", "expected"),
    [
        ("chats", "nowhere.txt", "Cannot read that"),
        ("chats", "empty.txt", "Nothing from 2026"),
        ("export", "empty.txt", "Cannot read that"),
    ],
)
def test_what_goes_wrong_is_said(shelf: Shelf, what: str, where: str, expected: str) -> None:
    _ = shelf.put("empty.txt", "")
    code, said = shelf.read(what, str(shelf.folder / where))
    assert code == 1
    assert expected in said


def test_an_unknown_time_zone(shelf: Shelf) -> None:
    with pytest.raises(SystemExit, match="Narnia"):
        _ = shelf.read("chats", shelf.put("list.txt", CHATS), "--tz", "Narnia/Lamp")
