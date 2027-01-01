import json
import tempfile
import unittest
from pathlib import Path
from check_library import check


class LibraryTest(unittest.TestCase):
    def test_partial_rollback(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rows = []
            cards = []
            entries = []
            for n in range(44):
                slug = f"{n}-case-review"
                (root / slug).mkdir()
                (root / slug / "index.html").write_text("test")
                url = f"https://truecrimeworld.co.uk/{slug}/"
                rows.append(dict(id=str(n), url=url))
                cards.append(f'<article class="case-card" data-case-id="{n}"><a class="case-link" href="{url}">Read</a></article>')
                entries.append(f"<url><loc>{url}</loc></url>")
            (root / "case-index.json").write_text(json.dumps(dict(cases=rows)))
            for count, links in [(7, 44), (44, 7), (44, 44)]:
                (root / "index.html").write_text("".join(cards[:count]))
                (root / "sitemap.xml").write_text("<urlset>" + "".join(entries[:links]) + "</urlset>")
                if min(count, links) < 44:
                    self.assertRaises(ValueError, check, root)
                else:
                    check(root)
            (root / slug / "index.html").unlink()
            self.assertRaises(ValueError, check, root)


if __name__ == "__main__":
    unittest.main()
