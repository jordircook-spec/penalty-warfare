"""Bundle a build folder (default dist-single/, made by SINGLE=1 vite build) into one self-contained HTML file,
penalty-warfare.html: JS, CSS, fonts and icon inlined."""
import base64, re, pathlib, sys
d = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist-single')
js_files = list(d.glob('assets/*.js'))
assert len(js_files) == 1, f'{d} has {len(js_files)} JS files: build it with SINGLE=1 so the page needs no other files'
html = (d / 'index.html').read_text()
css_path = re.search(r'href="\./(assets/[^"]+\.css)"', html).group(1)
js_path = re.search(r'src="\./(assets/[^"]+\.js)"', html).group(1)
css = (d / css_path).read_text()

def font_face(block):
    # keep only latin subsets, woff2 only, embedded as data URIs
    srcs = re.findall(r'url\(\./([^)]+\.woff2)\)', block)
    if not srcs or not re.search(r'-latin-\d', srcs[0]):
        return ''
    data = base64.b64encode((d / 'assets' / srcs[0]).read_bytes()).decode()
    return re.sub(r'src:[^;}]+', f'src:url(data:font/woff2;base64,{data}) format("woff2")', block)
css = re.sub(r'@font-face\{[^}]*\}', lambda m: font_face(m.group(0)), css)
js = (d / js_path).read_text().replace('</script', '<\\/script')
icon = base64.b64encode((d / 'icon-192.png').read_bytes()).decode()
html = re.sub(r'\s*<link rel="manifest"[^>]*>', '', html)
html = html.replace('href="./icon-192.png"', f'href="data:image/png;base64,{icon}"')
html = re.sub(r'<script type="module" crossorigin src="[^"]+"></script>', lambda m: '', html)
html = re.sub(r'<link rel="stylesheet" crossorigin href="[^"]+">', lambda m: f'<style>{css}</style>', html)
html = html.replace('</body>', lambda_js := f'<script type="module">{js}</script>\n</body>') if False else html.replace('</body>', f'<script type="module">{js}</script>\n</body>')
pathlib.Path('penalty-warfare.html').write_text(html)
print('penalty-warfare.html', round(len(html) / 1024), 'KB')
