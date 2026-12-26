// Shared look for the promo pieces: the game's own fonts and logo, read straight from the project.
const fs = require('fs');
const P = require('path').resolve(__dirname, '../../..'); // the project root
const font = (fam, file, w, st) => `@font-face{font-family:'${fam}';src:url('file://${P}/node_modules/@fontsource/${file}') format('woff2');font-weight:${w};font-style:${st};font-display:block}`;
const FONTS = [
  font('Barlow Condensed', 'barlow-condensed/files/barlow-condensed-latin-700-normal.woff2', 700, 'normal'),
  font('Barlow Condensed', 'barlow-condensed/files/barlow-condensed-latin-800-normal.woff2', 800, 'normal'),
  font('Barlow Condensed', 'barlow-condensed/files/barlow-condensed-latin-900-normal.woff2', 900, 'normal'),
  font('Barlow Condensed', 'barlow-condensed/files/barlow-condensed-latin-700-italic.woff2', 700, 'italic'),
  font('Barlow Condensed', 'barlow-condensed/files/barlow-condensed-latin-800-italic.woff2', 800, 'italic'),
  font('Barlow Condensed', 'barlow-condensed/files/barlow-condensed-latin-900-italic.woff2', 900, 'italic'),
  font('Inter', 'inter/files/inter-latin-400-normal.woff2', 400, 'normal'),
  font('Inter', 'inter/files/inter-latin-600-normal.woff2', 600, 'normal'),
  font('Inter', 'inter/files/inter-latin-700-normal.woff2', 700, 'normal'),
  font('Inter', 'inter/files/inter-latin-800-normal.woff2', 800, 'normal'),
].join('\n');
// the logo mark exactly as the game draws it (src/ui/logo.ts)
const src = fs.readFileSync(`${P}/src/ui/logo.ts`, 'utf8');
const tpl = src.match(/logoMarkSVG\(size = 64, id = 'pw'\) \{\s*return `([\s\S]*?)`;/)[1];
const logoMark = (size, id = 'pw') => tpl.replace(/\$\{size\}/g, String(size)).replace(/\$\{id\}/g, id);
const CSS = `${FONTS}
:root{--display:'Barlow Condensed',sans-serif;--body:'Inter',sans-serif;--gold:#f5c518;--navy:#0b1630;--red:#e0262f}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#000;overflow:hidden}
.wm{font-family:var(--display);font-weight:900;font-style:italic;line-height:.82;letter-spacing:-.01em}
.wm .a{display:block;color:var(--gold);letter-spacing:.38em;font-style:normal;font-weight:700}
.wm .b{display:block;background:linear-gradient(180deg,#fff 0%,#c9d4ea 100%);-webkit-background-clip:text;background-clip:text;color:transparent;padding-right:.08em}
.wm .b span{background:linear-gradient(180deg,#ff6b5e,#c8121c);-webkit-background-clip:text;background-clip:text}
.brandbg{position:absolute;inset:0;background:radial-gradient(120% 80% at 50% 0%,#1b2f5e 0%,#0b1630 45%,#050a17 100%)}
.brandbg::before{content:'';position:absolute;inset:-20%;background:repeating-linear-gradient(115deg,rgba(245,197,24,.0) 0 46px,rgba(245,197,24,.05) 46px 50px);}
.brandbg::after{content:'';position:absolute;inset:0;background:radial-gradient(60% 40% at 50% 100%,rgba(224,38,47,.22),transparent 70%)}
`;
// the call to action on every piece; once the app is live, re-render with e.g. PROMO_CTA="OUT NOW ON IPHONE"
const CTA = process.env.PROMO_CTA || 'COMING SOON TO IPHONE';
module.exports = { CSS, logoMark, P, CTA };
