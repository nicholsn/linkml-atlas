"""Render the repository guide and resolve its links for GitHub Pages."""
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
from xml.etree.ElementTree import SubElement

import markdown
from markdown.extensions import Extension
from markdown.treeprocessors import Treeprocessor

GITHUB = "https://github.com/nicholsn/linkml-atlas/blob/main/"
PUBLISHED_SITES = ("https://www.nolan-nichols.com/linkml-atlas/",
                   "https://nicholsn.github.io/linkml-atlas/")


class SiteLinks(Extension):
    def __init__(self, site, **kwargs):
        super().__init__(**kwargs)
        self.site = site

    def extendMarkdown(self, md):
        md.treeprocessors.register(ResolveLinks(md, self.site), "site_links", 0)


class ResolveLinks(Treeprocessor):
    def __init__(self, md, site):
        super().__init__(md)
        self.site = site

    def run(self, article):
        for tag in ("a", "img"):
            attribute = "href" if tag == "a" else "src"
            for item in article.iter(tag):
                link = item.get(attribute, "")
                origin = next((site for site in PUBLISHED_SITES if link.startswith(site)), None)
                if origin:
                    item.set(attribute, "../" + link.removeprefix(origin))
                    continue
                url = urlsplit(link)
                if not url.path or url.scheme or url.netloc:
                    continue
                if url.path == "README.md":
                    target = "../"
                    if url.fragment != "build-the-examples":
                        target += ("#" + url.fragment) if url.fragment else ""
                    else:
                        target = GITHUB + "README.md#build-the-examples"
                elif (self.site / url.path).is_file():
                    target = "../" + urlunsplit(url)
                else:
                    target = GITHUB + urlunsplit(url)
                item.set(attribute, target)
        for item in article.iter("code"):
            filename, _, _ = (item.text or "").partition("#")
            if filename.endswith(".html") and (self.site / filename).is_file():
                target = item.text
                item.text = None
                link = SubElement(item, "a")
                link.set("href", "../" + target)
                link.text = target


def render_guide(root, destination):
    text = (root / "GUIDE.md").read_text(encoding="utf-8")
    renderer = markdown.Markdown(extensions=["fenced_code", "tables", "toc", SiteLinks(destination)],
                                 extension_configs={"toc": {"toc_depth": "2-3"}})
    body = renderer.convert(text)
    toc = "<details><summary>On this page</summary>" + renderer.toc + "</details>"
    body = body.replace("</h1>", "</h1>" + toc, 1)
    template = (root / "pages" / "guide.html").read_text(encoding="utf-8")
    return template.replace("<!-- guide -->", body)
