#!/usr/bin/env python3
"""Validate Google's and Bing's discovery signals for each released case."""

import argparse
from datetime import date
from html.parser import HTMLParser
import json
from pathlib import Path
import subprocess
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser
import xml.etree.ElementTree as ET

ORIGIN = "https://truecrimeworld.co.uk"
SITEMAP = ORIGIN + "/sitemap.xml"


class Page(HTMLParser):
    def __init__(self, markup):
        super().__init__()
        self.meta = {}
        self.canonical = []
        self.links = set()
        self.schemas = []
        self.in_schema = False
        self.schema = ""
        self.in_title = False
        self.title = ""
        self.feed(markup)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == "title":
            self.in_title = True
        elif tag == "meta":
            name = attrs.get("name", attrs.get("property", "")).lower()
            self.meta[name] = attrs.get("content", "")
        elif tag == "link" and attrs.get("rel") == "canonical":
            self.canonical.append(attrs.get("href"))
        elif tag == "a":
            self.links.add(attrs.get("href"))
        elif tag == "script" and attrs.get("type") == "application/ld+json":
            self.in_schema = True
            self.schema = ""

    def handle_data(self, data):
        if self.in_schema:
            self.schema += data
        if self.in_title:
            self.title += data

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        if tag == "script" and self.in_schema:
            self.in_schema = False
            value = json.loads(self.schema)
            self.schemas.extend(value.get("@graph", [value]) if isinstance(value, dict) else value)


def entries(raw):
    return {entry["id"]: entry for entry in json.loads(raw)["cases"]}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def canonical_path(url):
    parts = urlsplit(url)
    require(parts.scheme == "https" and parts.netloc == urlsplit(ORIGIN).netloc
            and not parts.query and not parts.fragment and ".." not in parts.path.split("/"),
            f"Unexpected canonical URL: {url}")
    return parts.path.lstrip("/")


def verify(read, case_ids):
    registry = entries(read("case-index.json"))
    api = entries(read("api/cases.json"))
    homepage = Page(read("index.html"))
    sitemap = {
        node.findtext("{*}loc"): node.findtext("{*}lastmod")
        for node in ET.fromstring(read("sitemap.xml")).findall("{*}url")
    }
    feed = {node.text for node in ET.fromstring(read("feed.xml")).findall("./channel/item/link")}
    agent_directory = read("llms.txt")
    agent_full = read("llms-full.txt")
    robots = read("robots.txt")
    require(f"Sitemap: {SITEMAP}" in robots, "robots.txt must advertise the canonical sitemap")
    policy = RobotFileParser()
    policy.parse(robots.splitlines())
    ready = []
    for case_id in case_ids:
        row = registry[case_id]
        url = row["url"]
        path = canonical_path(url)
        require(all(policy.can_fetch(bot, url) for bot in ("Googlebot", "bingbot")),
                f"{case_id}: robots.txt blocks a search crawler")
        expected = dict(row)
        if "record" in api.get(case_id, {}):
            expected["record"] = f"https://truecrimeworld.co.uk/api/cases/{case_id}.json"
        require(api.get(case_id) == expected, f"{case_id}: API and case index differ")
        per_case = json.loads(read(f"api/cases/{case_id}.json"))
        require(per_case.get("url") == url and per_case.get("id") == case_id
                and url in agent_directory and url in agent_full,
                f"{case_id}: missing machine-readable API or agent discovery links")
        require(url in homepage.links and url in feed and url in sitemap,
                f"{case_id}: missing crawlable homepage link, RSS item or sitemap entry")
        published, modified = row["date_published"], row["date_modified"]
        require(date.fromisoformat(published) <= date.fromisoformat(modified),
                f"{case_id}: modification predates publication")
        require(sitemap[url] == modified, f"{case_id}: sitemap lastmod differs from the index")
        page = Page(read(path + "index.html" if path.endswith("/") else path))
        require(page.canonical == [url] and page.meta.get("og:url") == url,
                f"{case_id}: page canonical or Open Graph URL mismatch")
        require(all("noindex" not in page.meta.get(name, "").lower()
                    for name in ("robots", "googlebot", "bingbot")), f"{case_id}: page marked noindex")
        require(page.title.strip() and page.meta.get("description", "").strip()
                and page.meta.get("og:title", "").strip(),
                f"{case_id}: title or search description missing")
        article = next((item for item in page.schemas if item.get("@type") in {"Article", "NewsArticle", "BlogPosting"}), {})
        require(article.get("headline") in {row["name"], row["name"] + " | " + row.get("subtitle", "")} and article.get("mainEntityOfPage") == url
                and article.get("datePublished", "")[:10] == published
                and article.get("dateModified", "")[:10] == modified and article.get("author")
                and article.get("publisher"), f"{case_id}: Article metadata differs from the indexed case")
        require(bool(article.get("image")) and bool(page.meta.get("og:image"))
                and any(item.get("@type") == "BreadcrumbList" for item in page.schemas),
                f"{case_id}: missing Article image, sharing image or breadcrumbs")
        ready.append(url)
    return ready


