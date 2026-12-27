# Without Python

Nothing gets counted, so leave `counts` out and use no view that needs it. Nothing gets checked either. If something is wrong, the page shows what instead of the game, so open it once before you hand it over. In any language but English, copy what is in `assets/words/<language>.json` into `ui` yourself.

Put the words into the page with whatever the machine has. `SKILL` is the folder this skill is in.

Mac and Linux:

```
perl -0777 -e 'my ($page, $words) = map { local @ARGV = ($_); scalar <> } @ARGV; $words =~ s/</\\u003c/g; $page =~ s/(id="content">)\{\}/$1$words/; print $page' SKILL/assets/page.html parcel/parcel.json > parcel/parcel.html
```

Windows:

```
$page = [IO.File]::ReadAllText("SKILL/assets/page.html"); $words = [IO.File]::ReadAllText("$PWD/parcel/parcel.json").Replace("<", "\u003c"); [IO.File]::WriteAllText("$PWD/parcel/parcel.html", $page.Replace('id="content">{}', 'id="content">' + $words))
```
