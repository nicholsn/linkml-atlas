"""Build the guide from its GitHub-readable contents page and Markdown articles."""
from html import escape, unescape
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
from xml.etree import ElementTree as ET
import json
import posixpath
import re

import markdown
from markdown.extensions import Extension
from markdown.treeprocessors import Treeprocessor

GITHUB = "https://github.com/nicholsn/linkml-atlas/blob/main/"
PUBLISHED_SITES = ("https://www.nolan-nichols.com/linkml-atlas/",
                   "https://nicholsn.github.io/linkml-atlas/")

# Fragments on the original one-page guide are still used in shared links.
BOOKMARKS = {
    "linkml-atlas-guide": "",
    "open-your-own-files-in-the-browser": "how-to/open/",
    "a-two-minute-tour": "tutorials/film/",
    "browse-class-and-slot-hierarchies": "how-to/trees/",
    "keep-the-tree-and-graph-in-sync": "how-to/trees/#keep-the-tree-and-graph-in-sync",
    "compare-multiple-classes-in-a-matrix": "how-to/compare/#compare-multiple-classes-in-a-matrix",
    "cluster-matrix-rows-and-columns": "how-to/compare/#cluster-matrix-rows-and-columns",
    "collapse-and-expand-matrix-groups": "how-to/compare/#collapse-and-expand-matrix-groups",
    "compare-classes-side-by-side": "how-to/compare/#compare-classes-side-by-side",
    "choose-a-layout": "how-to/groups/#choose-a-layout",
    "explore-one-group-at-a-time": "how-to/groups/#explore-one-group-at-a-time",
    "navigation": "reference/controls/",
    "look-up-a-field": "how-to/trees/#look-up-a-field",
    "connect-two-nodes": "how-to/trace/#connect-two-nodes",
    "save-reopen-and-share-a-view": "how-to/share/",
    "let-a-recipient-expand-selected-groups": "how-to/redact/#let-a-recipient-expand-selected-groups",
    "preview-exactly-what-you-share": "how-to/redact/#preview-exactly-what-you-share",
    "hide-a-value-everywhere": "how-to/redact/#hide-a-value-everywhere",
    "open-and-collapse-individual-branches": "how-to/trace/#open-and-collapse-individual-branches",
    "follow-specific-relationships": "how-to/trace/#follow-specific-relationships",
    "example-figures": "reference/examples/",
    "generate-your-own-figure": "how-to/generate/",
    "open-a-specific-pair": "how-to/generate/#open-a-specific-pair",
    "configure-a-visualization-profile": "how-to/profiles/",
    "load-a-lokf-directory": "how-to/lokf/",
    "drawing-rules-and-limits": "explanation/model/",
    "reproduce-the-review": "how-to/reproduce/",
    "sources-and-notices": "reference/notices/",
}

ICONS = {
    "tutorials": "M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20",
    "how-to": "M3 6l2 2 4-5M12 6h9M3 16l2 2 4-5M12 16h9",
    "reference": "M4 3h5v18H4z M11 3h4v18h-4z M17 4l3 16M4 8h5M11 15h4",
    "explanation": "M6 9a6 6 0 1 1 12 0c0 4-3 4-3 8H9c0-4-3-4-3-8z M10 21h4",
}


GUIDE_DIRS = {Path('docs', section) for section in ICONS}


def contents(root):
    """GUIDE.md defines section order and the short labels in the sidebar."""
    doc = ET.fromstring('<main>' + markdown.markdown((root / 'GUIDE.md').read_text(encoding='utf-8')) + '</main>')
    sections = {}
    for heading, name in zip(doc.findall("h2"), ICONS, strict=True):
        i = list(doc).index(heading)
        links = {}
        for item in doc[i + 2].findall("li/a"):
            path = Path(item.get("href"))
            if path.parent != Path('docs') / name or path.suffix != '.md':
                raise ValueError(f"Unexpected {name} page in GUIDE.md: {path}")
            links[path.stem] = item.text
        if not links or set(links) != {p.stem for p in (root / 'docs' / name).glob('*.md')}:
            raise ValueError(f"GUIDE.md and docs/{name} disagree")
        sections[name] = (heading.text, doc[i + 1].text, links)
    return sections


