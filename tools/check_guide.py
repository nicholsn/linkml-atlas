"""Check guide navigation and assets in the staged Pages site."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

from pages_guide import BOOKMARKS


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = set()
        self.links = []
        self.fallback = False
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag == "noscript":
            self.fallback = True
        for name, value in attrs:
            if name == "id":
                self.ids.add(value)
            elif name in ("href", "src") and value:
                self.links.append((value, tag == "a" and not self.fallback))

    def handle_endtag(self, tag):
        if tag == "noscript":
            self.fallback = False


def check_guide(site: Path):
    site = site.resolve()
    guide = site / "guide"
    root = guide / "index.html"
    pages = {path: Page(path) for path in guide.rglob("*.html")}
    if root not in pages:
        raise ValueError("Missing guide/index.html")
    routes = {path: set() for path in pages}
    # Check old destinations even if the HTML fallback changes. Redirects
    # and fallback links cannot substitute for ordinary guide navigation.
    pages[root].links.extend((url, False) for url in BOOKMARKS.values())
    for path in (site / "index.html", site / "open/index.html", site / "gallery/index.html"):
        pages[path] = Page(path)

    for source, page in pages.items():
        for href, navigable in page.links:
            url = urlsplit(href)
            if url.scheme or url.netloc:
                continue
            target = (source.parent / unquote(url.path)).resolve() if url.path else source
            if target.is_dir():
                target /= "index.html"
            if target == site / "open/runtime/PACKAGE-NOTICES.txt":
                continue  # Added later by browser_assets.py.
            if not target.is_relative_to(site) or not target.is_file():
                raise ValueError(f"Broken link in {source.relative_to(site)}: {href}")
            if target in routes:
                if url.fragment and unquote(url.fragment) not in pages[target].ids:
                    raise ValueError(f"Missing guide anchor in {source.relative_to(site)}: {href}")
                if navigable and source in routes:
                    routes[source].add(target)

    seen, pending = set(), {root}
    while pending:
        page = pending.pop()
        seen.add(page)
        pending.update(routes[page] - seen)
    missing = sorted(str(path.relative_to(site)) for path in routes.keys() - seen)
    if missing:
        raise ValueError("Unreachable guide pages: " + ", ".join(missing))
