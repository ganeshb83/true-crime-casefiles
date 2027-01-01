"""Check the entire staged hub, even on a single-case release."""
import json
import subprocess
import sys
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree


class Cards(HTMLParser):
    current = None

    def __init__(self):
        super().__init__()
        self.cards = []
        self.links = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        classes = a.get("class", "").split()
        if tag == "article" and "case-card" in classes:
            self.current = a.get("data-case-id")
            self.cards.append(self.current)
        if tag == "a" and "case-link" in classes:
            self.links.append((self.current, a.get("href")))

    def handle_endtag(self, tag):
        if tag == "article":
            self.current = None


def check(root, base=None):
    rows = json.loads((root / "case-index.json").read_text())["cases"]
    ids = {r["id"]: r["url"] for r in rows}
    urls = set(ids.values())
    if not rows or len(ids) != len(rows) or len(urls) != len(rows):
        raise ValueError("Empty registry or duplicate case ID/URL")
    if base:
        previous = subprocess.check_output(
            ["git", "-C", str(root), "show", base + ":case-index.json"])
        for row in json.loads(previous)["cases"]:
            if ids.get(row["id"]) != row["url"]:
                raise ValueError("Published case removed or moved: " + row["id"])
    page = Cards()
    page.feed((root / "index.html").read_text())
    locations = Counter(n.text for n in ElementTree.parse(root / "sitemap.xml").findall("./{*}url/{*}loc"))
    articles = {"https://truecrimeworld.co.uk/" + path.parent.name + "/"
                for path in root.glob("*-case-review/index.html") if path.is_file()}
    errors = []
    if Counter(page.cards) != Counter(ids.keys()) or Counter(page.links) != Counter(ids.items()):
        errors.append(f"Homepage has {len(page.cards)} cards for {len(ids)} cases or incorrect links")
    if articles != urls:
        errors.append("Article mismatch: " + str(sorted(articles ^ urls)))
    missing = sorted(url for url in urls if locations[url] != 1)
    if missing:
        errors.append("Missing or duplicate sitemap entries: " + str(missing))
    if errors:
        raise ValueError("\n".join(errors))
    print(f"Verified {len(ids)} case IDs, cards, links, article paths and sitemap entries.")


if __name__ == "__main__":
    check(Path(sys.argv[1]), *sys.argv[2:])
