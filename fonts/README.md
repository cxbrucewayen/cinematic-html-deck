# Fonts

Latin subsets of variable fonts, embedded into each built deck.

| File | Family name in decks | License |
|---|---|---|
| `Geist.woff2` | `Geist` (weights 100-900) | SIL Open Font License 1.1, [`OFL-geist.txt`](OFL-geist.txt) |
| `GeistMono.woff2` | `Geist Mono` (100-900) | SIL OFL 1.1, [`OFL-geistmono.txt`](OFL-geistmono.txt) |
| `Newsreader.woff2`, `Newsreader-Italic.woff2` | `Newsreader` (200-800, roman and italic) | SIL OFL 1.1, [`OFL-newsreader.txt`](OFL-newsreader.txt) |

Downloaded from Google Fonts. Other scripts (Chinese, Japanese, Arabic...)
fall back to the viewer's system fonts, which the engine lists after these
families. To add a font, put the file here and list it in `tools/fonts.mjs`.