class SiteLinks(Extension):
    def __init__(self, root, site, source, **kwargs):
        super().__init__(**kwargs)
        self.links = ResolveLinks(root, site, source)

    def extendMarkdown(self, md):
        md.treeprocessors.register(self.links, "site_links", 0)


class ResolveLinks(Treeprocessor):
    def __init__(self, root, site, source):
        super().__init__()
        self.root, self.site, self.source = root, site, source

    def run(self, article):
        for tag, attribute in (("a", "href"), ("img", "src")):
            for item in article.iter(tag):
                link = item.get(attribute, "")
                origin = next((site for site in PUBLISHED_SITES if link.startswith(site)), None)
                if origin:
                    item.set(attribute, "../../../" + link.removeprefix(origin))
                    # Keep the steps in view while readers work in the example.
                    if tag == 'a' and self.source.parent.name == 'tutorials':
                        item.set('target', '_blank')
                        item.set('rel', 'noopener')
                        item.set('title', 'Opens in a new tab')
                    continue
                url = urlsplit(link)
                if not url.path or url.scheme or url.netloc:
                    continue
                path = posixpath.normpath(posixpath.join(self.source.parent.as_posix(), url.path))
                if not (self.root / path).is_file():
                    raise ValueError(f"Missing link in {self.source}: {path}")
                if path == 'GUIDE.md':
                    target = 'guide/'
                elif path.endswith('.md') and Path(path).parent in GUIDE_DIRS:
                    target = 'guide/' + path[5:-3] + '/'
                elif path.startswith('docs/tutorials/files/'):
                    target = 'guide/tutorials/files/' + Path(path).name
                    item.set("download", Path(path).name)
                elif path.startswith("src/linkml_atlas/profiles/") and (self.site / "profiles" / Path(path).name).is_file():
                    target = "profiles/" + Path(path).name
                elif (self.site / path).is_file():
                    target = path
                else:
                    target = GITHUB + path
                if not target.startswith('https:'):
                    target = '../../../' + target
                item.set(attribute, urlunsplit(('', '', target, url.query, url.fragment)))


def article(root, site, name, slug):
    source = Path('docs', name, slug + '.md')
    renderer = markdown.Markdown(extensions=['fenced_code', 'tables', 'toc', SiteLinks(root, site, source)],
                                 extension_configs={'toc': {'toc_depth': '1-3'}})
    body = renderer.convert((root / source).read_text(encoding='utf-8'))
    if len(renderer.toc_tokens) != 1 or not body.startswith('<h1 '):
        raise ValueError(f"Start {source} with one level-one heading")
    heading = renderer.toc_tokens[0]
    intro = re.search(r'<p>(.*?)</p>', body, re.S)
    return heading['name'], plain(intro[1]), body, heading['children']


def plain(markup):
    markup = re.sub(r'</?(?:a|code|em|strong)\b[^>]*>', '', markup)
    return ' '.join(unescape(re.sub('<[^>]*>', ' ', markup)).split())


def icon(name):
    return (f'<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true" fill="none" '
            f'stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round">'
            f'<path d="{ICONS[name]}"/></svg>')


def sidebar(sections, base, section, slug):
    groups = []
    for name, (label, _, links) in sections.items():
        items = []
        if name == section:
            for key, text in links.items():
                current = ' aria-current="page"' if key == slug else ''
                items.append(f'<a href="{base}{name}/{key}/"{current}>{escape(text)}</a>')
        current = ' aria-current="page"' if name == section and not slug else ''
        groups.append(f'<a class="category" href="{base}{name}/"{current}>{icon(name)}{label}</a>' +
                      (f'<div>{"".join(items)}</div>' if items else ''))
    return (f'<nav class="topics" aria-label="Guide sections"><a href="{base}">All sections</a>'
            + ''.join(groups) + '</nav>')


