// tools/fonts.mjs: fonts embedded into every built deck (base64 @font-face).
// Add a font: put the .woff2 (and its licence) in fonts/, list it here, and
// add a short name for it in FONTS in engine/text.js.
export const FONT_FILES = [
  { family: 'Geist', file: 'Geist.woff2', weight: '100 900', style: 'normal' },
  { family: 'Geist Mono', file: 'GeistMono.woff2', weight: '100 900', style: 'normal' },
  { family: 'Newsreader', file: 'Newsreader.woff2', weight: '200 800', style: 'normal' },
  { family: 'Newsreader', file: 'Newsreader-Italic.woff2', weight: '200 800', style: 'italic' },
];
export const FONT_CREDITS = 'Fonts: Geist and Geist Mono (c) 2024 The Geist Project Authors; Newsreader (c) 2020 The Newsreader Project Authors; SIL Open Font License 1.1.';
