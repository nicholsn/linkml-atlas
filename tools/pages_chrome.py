"""Add the shared GitHub Pages navigation to site pages and hosted viewers."""
from pathlib import PurePosixPath
from urllib.parse import quote

PAGES = (
    ("home", "", "Home"),
    ("demo", "demo.html", "Film demo"),
    ("gallery", "gallery/", "Schema gallery"),
    ("open", "open/", "Open local files"),
    ("guide", "guide/", "User guide"),
)
MARK = """<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#123d47"/><path d="M9 10 22 16 9 23Z" stroke="#8bdaca" stroke-width="1.7" fill="none"/><g fill="#d1fbec"><circle cx="9" cy="10" r="3.4"/><circle cx="9" cy="23" r="3.4"/><circle cx="22" cy="16" r="3.4"/></g></svg>"""


def with_navigation(source, filename, *, viewer=False):
    page = PurePosixPath(filename)
    base = "../" * len(page.parent.parts) or "./"
    section = {"index.html": "home", "demo.html": "demo"}.get(page.as_posix())
    if len(page.parts) > 1:
        section = page.parts[0]
    viewer_marker = ' data-atlas-viewer' if viewer else ''
    links = []
    for key, target, label in PAGES:
        current = ''
        if key == section:
            current = ' aria-current="location"' if viewer and key == "gallery" else ' aria-current="page"'
        links.append(f'<a href="{base}{target}"{current}>{label}</a>')
    bar = (
        f'<div class="atlas-bar" data-atlas-site{viewer_marker}>\n'
        '  <div class="atlas-bar-inner">\n'
        f'    <a class="atlas-brand" href="{base}" aria-label="LinkML Atlas home">'
        f'{MARK}<span>LinkML <b>Atlas</b></span></a>\n'
        f'    <nav class="atlas-bar-links" aria-label="Atlas website">{"".join(links)}</nav>\n'
        '  </div>\n'
        '</div>'
    )
    icon = MARK.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ')
    sheet = (f'<link rel="icon" href="data:image/svg+xml,{quote(icon)}" data-atlas-site>\n'
             f'<link rel="stylesheet" href="{base}chrome.css" data-atlas-site>')
    return source.replace("</head>", sheet + "\n</head>", 1).replace("<body>", "<body>\n" + bar, 1)
