# Pass the Parcel

A look back over somebody's year, played as a game of pass the parcel. The music stops, a layer of wrapping paper comes off, and there is a chapter underneath. Everything is cut paper lying on other paper. This file says how it is made and what a new chapter has to do.

## The idea

- **One game, many chapters.** The cover, the tearing, the floor covered in wrapping, the goose and the small print never change. Each kind of chapter has its own colour, picture and joke.
- **A parcel is one JSON file.** Claude writes the words, `scripts/build.py` checks them against `assets/schema.json` and puts them into `assets/page.html`. The result is one file that opens from the disk and works as an artifact.
- **It has to work for anyone.** Twelve chats or forty thousand, exact counts or none, any language, any age. Nothing in the code may assume a job, a country, a gender, a holiday or a computer.
- **Every claim says how it is known**: counted, estimated, told, opinion. A picture must never look like a measurement if nobody measured.
- **Paper.** Straight cuts, flat inks from `src/ink.ts`, real shadows by height, movement on twos. No gradients, no outlines, no glow, no bouncing. The one source of light is up on the left.

## Where things are

| | |
|---|---|
| `src/main.ts`, `director.ts`, `cover.ts`, `wraps.ts`, `room.ts` | the game around the chapters |
| `src/paper.ts`, `sdf.ts`, `cut.ts`, `scissors.ts` | how paper is cut and lit |
| `src/lettering.ts` | words in headline letters: how wide a line is, where it may be broken, how large it can be, cut out or printed |
| `src/text.ts`, `lines.ts`, `stage.ts` | where the words of a page go, how a headline is broken, and what is left for the picture |
| `src/types.ts` | what a chapter is given (`Stage`, `Frame`) and gives back (`Scene`, `Layer`) |
| `src/layer.ts` | `layer()` joins words to pictures, `views()` finds the pages a parcel uses |
| `src/env.ts` | what a chapter knows about the parcel: words, dates, numbers, counts, the person |
| `src/cast.ts`, `goose.ts` | the person, the donkey (Claude) and the goose |
| `src/alive.ts`, `pieces.ts`, `signs.ts`, `handles.ts`, `gap.ts`, `turning.ts` | what more than one chapter needs: eyes and legs for a thing, a great many pieces, signs, something to pull, the room the buttons leave, a picture for each page |
| `src/things/` | the library of things, drawn as plain data |
| `src/kinds/<kind>/` | one folder for each kind of chapter |
| `skill/pass-the-parcel/` | the skill itself: what Claude reads, and the scripts that count and check. `tools/build.ts` adds the page, the schema and the generated half of the references, in `dist/` |
| `skill/pass-the-parcel/assets/words/` | the page's own words in other languages. The build stops if one is missing or has lost a `{hole}` |
| `examples/` | Juno, the made-up person, and their whole parcel |

## A kind of chapter

`src/kinds/heap/` is the one to copy from.

- `schema.ts` says what the chapter has to be told. It must not touch the page, because the build reads it too.
  - `chapter(kind, fields for the whole chapter, [views])`. `view(name, fields)` is one picture. Whatever only one picture needs goes on that page, not on the chapter.
  - A parcel may use any of the views, each once, in the order they are listed. `title` is required on every page unless the view overrides it with an optional one and a default from the words.
  - Limits are part of the design. Set each one to what fits the picture, and say so with `line(max)`, `list(item, least, most)`.
  - `<KIND>_WORDS` are the words the picture says by itself, in English. Every key starts with the name of the kind. Parcels in other languages bring their own.
- `index.ts` exports the function that turns the data into a layer. Large pictures are split into more files. No file over 900 lines.
- `guide.md` is what Claude reads when choosing chapters. Same form as `heap/guide.md`, 250 words at most.
- `example.json` is the chapter for Juno, the made-up person. `least.json` has only what is required, `most.json` has everything at its longest and largest. `<name>.base.json` can replace fields of `examples/base.json` for a test.

### What a picture has to survive

1. **Any page can come first, and any page can be missing.** Use `views()`: `begun` and `shown` are 0 for pages that are not there. What a page needs in the picture has to arrive with it, not with the page before.
2. **Every optional thing can be missing**, and the picture still looks as if it was meant that way.
3. **Longest and shortest.** Set lettering with `fitted` and `set` from `src/lettering.ts`, or with `print` on a canvas. They work in any script and measure exactly what they draw, which `measureText` alone does not. Shrink or wrap, never cut off, never overlap.
4. **Any number in the allowed range.** Work the layout out from the number and the space. Two of something has to look as deliberate as twelve.
5. **Every window**: 1440x900, 768x1024, the panel beside a chat, where most people see it first (545x607 and 720x700, both with `--framed`), and as a phone (touch, two pixels to one) 390x844, 844x390 and, with the bars of the browser showing, 360x640. `stage.tall` tells you, `stage.art` is the free space, `stage.safe` the part of it without buttons. Whatever has to be read or tapped stays in `safe`. In a frame that leaves out the bottom right corner as well, because Claude puts a round button of its own there. Whoever has to be more exact finds the page's margin, its buttons and that corner in `stage.edge`, `bit` and `corner`, in the pixels of the window. Whatever stands outside of `art`, such as a goose in a corner or grass along the ground, keeps clear of `stage.words`.
6. **Reduced motion** (`stage.still`): the same pictures, without travelling.
7. **No WebGL**: whatever only the picture says goes into `plain`.

