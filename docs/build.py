"""Builds the documentation site from docs/*.md into a folder of HTML pages (GitHub Pages serves it at
/docs/ next to the web version). Needs the "markdown" package: pip install markdown==3.7

    python3 docs/build.py _site/docs
"""
import html
import pathlib
import re
import sys

import markdown

ROOT = pathlib.Path(__file__).resolve().parent
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / '_site')
PAGES = ['index', 'install', 'markets', 'charts', 'order-flow', 'alerts', 'trading', 'script', 'reference']

CSS = """
:root { --bg: #0F1218; --panel: #161A22; --text: #E3E7EE; --muted: #9AA3B2; --border: #232937; --accent: #E9B949; --link: #7FB0FF; --code: #1B2030; color-scheme: dark; }
@media (prefers-color-scheme: light) { :root { --bg: #FFFFFF; --panel: #F7F8FA; --text: #131722; --muted: #5D6675; --border: #DDE1E8; --accent: #B9821A; --link: #2563EB; --code: #F1F3F6; color-scheme: light; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 15px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif; }
a { color: var(--link); }
.wrap { display: flex; max-width: 1180px; margin: 0 auto; }
nav { flex: none; width: 240px; padding: 24px 16px; position: sticky; top: 0; align-self: flex-start; max-height: 100vh; overflow-y: auto; }
nav .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 17px; text-decoration: none; color: var(--text); margin-bottom: 18px; }
nav .brand svg { width: 34px; height: 34px; }
nav a.page { display: block; padding: 6px 10px; border-radius: 7px; text-decoration: none; color: var(--muted); }
nav a.page:hover { background: var(--panel); color: var(--text); }
nav a.page.on { background: var(--panel); color: var(--text); font-weight: 600; }
nav .app { display: block; margin-top: 18px; padding: 9px 12px; border-radius: 8px; background: var(--accent); color: #111; font-weight: 700; text-align: center; text-decoration: none; }
nav .toc { margin: 4px 0 8px 10px; padding-left: 10px; border-left: 1px solid var(--border); }
nav .toc a { display: block; font-size: 13px; color: var(--muted); text-decoration: none; padding: 2px 0; }
main { flex: 1; min-width: 0; padding: 24px 32px 80px; }
h1 { font-size: 30px; margin: 8px 0 6px; }
h1 + p { color: var(--muted); font-size: 16px; }
h2 { font-size: 22px; margin: 40px 0 10px; padding-top: 12px; border-top: 1px solid var(--border); }
h3 { font-size: 17px; margin: 26px 0 8px; }
code { background: var(--code); padding: 1px 5px; border-radius: 4px; font-size: 13.5px; }
pre { background: var(--code); padding: 12px 14px; border-radius: 8px; overflow-x: auto; }
pre code { background: none; padding: 0; }
table { border-collapse: collapse; margin: 12px 0; display: block; overflow-x: auto; }
th, td { border: 1px solid var(--border); padding: 6px 10px; text-align: left; vertical-align: top; }
th { background: var(--panel); }
blockquote { margin: 12px 0; padding: 4px 14px; border-left: 3px solid var(--accent); color: var(--muted); }
@media (max-width: 800px) { .wrap { flex-direction: column; } nav { position: static; width: auto; max-height: none; padding-bottom: 0; } nav .toc { display: none; } main { padding: 12px 16px 60px; } }
"""

LOGO = (ROOT.parent / 'desktop' / 'build' / 'icon.svg').read_text().strip() if (ROOT.parent / 'desktop' / 'build' / 'icon.svg').exists() else ''


def slug(t):
    return re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    titles = {}
    for p in PAGES:
        first = (ROOT / f'{p}.md').read_text().split('\n', 1)[0]
        titles[p] = first.lstrip('# ').strip() if p != 'index' else 'Overview'
    for p in PAGES:
        src = (ROOT / f'{p}.md').read_text()
        md = markdown.Markdown(extensions=['tables', 'fenced_code', 'toc', 'sane_lists'], extension_configs={'toc': {'slugify': lambda v, sep: slug(v)}})
        body = md.convert(src)
        # links to the app and between pages
        body = body.replace('href="docs/', 'href="')
        heads = re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', body)
        nav = []
        for q in PAGES:
            nav.append(f'<a class="page{" on" if q == p else ""}" href="{q}.html">{html.escape(titles[q])}</a>')
            if q == p and heads and p != 'index':
                nav.append('<div class="toc">' + ''.join(f'<a href="#{i}">{t}</a>' for i, t in heads) + '</div>')
        title = titles[p] if p != 'index' else 'Documentation'
        page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)} · Baizak Charts</title><link rel="icon" href="../web-icons/icon-192.png"><style>{CSS}</style></head>
<body><div class="wrap"><nav><a class="brand" href="index.html">{LOGO}<span>Baizak Charts</span></a>{''.join(nav)}
<a class="app" href="../">Open the web app</a></nav><main>{body}</main></div></body></html>
"""
        (OUT / f'{p}.html').write_text(page)
    print('built', len(PAGES), 'pages into', OUT)


if __name__ == '__main__':
    build()
