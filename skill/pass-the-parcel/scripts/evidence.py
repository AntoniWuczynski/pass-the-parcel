#!/usr/bin/env python3
"""Reads a year of talking to Claude, counts it, and puts it into a shape that can be read in one go.

    python3 evidence.py code                         what was typed into Claude Code on this machine
    python3 evidence.py chats list.txt               a list of chats, one to a line: 03-14 21:05 | title | topic
    python3 evidence.py export ~/Downloads/data      an unpacked export from claude.ai
    python3 evidence.py find "make it shorter"       how often something was said, and when

The first three write counts.json, which goes into the parcel as it is, and said.jsonl, which `find` reads.
From messages they also write said.txt, all of them on a few pages, for Claude to read.
This script sends nothing anywhere. Claude reads what it prints, and said.txt, like anything else in the conversation.
What looks like a password is blacked out first, but not every one can be recognised.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import unicodedata
from collections import Counter
from collections.abc import Iterable, Iterator, Sequence
from datetime import date, datetime, timedelta, timezone, tzinfo
from pathlib import Path
from typing import NamedTuple, cast
from zoneinfo import ZoneInfo

# Whoever starts this with `python3 -I`, because it was sent to them, starts it without this folder.
sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import Json, blacked_out, is_secret, items, load, number, speak, table, text

MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
WEEK = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
# As many topics as there are colours, the rest included.
TOPICS = 9
# What can be read in one sitting. In bytes, because that is close to what a letter costs in any script.
SITTING = 120_000
LONGEST_NAME = 28
STAMP = re.compile(r"(?:(\d{4})-)?(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::\d\d)?(?:\.\d+)?)?\s*(Z|[+-]\d\d:?\d\d)?")
# What Claude Code puts where something was pasted.
PASTED = re.compile(r"\[(?:Pasted text|Image|\.\.\.Truncated text)[^\]]*\]")
ADDRESS = re.compile(r"[A-Za-z+.-]{1,20}://\S+|(?<!\S)['\"(]?(?:~|\.{1,2}|[A-Za-z]:)?[\\/][^\s\\/]+[\\/]\S*")
# Thai, Lao, Burmese, Khmer, Japanese and Chinese put no spaces between words, so there every letter counts as one.
UNSPACED = "\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff"


class Said(NamedTuple):
    at: datetime
    text: str
    chat: str
    topic: str
    # Whether the hour is known, or only the day.
    timed: bool = True


def zone_of(name: str) -> tzinfo:
    fixed = re.fullmatch(r"([+-])(\d\d):?(\d\d)", name)
    if fixed:
        offset = timedelta(hours=int(fixed[2]), minutes=int(fixed[3]))
        return timezone(-offset if fixed[1] == "-" else offset)
    try:
        return ZoneInfo(name)
    except (KeyError, ValueError, OSError):
        raise SystemExit(f'This machine does not know the time zone "{name}". Give the difference to UTC instead, like --tz +02:00') from None


def moment(stamp: str, zone: tzinfo | None, this_year: int = 0) -> datetime | None:
    """The time on the wall where the person was. A time without an offset counts as UTC when a zone was asked for, and as local otherwise."""
    found = STAMP.match(stamp.strip())
    if not found:
        return None
    year, month, day, hour, minute, offset = found.groups()
    try:
        at = datetime(int(year or this_year), int(month), int(day), int(hour or 12), int(minute or 0))
    except ValueError:
        return None
    if not hour or (not offset and not zone):
        return at
    return at.replace(tzinfo=zone_of("+00:00" if offset in (None, "Z") else offset)).astimezone(zone).replace(tzinfo=None)


def folder(path: str) -> str:
    """What to call a project. A worktree belongs to its repository, and a home folder is no project."""
    path = re.split(r"[\\/](?:\.claude[\\/])?\.?worktrees[\\/]", path)[0].rstrip("\\/")
    if not path or re.fullmatch(r"(?:[A-Za-z]:)?[\\/](?:(?:Users|home)[\\/][^\\/]+|root)?", path):
        return "no project"
    return re.split(r"[\\/]", path)[-1]


def from_code(zone: tzinfo | None) -> Iterator[Said]:
    log = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude") / "history.jsonl"
    with log.open(encoding="utf-8", errors="replace") as lines:
        for line in lines:
            try:
                row = table(cast("Json", json.loads(line)))
            except ValueError:
                continue
            said, when = text(row.get("display")).strip(), number(row.get("timestamp"))
            # Commands are typed at the program, not at Claude.
            if said and when and not re.match(r"/[\w:-]+(?:\s|$)", said):
                yield Said(
                    datetime.fromtimestamp(when / 1000, zone).replace(tzinfo=None), PASTED.sub("", said).strip(), text(row.get("sessionId")), folder(text(row.get("project")))
                )


def from_chats(path: Path, zone: tzinfo | None, year: int) -> Iterator[Said]:
    # The same page of the list may have been copied out twice.
    for line in dict.fromkeys(path.read_text(encoding="utf-8").splitlines()):
        first, *rest = (part.strip() for part in line.split("|"))
        at = moment(first, zone, year)
        if at and rest:
            title = " | ".join(rest[:-1] or rest)
            yield Said(at, title, f"{first} {title}", rest[-1] if len(rest) > 1 else "", ":" in first)


def from_export(path: Path, zone: tzinfo | None) -> Iterator[Said]:
    files = [path] if path.is_file() else sorted(path.rglob("conversations*.json"))
    if not files:
        raise SystemExit(f"There is no conversations.json anywhere in {path}. Is it unpacked?")
    seen: set[str] = set()
    for file in files:
        for chat in map(table, items(load(file))):
            for message in map(table, items(chat.get("chat_messages"))):
                name, at = text(message.get("uuid")), moment(text(message.get("created_at")), zone or datetime.now().astimezone().tzinfo)
                blocks = [text(b.get("text")) for b in map(table, items(message.get("content"))) if b.get("type") == "text"]
                said = "\n".join(blocks).strip() or text(message.get("text")).strip()
                if message.get("sender") == "human" and at and said and name not in seen:
                    seen.add(name or f"{at}{said}")
                    yield Said(at, said, text(chat.get("name")) or "without a title", "")


def unfinished(path: Path) -> list[str]:
    """Months that somebody marked as cut short: `03 | more`."""
    return [MONTHS[int(m) - 1] for m in cast("list[str]", re.findall(r"(?m)^(?:\d{4}-)?(0[1-9]|1[0-2])\s*\|\s*more\s*$", path.read_text(encoding="utf-8")))]


def sort_by(path: Path, all_said: Sequence[Said], rest: str) -> list[Said]:
    """Gives every chat the first topic that has a word in it. One topic to a line: `sourdough: bread, starter, loaf`."""
    topics: list[tuple[str, list[str]]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        name, _, words = line.partition(":")
        if words.strip():
            topics.append((name.strip(), [w.strip().casefold() for w in words.split(",") if w.strip()]))
    about: dict[str, str] = {}
    for one in all_said:
        _ = about.setdefault(one.chat, f"{one.chat} {one.topic} {one.text}".casefold())
    chosen = {chat: next((name for name, words in topics if any(w in what for w in words)), rest) for chat, what in about.items()}
    return [one._replace(topic=chosen[one.chat]) for one in all_said]


def few(all_said: Sequence[Said], rest: str) -> list[Said]:
    """Joins the smallest topics up, until there is a colour for each."""
    sizes = Counter(one.topic for one in all_said)
    if len(sizes) > TOPICS:
        kept = [name for name, _ in sizes.most_common() if name != rest][: TOPICS - 1]
        all_said = [one if one.topic in kept else one._replace(topic=rest) for one in all_said]
    return [one if len(one.topic) <= LONGEST_NAME else one._replace(topic=one.topic[: LONGEST_NAME - 1] + "\u2026") for one in all_said]


def spans(on: Sequence[bool]) -> Iterator[tuple[bool, int, int]]:
    """Runs of the same thing: which, where from, how long."""
    start = 0
    for i in range(1, len(on) + 1):
        if i == len(on) or on[i] != on[start]:
            yield on[start], start, i - start
            start = i


def table_of(names: Iterable[str], numbers: Iterable[int]) -> str:
    return "   ".join(f"{name} {n}" for name, n in zip(names, numbers))


def told(day: date) -> str:
    return f"{day.day} {day:%B}"


def short(said: str, most: int = 150) -> str:
    said = " ".join(said.split())
    return said if len(said) <= most else said[: most - 1] + "\u2026"


class Letters(dict[int, str]):
    """Keeps letters with whatever belongs to them, and turns everything else into a space."""

    def __missing__(self, code: int) -> str:
        letter = chr(code)
        kind = unicodedata.category(letter)[0]
        alone = " " if kind == "L" and re.match(f"[{UNSPACED}]", letter) else ""
        self[code] = kept = alone + letter if kind in "LM" or letter in "'\u2019" else " "
        return kept


LETTERS = Letters()


def bare(said: str) -> str:
    """Only the words, one space between them."""
    words = (word.strip("'\u2019") for word in ADDRESS.sub(" ", said).casefold().translate(LETTERS).split())
    return " ".join(word for word in words if word)


def written(words: str) -> str:
    """The same the way it is written, without spaces where there are none."""
    return re.sub(f"(?<=[{UNSPACED}]) (?=[{UNSPACED}])", "", words)


def phrases(all_said: Sequence[Said]) -> list[tuple[int, str]]:
    """Strings of words that keep turning up in different messages, the telling ones first."""
    # What is much longer than this was pasted, not said.
    said = [words for _, words in sorted({(one.chat, bare(one.text)) for one in all_said}) if words.count(" ") < 80]
    often: Counter[str] = Counter()
    where: dict[str, set[int]] = {}
    for i, words_said in enumerate(said):
        words = words_said.split()
        often.update(set(words))
        # Two letters are a word in Japanese and not yet a phrase.
        for n in range(4, 13) if re.search(f"[{UNSPACED}]", words_said) else range(2, 8):
            for k in range(len(words) - n + 1):
                where.setdefault(" ".join(words[k : k + n]), set()).add(i)

    def drawn_together(phrase: str) -> float:
        """How much more often these words meet than they would by chance, for each time they join. Near 0 for "in the", in any language."""
        words = phrase.split()
        return (math.log(len(where[phrase]) / len(said)) + sum(math.log(len(said) / often[w]) for w in words)) / (len(words) - 1)

    least = max(4, len(said) // 300)
    common = [(phrase, at) for phrase, at in where.items() if len(at) >= least and drawn_together(phrase) > 1.5]
    kept: list[tuple[str, set[int]]] = []
    # Parts of a longer phrase say nothing by themselves.
    for phrase, at in sorted(common, key=lambda c: -len(c[0])):
        if all(len(at & other) < 0.7 * len(at) for _, other in kept):
            kept.append((phrase, at))
    best = sorted(kept, key=lambda c: -len(c[1]) * drawn_together(c[0]) * len(c[0].split()))[:18]
    return [(len(at), written(phrase)) for phrase, at in best]


def reading_copy(all_said: Sequence[Said]) -> Iterator[str]:
    """Everything that was said, once and cut short, a day at a time. If it is too much, the brief messages, because that is where people sound like themselves."""
    times = Counter(bare(one.text) for one in all_said)
    first = {bare(one.text): one for one in reversed(all_said)}
    kept: list[Said] = []
    room = SITTING
    for words, one in sorted(first.items(), key=lambda f: len(f[1].text)):
        again = f"  ({times[words]} times)" if times[words] > 1 else ""
        line = short(one.text, 200) + again
        room -= len(line.encode()) + len("00:00 \n")
        if room < 0:
            break
        if words:
            kept.append(one._replace(text=line))
    yield f"The {len(kept):,} shortest of {len(first):,} different messages" if room < 0 else f"All {len(kept):,} different messages"
    header = ""
    for one in sorted(kept):
        now = f"{one.at:%a} {told(one.at.date())}, {one.topic or one.chat}"
        if now != header:
            yield f"\n{now}"
        header = now
        yield f"{one.at:%H:%M} {one.text}"


def report(all_said: Sequence[Said], unit: str, days: Sequence[int], hours: Sequence[int], missing: Sequence[str]) -> None:
    first = all_said[0].at.date()

    def day(i: int) -> date:
        return first + timedelta(days=i)

    def stretch(on: bool) -> str:
        length, start = max(((n, -i) for was, i, n in spans([d > 0 for d in days]) if was is on), default=(0, 0))
        return f"{length} days, {told(day(-start))} to {told(day(-start + length - 1))}" if length > 1 else "none worth mentioning"

    busiest = max(range(len(days)), key=lambda i: days[i])
    late = sum(hours[22:]) + sum(hours[:4])
    print(f"{len(all_said):,} {unit} on {sum(1 for d in days if d)} days, {told(first)} to {told(day(len(days) - 1))} {first.year}\n")
    print("Month    ", table_of(MONTHS, (sum(1 for o in all_said if o.at.month == m) for m in range(1, 13))))
    print("Weekday  ", table_of(WEEK, (sum(1 for o in all_said if o.at.weekday() == d) for d in range(7))))
    print("Hour     ", table_of((f"{h:02}h" for h in range(24)), hours) or "unknown")
    print(f"\nMost in one day   {days[busiest]} on {day(busiest):%A} {told(day(busiest))}" if days[busiest] > 1 else "\nMost in one day   never more than one")
    print(f"Longest run       {stretch(True)}")
    print(f"Longest silence   {stretch(False)}")
    if hours:
        print(f"22:00 to 04:00    {late}, which is {late / sum(hours):.0%}")
    if missing:
        print(f'\nCut short in {", ".join(missing)}, so say "at least", and stamp it "estimated".')

    topics = Counter(o.topic for o in all_said)
    if len(topics) > 1:
        print("\nBy topic")
        for name, n in topics.most_common():
            on = sorted({o.at.date() for o in all_said if o.topic == name})
            gap, back = max(((b - a).days, b) for a, b in zip(on, on[1:] or on))
            pause = f", nothing for {gap} days, then again on {told(back)}" if gap > 45 else ""
            print(f"  {n:5}  {name}: {told(on[0])} to {told(on[-1])}{pause}")


def digest(all_said: Sequence[Said]) -> None:
    """What only whole messages can tell, and not titles."""
    print("\nWord for word, again and again")
    print("  " + ", ".join(f'"{short(written(said), 60)}" {n}' for said, n in Counter(bare(o.text) for o in all_said).most_common(24) if n > 2 and said))
    print("\nPhrases that keep turning up, a message that was repeated counts once in each conversation")
    print("  " + ", ".join(f'"{phrase}" {n}' for n, phrase in phrases(all_said)))
    print("\nThe longest conversations")
    begun: dict[str, Said] = {}
    for one in all_said:
        _ = begun.setdefault(one.chat, one)
    for chat, n in Counter(o.chat for o in all_said).most_common(5):
        print(f"  {n:4} messages from {begun[chat].at:%Y-%m-%d %H:%M}: {short(begun[chat].text, 100)}")
    print("\nThe first and the last")
    for one in (all_said[0], all_said[-1]):
        print(f"  {one.at:%Y-%m-%d %H:%M}  {short(one.text)}")


def find(phrase: str, out: Path) -> int:
    rows = [table(cast("Json", json.loads(line))) for line in (out / "said.jsonl").read_text(encoding="utf-8").splitlines()]
    hits = [(text(r.get("at")), text(r.get("text"))) for r in rows if phrase.casefold() in text(r.get("text")).casefold()]
    times = sum(said.casefold().count(phrase.casefold()) for _, said in hits)
    print(f'"{phrase}": {times} times in {len(hits)} of {len(rows)} messages')
    if hits:
        print(table_of(MONTHS, (sum(1 for at, _ in hits if int(at[5:7]) == m) for m in range(1, 13))))
        step = max(1, len(hits) // 12)
        for at, said in hits[::step][:14]:
            i = max(0, said.casefold().find(phrase.casefold()) - 60)
            print(f"  {at}  {short(said[i:], 170)}")
    return 0 if hits else 1


def main() -> int:
    speak()
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    _ = parser.add_argument("what", choices=["code", "chats", "export", "find"])
    _ = parser.add_argument("where", nargs="?", default="")
    _ = parser.add_argument("--out", type=Path, default=Path(), help="folder for counts.json and said.jsonl")
    _ = parser.add_argument("--year", type=int, default=(date.today() - timedelta(days=60)).year)
    _ = parser.add_argument("--tz", default="", help="where the person lives, like Europe/Lisbon or +01:00")
    _ = parser.add_argument("--topics", type=Path, help="a file with one topic to a line, like `sourdough: bread, starter, loaf`")
    _ = parser.add_argument("--rest", default="everything else", help="what to call whatever fits no topic")
    _ = parser.add_argument("--unit", default="", help="what was counted, in the parcel's language, like chats or messages")
    args = parser.parse_args()
    what, where, out, year = cast("str", args.what), cast("str", args.where), cast("Path", args.out), cast("int", args.year)
    tz, topics, rest = cast("str", args.tz), cast("Path | None", args.topics), cast("str", args.rest)
    if what == "find":
        return find(where, out)
    if what == "code":
        # Claude Code lets nobody else on this machine read its log, so nobody else reads the copy.
        _ = os.umask(0o077)

    zone = zone_of(tz) if tz else None
    path = Path(where).expanduser()
    try:
        found = {"code": lambda: from_code(zone), "chats": lambda: from_chats(path, zone, year), "export": lambda: from_export(path, zone)}[what]()
        as_typed = sorted(one for one in found if one.at.year == year)
        all_said = [one._replace(text=blacked_out(one.text), chat=blacked_out(one.chat), topic=blacked_out(one.topic)) for one in as_typed]
        missing = unfinished(path) if what == "chats" else []
        if topics:
            all_said = sort_by(topics, all_said, rest)
    except (OSError, ValueError) as e:
        print(f"Cannot read that: {e}")
        return 1
    if not all_said:
        print(f"Nothing from {year}. Another year can be asked for with --year.")
        return 1

    unit = cast("str", args.unit) or ("chats" if what == "chats" else "messages")
    everything, all_said = all_said, few(all_said, rest)
    first, last = all_said[0].at.date(), all_said[-1].at.date()
    by_day = Counter(o.at.date() for o in all_said)
    days = [by_day[first + timedelta(days=i)] for i in range((last - first).days + 1)]
    names = [name for name, _ in Counter(o.topic for o in all_said).most_common()]
    by_hour = Counter(o.at.hour for o in all_said if o.timed)
    hours = [by_hour[h] for h in range(24)] if sum(by_hour.values()) > len(all_said) / 2 else []
    counts: dict[str, Json] = {"unit": unit, "from": first.isoformat(), "days": list(days)}
    if hours:
        counts["hours"] = list(hours)
    if len(names) > 1:
        names.sort(key=lambda name: name == rest)
        counts["topics"] = {name: [sum(1 for o in all_said if o.topic == name and o.at.month == m) for m in range(1, 13)] for name in names}
    out.mkdir(parents=True, exist_ok=True)
    _ = (out / "counts.json").write_text(json.dumps(counts, ensure_ascii=False), encoding="utf-8")
    with (out / "said.jsonl").open("w", encoding="utf-8") as file:
        for one in all_said:
            _ = file.write(json.dumps({"at": f"{one.at:%Y-%m-%d %H:%M}", "topic": one.topic, "text": one.text}, ensure_ascii=False) + "\n")

    report(all_said, unit, days, hours, missing)
    if what == "chats":
        print("\nEach chat counts once, when somebody last wrote in it. One that went on for weeks can hide in what looks like a silence.\n")
    else:
        digest(all_said)
        given_away = [told(day) for day in sorted({one.at.date() for one, shown in zip(as_typed, everything) if shown.text != one.text and is_secret(one.text)})]
        if given_away:
            print(f"\nSomething that looks like a password or a key was typed in on {', '.join(given_away)}. It is blacked out here, but not where it came from.")
            print("When you hand over the parcel, tell them the days, so that they can change it.")
        _ = (out / "said.txt").write_text("\n".join(reading_copy(everything)) + "\n", encoding="utf-8")
        print(f"\nWrote {(out / 'said.txt').resolve()}. Read it from the first line to the last. What is worth quoting, no script can tell.")
    print(f"Wrote {(out / 'counts.json').resolve()}")
    if len(names) < 2:
        print("There are no topics yet. Write up to eight into a file, one to a line, like `sourdough: bread, starter, loaf`, and run this again with --topics.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
