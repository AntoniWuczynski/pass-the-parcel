#!/bin/sh
# Cuts the headline fonts and trims the text fonts. Only needed when the letters should change: the results are committed.
# Put the variable Archivo and Półtawski Nowy files from Google Fonts in .cache/fonts/ first.
set -eu
cd "$(dirname "$0")/.."
A='.cache/fonts/Archivo[wdth,wght].ttf'
uv run --script tools/cutfont.py "$A" src/fonts/scissors.woff2 'Scissors' wght=900 wdth=121 tol=22 wob=9 tilt=1.9
uv run --script tools/cutfont.py "$A" src/fonts/scissors-narrow.woff2 'Scissors Narrow' wght=900 wdth=76 tol=22 wob=8 tilt=1.7

FEATURES='kern,liga,mark,mkmk,ccmp,locl,onum,lnum,pnum,tnum,calt' # sensitive-ok: names of font features
U='U+0020-007E,U+00A0-017F,U+01A0-01A1,U+01AF-01B0,U+0218-021B,U+0300-0304,U+0306-030C,U+0323,U+0326-0328,U+1E80-1EF9,U+2010-2026,U+2030,U+2032-2033,U+20AC,U+2190-2193,U+2212'
for f in 'PoltawskiNowy[wght]:text' 'PoltawskiNowy-Italic[wght]:text-italic'; do
  uvx --from 'fonttools[woff]==4.60.1' pyftsubset ".cache/fonts/${f%%:*}.ttf" --unicodes="$U" --flavor=woff2 \
    --layout-features="$FEATURES" --output-file="src/fonts/${f##*:}.woff2"
done