def landing(sections):
    cards = []
    plurals = {'reference': 'reference pages', 'explanation': 'explanations'}
    for name, (label, description, links) in sections.items():
        limit = 4 if name in ('tutorials', 'how-to') else 3
        links_html = ''.join(f'<li><a href="{name}/{key}/">{escape(text)}</a></li>'
                             for key, text in list(links.items())[:limit])
        cards.append(f'<section class="category-card"><h2>{icon(name)}<a href="{name}/">{label}</a></h2>'
                     f'<p>{escape(description)}</p><ul>{links_html}</ul>'
                     f'<a class="all-topics" href="{name}/">All {len(links)} {plurals.get(name, label.lower())} →</a></section>')
    return ('<header><h1 id="linkml-atlas-guide">LinkML Atlas guide</h1>'
            '<p>Explore a LinkML model, trace its records and share a graph others can inspect.</p></header>'
            '<a class="starter" href="tutorials/film/"><strong>First time here?</strong> '
            'See how one actor earns two credits for the same movie. <b>Start the Film tutorial →</b></a>'
            '<div class="categories">' + ''.join(cards) + '</div>')


def render_guide(root, destination):
    """Yield complete guide pages and write the local search index and samples."""
    sections = contents(root)
    template = (root / 'pages/guide.html').read_text(encoding='utf-8')
    search = []
    directory = destination / 'guide'
    files = directory / 'tutorials/files'
    files.mkdir(parents=True)
    for name in ('shelf.yaml', 'books.yaml'):
        (files / name).write_bytes((root / 'docs/tutorials/files' / name).read_bytes())

    def page(title, main, section='', slug='', toc=''):
        base = '../../' if slug else '../' if section else './'
        nav = sidebar(sections, base, section, slug) if section else ''
        crumb = f'<a href="{base}">User guide</a>'
        if section:
            crumb += f'<span> / </span><a href="{base}{section}/">{sections[section][0]}</a>'
        fallback = ''
        if not section:
            fallback = '<noscript>' + ''.join(
                f'<p id="{key}"><a href="{target}">{key.replace("-", " ").capitalize()} →</a></p>'
                for key, target in BOOKMARKS.items() if target) + '</noscript>'
        content = (template.replace('@@ROOT@@', base).replace('@@TITLE@@', escape(title))
                   .replace('@@KIND@@', 'article' if slug else 'section' if section else 'home')
                   .replace('<!-- crumb -->', crumb).replace('<!-- sidebar -->', nav)
                   .replace('<!-- contents -->', toc).replace('<!-- guide -->', main + fallback))
        return 'guide/' + (section + '/' if section else '') + (slug + '/' if slug else '') + 'index.html', content

    yield page('User guide', landing(sections))
    for name, (label, description, links) in sections.items():
        listing = f'<h1>{label}</h1><p>{escape(description)}</p><div class="topic-list">'
        keys = list(links)
        for i, slug in enumerate(keys):
            title, intro, body, headings = article(root, destination, name, slug)
            location = f'{name}/{slug}/'
            listing += (f'<a href="{slug}/"><strong>{title} →</strong>'
                        f'<span>{escape(intro)}</span></a>')
            parts = re.split(r'(?=<h2 )', body)
            search.append([location, label, title, plain(parts[0]), [
                [heading['id'], heading['name'], plain(text)]
                for heading, text in zip(headings, parts[1:], strict=True)
            ]])
            page_links = ''.join(f'<a href="#{h["id"]}">{h["name"]}</a>' for h in headings)
            toc = f'<nav class="toc" aria-label="On this page"><strong>On this page</strong>{page_links}</nav>' if headings else ''
            more = f'<a href="../">← All {label.lower()}</a>'
            if i + 1 < len(keys):
                more += f'<a href="../{keys[i+1]}/">{escape(links[keys[i+1]])} →</a>'
            body += f'<nav class="more" aria-label="More {label.lower()}">{more}</nav>'
            yield page(title, body, name, slug, toc)
        yield page(label, listing + '</div>', name)
    script = (root / 'pages/guide.js').read_text(encoding='utf-8')
    data = json.dumps({'pages': search, 'bookmarks': BOOKMARKS}, ensure_ascii=False, separators=(',', ':'))
    (directory / 'guide.js').write_text(script.replace('/* index */{}', data), encoding='utf-8')