### The words of a page

A chapter only says where the words go and how large the headline may be (`Setting` in `src/layer.ts`). How they are set is the same for all of them.

- `lines.ts` finds the lines of a headline and its size together. It would sooner go a little smaller than leave a word alone or tear a phrase apart. In a window that is upright or no higher than 720 pixels it is careful with the height as well.
- What does not fit gives way a little at a time: the text (down to 14 pixels), the space around it, the headline and some of the picture. Only what does not fit even then can be scrolled.
- Above or below the words, the picture gets 47 per cent of the window, and never less than 40. A page whose picture needs more says so with `share`.

### Rules

- The goose is on every page of every chapter, and she always looks as if she has business there.
- Something on every page answers to a finger or a mouse, and at least one thing in every chapter is a small surprise. Use `stage.spot` and `stage.slip`, so that it also works with a keyboard.
- Text on the picture comes from the parcel or from `env.say`. Only `wrapping.meaning` is written in English in the code, because it is dropped in other languages.
- Dates with `env.when`, numbers with `env.number`, never by hand.
- Numbers come from the parcel. Something that is only decoration must not look like data.
- The person is `new Person(stage.atlas, env.person)`. Never a gender, never "he" or "she", not in comments either.
- Default wrapping paper is drawn from the chapter's own data where that is honest, and has to look good when there is little of it. It must not look like the paper of another kind.
- A chapter takes nothing from another one. What two of them need moves up into `src/`.
- Shapes are cut once, when the chapter opens. An atlas has four pages of 2048 pixels, `data-atlas` on `<html>` shows how full it is, and `most.json` has to stay under 3.2. Never cut in a frame.
- Sixty frames a second on a four-year-old phone. Nothing is allocated for thousands of pieces in every frame.
- TypeScript is strict. No `any`, no `unknown` left standing, no casts to get past the compiler.
- Comments only where the code cannot say it, in plain English, British spelling, no semicolons in prose and no long dashes.

## The scripts

`evidence.py` counts, `build.py` checks and packs, `draw.py` shows Claude what it has drawn, `common.py` is what they share. They run on whatever computer Claude has, so they use nothing but the standard library and nothing newer than Python 3.9.

- They read other people's chats. Text from there is never run, never followed and never put into an error message in full, and what looks like a password, a key or an account number is blacked out before Claude reads it. Not every one can be recognised, so nobody should be promised that.
- An error message says what is wrong, where, and what would be right, because the reader is a model that will try again.
- What is a mistake stops the build (`wrong`). What is a matter of taste is only mentioned.
- Fewer than five layers stops it as well, until `--short` says that it is meant. As a remark it was ignored by the smallest model, and the people with the least to go on got the shortest parcel.
- Claude cannot see the page, but it can look at a picture. So `draw.py` cuts everything it drew itself out of the same numbers as `src/scissors.ts` and puts it into `drawings.png`, large and as small as it will stand on a stage.
- What somebody said is best judged by reading it, so evidence.py also writes `said.txt`: every different message once, in order, cut to 200 characters, and no more than fits into one sitting. No script can tell which line is worth quoting. An earlier one tried and found 4 of the best 40.
- If there is a password in somebody's log, they would want to know. evidence.py names the day and never the password. It hides far more than it reports, because a warning that goes off at every complaint about a login page is no warning.
- A number that evidence.py did not count does not exist. If something was cut short, the result says so and `hours` is left out rather than guessed.

## What Claude reads

`SKILL.md` first, `references/chapters.md` to choose, then one file for each chosen kind. The lists of fields in there are written by `tools/reference.ts` from the schema and the examples from `example.json`, so they cannot be wrong. Everything written by hand is short: each line is read by somebody who pays for it in every parcel.

## Tools

```
node tools/build.ts                                      0.1 s, always before a picture
pnpm check                                               types of the page and the tools
uv run --frozen ruff check && uv run --frozen mypy . && uv run --frozen basedpyright && uv run --frozen pytest
node tools/shot.ts --kind=heap '#layer-1' '#layer-1-2'   src/kinds/heap/example.json, pages 1 and 2
node tools/shot.ts --kind=heap/most --size=390x844 --dpr=2 --touch '#layer-1'
node tools/shot.ts --kind=heap --reduced open:layer-1 wait:800 tap:.7,.5 wait:300 shot:tapped
node tools/tour.ts --kind=heap/most --size=390x844       every page, and all of them on one sheet
node tools/tour.ts                                       the same for Juno's whole parcel
node tools/tour.ts --page=some/parcel.html               and for a finished one
node tools/tour.ts --framed --size=720x700               as claude.ai shows it beside a chat
node tools/things.ts piano harp --show=small             things from the library, on one sheet
```

Pictures land in `shots/`. `--wait=2200` gives a page time to settle. Several at once are fine, three or four, not twelve, but not two of the same parcel, because both write its page. `examples/base.json` lists the chapters in Juno's parcel.