def live_read(url_path):
    request_url = ORIGIN + "/" + url_path
    request = Request(request_url, headers={"Cache-Control": "no-cache", "User-Agent": "TrueCrimeWorld-ReleaseCheck/1.0"})
    with urlopen(request, timeout=20) as result:
        if urlsplit(result.url).netloc != urlsplit(ORIGIN).netloc:
            raise ValueError(f"Unexpected redirect: {result.url}")
        if "noindex" in result.headers.get("X-Robots-Tag", "").lower():
            raise ValueError(f"Live server marks {request_url} noindex")
        return result.read().decode("utf-8")


def wait_for_live(root, ids):
    expected = entries((root / "case-index.json").read_text())
    for attempt in range(18):
        try:
            actual = entries(live_read("case-index.json"))
            require(all(actual.get(case_id) == expected[case_id] for case_id in ids),
                    "Requested case records have not reached the canonical site")
            return verify(live_read, ids)
        except (ValueError, URLError, KeyError) as error:
            if attempt == 17:
                raise
            print(f"Waiting for canonical Pages build: {error}", flush=True)
            time.sleep(15)


def notify_indexnow(urls, key):
    require(8 <= len(key) <= 128 and key.isascii() and all(c.isalnum() or c == "-" for c in key),
            "Invalid public IndexNow verification key")
    require(live_read(f"{key}.txt").strip() == key, "IndexNow verification file is not live")
    request = Request("https://api.indexnow.org/indexnow", method="POST", headers={"Content-Type": "application/json"},
                      data=json.dumps({"host": urlsplit(ORIGIN).netloc, "key": key, "urlList": urls}).encode())
    try:
        with urlopen(request, timeout=25) as result:
            require(result.status in (200, 202), f"Unexpected IndexNow response: {result.status}")
            print(f"IndexNow accepted {len(urls)} URLs (HTTP {result.status}).")
    except HTTPError as error:
        raise ValueError(f"IndexNow returned HTTP {error.code}") from error


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("hub", type=Path)
    parser.add_argument("cases", nargs="*")
    parser.add_argument("--changed-from", help="Git base commit for detecting changed case records")
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--indexnow-key", help="Public verification key; only submits with --live")
    args = parser.parse_args()
    root = args.hub.resolve()
    from check_library import check
    check(root, args.changed_from)
    case_ids = args.cases
    require(not args.indexnow_key or args.live, "IndexNow submission requires --live validation")
    if args.changed_from:
        before = entries(subprocess.check_output(
            ["git", "-C", str(root), "show", f"{args.changed_from}:case-index.json"], text=True))
        after = entries((root / "case-index.json").read_text())
        case_ids = [case_id for case_id, row in after.items() if row != before.get(case_id)]
    if not case_ids:
        print("No added or updated case records.")
        return
    urls = verify(lambda path: (root / path).read_text(), case_ids)
    print(f"Validated canonical search metadata, sitemap, RSS, API, agent discovery and homepage links for {len(urls)} cases.")
    if args.live:
        urls = wait_for_live(root, case_ids)
        print("Verified the live canonical pages and discovery files.")
        if args.indexnow_key:
            notify_indexnow(urls, args.indexnow_key)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError) as problem:
        raise SystemExit(str(problem))
