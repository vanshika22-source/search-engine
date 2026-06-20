"""
Web Crawler with politeness delay and URL deduplication.
Crawls pages and sends them to the C++ index via the backend API.
"""

import requests
from bs4 import BeautifulSoup
from urllib.parse import urljoin, urlparse
import time
import hashlib
import json
import re
import sys

BACKEND_URL = "http://localhost:5000"
POLITENESS_DELAY = 1.5   # seconds between requests to same domain
MAX_PAGES = 500
TIMEOUT = 8

class Crawler:
    def __init__(self, seed_urls: list[str]):
        self.seed_urls  = seed_urls
        self.visited    = set()           # O(1) dedup
        self.queue      = list(seed_urls)
        self.domain_last_hit: dict[str, float] = {}
        self.doc_id     = 1

    def _domain(self, url: str) -> str:
        return urlparse(url).netloc

    def _politeness_wait(self, url: str):
        domain = self._domain(url)
        last = self.domain_last_hit.get(domain, 0)
        elapsed = time.time() - last
        if elapsed < POLITENESS_DELAY:
            time.sleep(POLITENESS_DELAY - elapsed)
        self.domain_last_hit[domain] = time.time()

    def _clean_text(self, text: str) -> str:
        text = re.sub(r'\s+', ' ', text)
        return text.strip()[:5000]   # cap content length

    def _fetch(self, url: str):
        try:
            self._politeness_wait(url)
            resp = requests.get(url, timeout=TIMEOUT,
                                headers={"User-Agent": "VanshikaSearchBot/1.0"})
            if "text/html" not in resp.headers.get("Content-Type", ""):
                return None
            return resp.text
        except Exception as e:
            print(f"[CRAWL] Failed {url}: {e}", file=sys.stderr)
            return None

    def _extract(self, html: str, base_url: str):
        soup = BeautifulSoup(html, "html.parser")
        title = soup.title.string.strip() if soup.title else "Untitled"

        # remove scripts/styles
        for tag in soup(["script", "style", "nav", "footer", "header"]):
            tag.decompose()

        content = self._clean_text(soup.get_text(separator=" "))

        # extract links
        links = []
        for a in soup.find_all("a", href=True):
            href = urljoin(base_url, a["href"])
            parsed = urlparse(href)
            if parsed.scheme in ("http", "https"):
                links.append(href.split("#")[0])  # strip fragments

        return title, content, links

    def _index_document(self, url: str, title: str, content: str):
        payload = {
            "id":      self.doc_id,
            "url":     url,
            "title":   title,
            "content": content
        }
        try:
            r = requests.post(f"{BACKEND_URL}/index", json=payload, timeout=5)
            if r.status_code == 200:
                print(f"[INDEX] Doc {self.doc_id}: {title[:60]}")
                self.doc_id += 1
            else:
                print(f"[INDEX] Failed {url}: {r.text}", file=sys.stderr)
        except Exception as e:
            print(f"[INDEX] Connection error: {e}", file=sys.stderr)

    def crawl(self):
        print(f"[CRAWL] Starting crawl from {len(self.seed_urls)} seed URL(s)")
        pages_crawled = 0

        while self.queue and pages_crawled < MAX_PAGES:
            url = self.queue.pop(0)

            if url in self.visited:
                continue
            self.visited.add(url)

            html = self._fetch(url)
            if not html:
                continue

            title, content, links = self._extract(html, url)
            self._index_document(url, title, content)
            pages_crawled += 1

            # enqueue new unseen links
            for link in links:
                if link not in self.visited:
                    self.queue.append(link)

            print(f"[CRAWL] {pages_crawled}/{MAX_PAGES} | Queue: {len(self.queue)}")

        print(f"[CRAWL] Done. Crawled {pages_crawled} pages.")


if __name__ == "__main__":
    seeds = sys.argv[1:] if len(sys.argv) > 1 else [
        "https://en.wikipedia.org/wiki/Search_engine",
        "https://en.wikipedia.org/wiki/Information_retrieval",
    ]
    Crawler(seeds).crawl()
