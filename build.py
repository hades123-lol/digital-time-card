"""Bundles the app into one flat folder: index.html holds all code, styles, fonts and small icons."""
import base64, pathlib, re, shutil, json
here = pathlib.Path(__file__).resolve().parent
src = here.parent; out = src.parent / 'bundy-upload'
shutil.rmtree(out, ignore_errors=True); out.mkdir()
b64 = lambda p, mime: f'data:{mime};base64,' + base64.b64encode((src / p).read_bytes()).decode()
html = (src / 'index.html').read_text()
css = ''
for name in ['styles.css', 'paper.css']:
    t = (src / 'css' / name).read_text()
    t = re.sub(r"url\('\.\./assets/fonts/([\w.-]+)'\)", lambda m: f"url('{b64('assets/fonts/' + m.group(1), 'font/woff2')}')", t)
    css += t + '\n'
scripts = re.findall(r'<script src="([^"]+)"></script>', html)
js = ''
for s in scripts:
    t = (src / s).read_text(); assert '</script' not in t.lower(), s
    js += f'/* {s} */\n' + t + '\n'
html = re.sub(r'\s*<link rel="stylesheet" href="css/[\w.]+">', '', html)
html = re.sub(r'\s*<script src="[^"]+"></script>', '', html)
svg = (src / 'assets/icons/icon.svg').read_text()
html = html.replace('href="assets/icons/icon.svg"', 'href="data:image/svg+xml;base64,' + base64.b64encode(svg.encode()).decode() + '"')
html = html.replace('href="assets/icons/apple-touch-icon.png"', f'href="{b64("assets/icons/apple-touch-icon.png", "image/png")}"')
html = html.replace('</head>', f'<style>\n{css}</style>\n</head>').replace('</body>', f'<script>\n{js}</script>\n</body>')
(out / 'index.html').write_text(html)
for f in ['icon-192.png', 'icon-512.png', 'maskable-512.png']: shutil.copy(src / 'assets/icons' / f, out / f)
m = json.loads((src / 'manifest.webmanifest').read_text())
for i in m['icons']: i['src'] = i['src'].split('/')[-1]
(out / 'manifest.webmanifest').write_text(json.dumps(m, indent=2))
sw = (src / 'sw.js').read_text()
sw = re.sub(r"const FILES = \[.*?\];", "const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'maskable-512.png'];", sw, flags=re.S)
(out / 'sw.js').write_text(sw)
print({p.name: p.stat().st_size for p in out.iterdir()})
