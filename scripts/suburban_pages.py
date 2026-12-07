"""
Each city of the suburban map as a real page, for the static maps site (no fallback to the app):
dist-suburban/suburban/<city>/index.html, with its own title and description.
"""
import os, re

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'dist-suburban', 'suburban')
CITIES = {'chennai': 'Chennai', 'mumbai': 'Mumbai', 'kolkata': 'Kolkata', 'delhi': 'Delhi NCR'}
html = open(os.path.join(OUT, 'index.html'), encoding='utf-8').read()
for cid, name in CITIES.items():
    page = html.replace('<title>India Suburban Rail</title>', f'<title>{name} suburban rail map · India Suburban Rail</title>')
    page = re.sub(r'<meta name="description" content="[^"]*" />', f'<meta name="description" content="{name} suburban trains: schematic and geographic maps, every train, and live positions." />', page)
    os.makedirs(os.path.join(OUT, cid), exist_ok=True)
    open(os.path.join(OUT, cid, 'index.html'), 'w', encoding='utf-8').write(page)
print('pages:', ', '.join(CITIES))
