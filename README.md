# Pass the Parcel

A skill for Claude that turns a year of talking to it into a game of pass the parcel. The music stops, a layer of wrapping paper comes off, and underneath is a chapter about you, cut out of paper: what you asked, what you gave up, the letter you waited 169 days for. There is a goose.

It is for anybody. In the Claude app you need no code, no paid plan and no preparation, and you get a private page with its own link. In Claude Code you get a file that opens in your browser.

![Twelve pages out of the parcel for Juno, who is made up](examples/juno.jpg)

## Use it

1. Download [pass-the-parcel.skill](https://github.com/AntoniWuczynski/pass-the-parcel/releases/latest/download/pass-the-parcel.skill).
2. In the Claude app, start a new chat and put the file in it, like any other attachment. In Claude Code, run `unzip -o ~/Downloads/pass-the-parcel.skill -d ~/.claude/skills`.
3. Say **"make me my year"**, in any language.

That is all. In the app the file works for that one chat. To have it at hand next December, open [your skills](https://claude.ai/customize/skills/yours), press Add, choose Upload skill, or Upload plugin if that is what the menu offers, and pick the file. If you cannot find that page, look for Plugins or Customize in the sidebar. If Claude says that it cannot run code, turn on code execution in the settings, under Capabilities. The switch may also be called Create and edit files.

What it is made from depends on what Claude can see:

| Where | What it reads |
|---|---|
| Claude Code | what you typed this year, on this computer. Counted by a script |
| Claude app, paid plans | your past chats, month by month. Counted by a script |
| Claude app, free plan | what Claude remembers about you, or your answers to a few quick questions |
| Any of them | an export of your data, if you have one. Nobody will ask you for it first |

Every number says how it is known: counted, estimated, told by you, or an opinion.

## Where your words go

- Claude reads your chats, or what you typed, like anything else you send it. In Claude Code that covers every project on this computer.
- There, and in an export, a script blacks out what looks like a password, a key or an account number before Claude reads it. It cannot recognise every one.
- In Claude Code a copy of what you typed stays in the folder `parcel` in your home folder until you delete it.
- The page in the Claude app is private until you share it. From Claude Code nothing is published unless you say yes.
- Whoever gets the page can read all of it, so read it once by yourself before you pass it on.

## Work on it

You need Node 24, [pnpm](https://pnpm.io) and [uv](https://docs.astral.sh/uv/).

```
pnpm install && uv sync
node tools/build.ts                              writes dist/pass-the-parcel and dist/pass-the-parcel.skill
pnpm check                                       types of the page and the tools
uv run --frozen pytest                           tests of the scripts
node tools/shot.ts --kind=heap '#layer-1'        a picture of a chapter, in shots/
node tools/tour.ts                               every page of the example, in shots/tour-1440/
node tools/things.ts                             the library of things, in shots/things/
```

The last three need a browser. `pnpm exec playwright-core install chromium` fetches one, and `BROWSER_PATH=/path/to/chromium` in front of the command uses one that you have. [DESIGN.md](DESIGN.md) says how the page is made and what a new kind of chapter has to do.

Not affiliated with Anthropic or Spotify. The typefaces are cut from [Archivo](https://github.com/Omnibus-Type/Archivo) and [Połtawski Nowy](https://github.com/kosmynkab/Poltawski-Nowy), both under the SIL Open Font License. The way the edges of the paper are worked out comes from [tiny-sdf](https://github.com/mapbox/tiny-sdf) by Mapbox, and [zod](https://github.com/colinhacks/zod) checks what goes into the page. The coastlines are by [Natural Earth](https://www.naturalearthdata.com), in the public domain. The licences are in every page, at the top of its source.
