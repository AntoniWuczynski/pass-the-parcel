from __future__ import annotations

import json
import re
from pathlib import Path
from typing import cast

import build
import pytest
from common import Json, Table


def pile(**more: Json) -> Table:
    return {"view": "pile", "title": "A heap", **more}


def parcel(*pages: Table, **more: Json) -> Table:
    return {"name": "Juno", "year": 2026, "layers": [{"kind": "heap", "groups": [{"name": "soup"}], "pages": list(pages or (pile(),))}], **more}


def heap(groups: list[str], only: str, **more: Json) -> Table:
    return parcel(layers=[{"kind": "heap", "groups": [{"name": name} for name in groups], "pages": [pile(only=[only])]}], **more)


class Desk:
    """Somebody who writes a parcel, builds it and reads what came out."""

    def __init__(self, folder: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> None:
        self.source: Path = folder / "parcel.json"
        self.monkeypatch: pytest.MonkeyPatch = monkeypatch
        self.capsys: pytest.CaptureFixture[str] = capsys

    def build(self, content: Table | str, *options: str, short: bool = True) -> tuple[int, str]:
        _ = self.source.write_text(content if isinstance(content, str) else json.dumps(content), encoding="utf-8")
        self.monkeypatch.setattr("sys.argv", ["build.py", str(self.source), *options, *(["--short"] if short else [])])
        code = build.main()
        return code, self.capsys.readouterr().out

    @property
    def page(self) -> str:
        return self.source.with_suffix(".html").read_text(encoding="utf-8")


@pytest.fixture
def desk(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> Desk:
    return Desk(tmp_path, monkeypatch, capsys)


def test_a_good_parcel_becomes_a_page(desk: Desk) -> None:
    code, said = desk.build(parcel())
    assert code == 0
    assert "1 layers, 1 pages. Nothing wrong with it." in said
    assert "<title>Juno’s 2026</title>" in desk.page
    assert '"title":"A heap"' in desk.page
    assert "<script>go()</script>" in desk.page


def test_a_short_parcel_has_to_be_meant(desk: Desk) -> None:
    code, said = desk.build(parcel(), short=False)
    assert code == 1
    assert "layers: only 1, so it is over very soon" in said
    assert desk.build(parcel())[0] == 0


def test_checking_writes_nothing(desk: Desk) -> None:
    code, _ = desk.build(parcel(), "--check")
    assert code == 0
    assert not desk.source.with_suffix(".html").exists()


def test_words_cannot_break_out_of_their_script(desk: Desk) -> None:
    nasty = "</script><b>\\1 \\g<0>"
    code, _ = desk.build(parcel(pile(title=nasty)))
    assert code == 0
    assert desk.page.count("</script>") == 2
    found = re.search(r'id="content">(.*?)</script>', desk.page)
    assert found
    assert cast("Json", json.loads(found[1])) == parcel(pile(title=nasty))


def test_the_title_is_the_parcels_own(desk: Desk) -> None:
    code, _ = desk.build(parcel(title="Inês & o ano", language="pt-PT", ui={"title": "?", "open": "Abrir", "heapKey": "Temas"}))
    assert code == 0
    assert "<title>Inês &amp; o ano</title>" in desk.page


def test_words_that_come_with_the_skill_fill_the_gaps(desk: Desk, assets: Path) -> None:
    (assets / "words").mkdir()
    _ = (assets / "words/pt.json").write_text(json.dumps({"title": "{name}, {year}", "open": "Abrir", "heapKey": "Temas", "notUsed": "Nada"}))
    _ = (assets / "words/pt-br.json").write_text(json.dumps({"open": "Abre"}))
    _, said = desk.build(parcel(language="pt-BR", ui={"heapKey": "Assuntos"}))
    assert "still in English" not in said
    assert '"ui":{"title":"{name}, {year}","open":"Abre","heapKey":"Assuntos"}' in desk.page
    assert "<title>Juno, 2026</title>" in desk.page


@pytest.mark.parametrize(
    ("language", "expected"),
    [("no", "Åpne"), ("nn-NO", "Åpne"), ("zh-CN", "打开"), ("zh-TW", "打開"), ("zh-Hant-TW", "打開"), ("zh-HK", "打開"), ("fo", None)],
)
def test_a_language_is_found_under_its_other_names(desk: Desk, assets: Path, language: str, expected: str | None) -> None:
    (assets / "words").mkdir()
    for code, word in (("nb", "Åpne"), ("zh", "打开"), ("zh-tw", "打開")):
        _ = (assets / f"words/{code}.json").write_text(json.dumps({"open": word}))
    _ = desk.build(parcel(language=language))
    assert (f'"open":"{expected}"' in desk.page) == (expected is not None)


@pytest.mark.parametrize(
    "content", [heap(["soup", "tea"], "tea"), heap(["tea"], "coal", counts={"topics": {"tea": [1], "coal": [2]}}), heap(["tea"], "tea", counts={"topics": {"coal": [2]}})]
)
def test_topics_are_the_counted_ones_or_else_the_groups(desk: Desk, content: Table) -> None:
    code, said = desk.build(content)
    assert code == 0, said


@pytest.mark.parametrize("more", [{"thing": "road"}, {"thing": "piano"}, {"thing": {"parts": []}}, {"torn": 3, "all": 3}, {"torn": 3}])
def test_a_page_takes_what_it_can_use(desk: Desk, more: Table) -> None:
    code, said = desk.build(parcel(pile(**more)))
    assert code == 0, said


def test_own_drawings_are_shown_and_the_library_is_not(desk: Desk) -> None:
    square: Table = {"parts": [{"d": "M-90 -30 V-180 H90 V-30 Z", "ink": "poppy"}]}
    _, said = desk.build(parcel(pile(thing="piano")))
    assert not desk.source.with_name("drawings.png").exists()
    _, said = desk.build(parcel(pile(thing=square)))
    assert "from left to right: layers[0].pages[0].thing" in said
    assert "layers[0].pages[0].thing: ends 30 above the ground" in said
    assert desk.source.with_name("drawings.png").read_bytes().startswith(b"\x89PNG")


def test_stars_are_for_the_page_and_not_for_its_name(desk: Desk) -> None:
    _, said = desk.build(parcel(title="Only a *heap*"))
    assert "Only a heap: 1 layers" in said
    assert "<title>Only a heap</title>" in desk.page


def test_counts_can_live_in_their_own_file(desk: Desk) -> None:
    _ = desk.source.with_name("counts.json").write_text(json.dumps({"topics": {"pianos": [1, 2]}}))
    code, _ = desk.build(parcel({"view": "columns", "title": "Sorted"}, counts="counts.json"))
    assert code == 0
    assert '"pianos":[1,2]' in desk.page


def test_counts_come_from_beside_the_parcel_and_from_nowhere_else(desk: Desk) -> None:
    _ = desk.source.parent.parent.joinpath("elsewhere.json").write_text(json.dumps({"topics": {"pianos": [1, 2]}}))
    code, said = desk.build(parcel(counts="../elsewhere.json"))
    assert code == 1
    assert "Cannot read that" in said


def test_topics_stay_out_of_a_page_that_does_not_show_them(desk: Desk) -> None:
    counts: Table = {"topics": {"a secret project": [1, 2]}}
    _ = desk.build(parcel(counts=counts))
    assert "a secret project" in desk.page
    code, _ = desk.build(parcel(layers=[{"kind": "zoo", "pages": [{"view": "gate", "title": "Closed"}]}], counts=counts))
    assert code == 0
    assert "a secret project" not in desk.page


@pytest.mark.parametrize(
    ("content", "expected"),
    [
        ("{", "is not JSON yet"),
        (parcel(pile(titel="x")), 'layers[0].pages[0]: "titel" does not belong here. Did you mean title?'),
        (parcel({"view": "pile"}), 'layers[0].pages[0]: "title" is missing'),
        (parcel(pile(title="")), "is empty"),
        (parcel(pile(title="x" * 23)), "is 23 characters long, 3 too many"),
        (parcel({"view": "pille", "title": "x"}), 'layers[0].pages[0].view: there is no "pille" here. Did you mean pile?'),
        (parcel({"view": "columns", "title": "x", "on": "3 March"}), "Dates look like 2026-03-31"),
        (parcel({"view": "columns", "title": "x"}), '"columns" draws "counts.topics", which this parcel does not have'),
        (parcel({"view": "columns", "title": "x"}, pile(), counts={"topics": {"a": [1]}}), "pages of this kind come in this order"),
        (parcel(pile(), pile()), "pages of this kind come in this order"),
        (parcel(year=1999), "year: 1999 is too small, the least is 2020"),
        (parcel(year="2026"), "year: has to be a whole number"),
        (parcel(layers=[]), "layers: has 0, and needs at least 1"),
        (parcel(layers=[{"kind": "haep", "pages": []}]), "Did you mean heap?"),
        (parcel(counts={"topics": {str(n): [1] for n in range(10)}}), "there are colours for 9"),
        (parcel(pile(source="password: Hunter2!!")), "a password, key or token"),
        (parcel(counts={"topics": {"pwd=Hunter2!!": [1]}}), "counts.topics: looks like it has a password, key or token in it"),
        (parcel(pile(thing="lof")), 'there is no "lof" here. Did you mean loaf?'),
        (parcel(pile(thing={"part": []})), '"parts" is missing'),
        (parcel(pile(torn=9, all=3)), '"torn" is 9 and "all" is 3, which cannot be'),
        (heap(["soup", "loaves"], "loafs"), 'layers[0].pages[0].only[0]: there is no topic "loafs" in this parcel. Did you mean loaves?'),
        (heap([], "soup"), 'layers[0]: needs "groups"'),
        (heap(["soup"], "soup", counts={"topics": {"tea": [1], "coal": [2]}}), "layers[0].groups[0].name: there is no topic"),
    ],
)
def test_mistakes_are_named_and_stop_the_build(desk: Desk, content: Table | str, expected: str) -> None:
    code, said = desk.build(content)
    assert code == 1
    assert expected in said
    assert not desk.source.with_suffix(".html").exists()


@pytest.mark.parametrize(
    ("content", "expected"),
    [
        (parcel(pile(source="write to juno@example.com")), "an email address"),
        (parcel(pile(source="my password is a mountain in Wales")), "looks like it has a password in it"),
        (parcel(pile(proof="counted")), 'says "counted" and has no "source"'),
        (parcel(pile(title="A year \u2014 a heap")), "has a long dash"),
        (parcel(pile(title="A vibrant heap")), "sounds like a machine wrote it"),
        (parcel(pile(source="It wasn’t just a heap, it was a way of life.")), "Say the second half"),
        (parcel(pile(title="What a year!")), "anybody's card"),
        (parcel(pile(source="Juno said so in this chat.")), 'Say "you"'),
        (parcel(language="pl"), "still in English (see assets/words.json): title, open, heapKey"),
    ],
)
def test_doubts_are_mentioned_and_do_not_stop_it(desk: Desk, content: Table, expected: str) -> None:
    code, said = desk.build(content)
    assert code == 0
    assert expected in said


@pytest.mark.parametrize(
    "said",
    [
        "It was only a heap.",
        "This is just the third loaf.",
        "Nine bricks, and it isn't even March",
        "He asked what a yearling eats",
        "The tape is still running",
        "A well-made plan - more or less",
        "You nested the boxes",
        "Something Junoesque in the hall",
    ],
)
def test_plain_sentences_pass(desk: Desk, said: str) -> None:
    layers: list[Json] = [{"kind": "heap", "groups": [{"name": "soup"}], "pages": [pile(source=said, proof="opinion")]} for _ in range(5)]
    _, heard = desk.build(parcel(layers=layers))
    assert "Worth another look" not in heard
