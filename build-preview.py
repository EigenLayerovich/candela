"""Bundle Baizak Charts into one self-contained HTML file (used for the hosted preview)."""
import re, pathlib, sys
root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text()
css = (root / 'css/style.css').read_text()
body = re.search(r'<body>(.*?)</body>', html, re.S).group(1)
body = re.sub(r'\s*<script src="[^"]+"></script>', '', body)
scripts = ''.join(f'<script>\n{(root / "js" / n).read_text()}\n</script>\n' for n in ['indicators.js', 'data.js', 'exchanges.js', 'ibkr.js', 'derivs.js', 'whales.js', 'news.js', 'screener.js', 'cryptocap.js', 'flowrec.js', 'glyphs.js', 'drawings.js', 'chart.js', 'script.js', 'pine.js', 'pine-lib.js', 'pine-run.js', 'alerts-core.js', 'backtest.js', 'paper.js', 'app-core.js', 'i18n.js', 'app-slots.js', 'app-layout-ui.js', 'app-toolbar-dialogs.js', 'app-search.js', 'app-indicators-ui.js', 'app-scripts.js', 'app-watchlist-market.js', 'app-flow.js', 'app-alerts.js', 'app-trading.js', 'app-server.js', 'app-backup.js', 'app-ai.js', 'app-news.js', 'app-boot.js'])
out = f"""<title>Baizak Charts</title>
<style>
{css}
html, body {{ height: 100%; }}
</style>
{body}
<script>window.CANDELA_PREVIEW = true;</script>
{scripts}"""
dest = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'candela-preview.html'
dest.write_text(out)
print(dest, len(out), 'bytes')
