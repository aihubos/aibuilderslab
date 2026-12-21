#!/usr/bin/env python3
"""Build the four public course examples for /lounge/lessons/.

The first run fetches public sources using Git and the latest generated dashboard
news files using GitHub CLI. Later runs reuse these inputs. Use --refresh to
fast-forward the four checkouts and fetch the latest news, or --news-only
--output /path/to/lessons to update a published dashboard's news in place.

The staging folder and its sibling lessons.tar both contain paths relative
to /lounge/lessons/. The tarball preserves composed Korean names on Linux.
"""
import argparse
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import tempfile
import unicodedata


WORK = Path(__file__).resolve().parents[1] / ".work" / "hub"
SOURCES = WORK / "lesson-src"
REPOSITORIES = {
    "terms": "vibe-coding-terms",
    "dashboard": "dashboard-reference",
    "store": "aibl-11st-demo",
    "storyboard": "zombie-in-dongtan-storyboard",
}
PUBLIC_FILES = {
    "terms": ["index.html", "style.css"],
    "dashboard": ["index.html", "config.js", "assets/og.png", "modules/*.js", "css/*.css", "js/*.js"],
    "store": ["index.html", "app.js", "data.js", "styles.css"],
    "storyboard": [
        "*.html", "EP01_웹소설.txt", "무기소개_콘티.md", "characters/*.md",
        "assets/**/*.jpg", "assets/**/*.png",
        *[f"{folder}/**/*.{ext}" for folder in ("production", "previz")
          for ext in ("html", "jpg", "png", "mp4", "srt", "blend", "wav")],
    ],
}
NAV = """<div class="abl-lesson-nav">
  <a href="/lounge/#resources" aria-label="빌더스 라운지 수업 자료로 돌아가기">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20 12H4m7-7-7 7 7 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>라운지
  </a>
  <span>수업 자료</span>
</div>"""
NAV_STYLE = """<style>
.abl-lesson-nav{display:flex;align-items:center;gap:12px;min-height:44px;padding:env(safe-area-inset-top,0) clamp(14px,4vw,52px) 0;background:#f7f4ff;color:#686078;border-bottom:1px solid #e8e1fb;font:550 13px/1.4 "Pretendard Variable",Pretendard,-apple-system,sans-serif;letter-spacing:-.02em}
.abl-lesson-nav a{display:inline-flex;align-items:center;gap:6px;min-height:44px;text-decoration:none;color:#6432c5;font-weight:710}
.abl-lesson-nav a:hover{text-decoration:underline;text-underline-offset:4px}
.abl-lesson-nav svg{height:16px;width:16px}
.abl-lesson-nav span{padding-inline-start:12px;border-inline-start:1px solid #dcd3f1}
@media print{.abl-lesson-nav{display:none}}
</style>"""


def checkout(repository, refresh):
    source = SOURCES / repository
    if not source.exists():
        subprocess.run(["git", "clone", "--depth=1", f"https://github.com/aihubos/{repository}.git",
                        str(source)], check=True)
    elif refresh:
        subprocess.run(["git", "-C", str(source), "pull", "--ff-only"], check=True)
    return source


def news(output, refresh):
    # The repository generates its headlines during Pages deployment, not in Git.
    cache = SOURCES / ".cache-dashboard"
    cache.mkdir(parents=True, exist_ok=True)
    archive = cache / "artifact.tar"
    if refresh or not archive.exists():
        repo = "aihubos/dashboard-reference"
        run = subprocess.check_output([
            "gh", "run", "list", "-R", repo, "--workflow", "pages.yml", "--status", "success",
            "--limit", "1", "--json", "databaseId", "--jq", ".[0].databaseId"
        ], text=True).strip()
        with tempfile.TemporaryDirectory(dir=cache) as target:
            subprocess.run(["gh", "run", "download", run, "-R", repo, "--name", "github-pages",
                            "--dir", target], check=True)
            (Path(target) / "artifact.tar").replace(archive)
    data = output / "dashboard" / "data" / "news"
    data.mkdir(parents=True, exist_ok=True)
    with tarfile.open(archive) as bundle:
        entries = [f for f in bundle if re.fullmatch(r"(?:\./)?data/news/[\w-]+\.json", f.name)]
        for item in sorted(entries, key=lambda f: f.name.endswith("/index.json")):
            dest = data / Path(item.name).name
            temp = dest.with_suffix(".part")
            temp.write_bytes(bundle.extractfile(item).read())
            temp.replace(dest)


def with_navigation(html):
    # Some of the storyboard's video pages use implied head/body tags.
    if "<body>" in html:
        html = html.replace("</head>", NAV_STYLE + "</head>", 1)
        return html.replace("<body>", "<body>" + NAV, 1)
    if "<main>" in html:
        return html.replace("<main>", NAV_STYLE + NAV + "<main>", 1)
    return html  # A fragment embedded in a page does not need another navigation bar.


def stage(source, dest, slug):
    for pattern in PUBLIC_FILES[slug]:
        for path in source.glob(pattern) if "*" in pattern else [source / pattern]:
            rel = unicodedata.normalize("NFC", path.relative_to(source).as_posix())
            target = dest / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            if path.suffix not in (".html", ".js", ".css"):
                shutil.copyfile(path, target)
                continue
            text = unicodedata.normalize("NFC", path.read_text(encoding="utf-8"))
            for key, repo in REPOSITORIES.items():
                text = text.replace(f"https://aihubos.github.io/{repo}/",
                                    f"https://aibuilderslab.kr/lounge/lessons/{key}/")
            if slug == "dashboard" and rel == "js/core.js":
                text = re.sub(r'<a class="brand" href="#/home" aria-label="[^"]*">',
                              '<a class="brand" href="/" aria-label="AI 빌더스랩 홈">', text)
            if slug == "dashboard" and rel == "index.html":
                text = text.replace('src="js/core.js"', 'src="js/core.js?v=20261221-home"')
            if slug == "store" and rel == "index.html":
                text = text.replace('<a class="logo" href="#top"', '<a class="logo" href="/"')
            if slug == "terms" and rel == "index.html":
                home = '<a href="/" aria-label="AI 빌더스랩 홈" style="color:inherit;text-decoration:none">AI빌더스랩</a>'
                text = text.replace('<p class="pill">AI빌더스랩 ·', '<p class="pill">' + home + ' ·')
                text = text.replace('<div class="brand">AI빌더스랩</div>', '<div class="brand">' + home + '</div>')
            if path.suffix == ".html":
                text = with_navigation(text)
                if slug == "storyboard":
                    text = text.replace("EP01_스토리보드.html#", "index.html#")
            target.write_text(text, encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=WORK / "lessons")
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--news-only", action="store_true")
    opts = parser.parse_args()
    SOURCES.mkdir(parents=True, exist_ok=True)
    if opts.news_only:
        news(opts.output, True)
        return
    for slug, repo in REPOSITORIES.items():
        stage(checkout(repo, opts.refresh), opts.output / slug, slug)
    news(opts.output, opts.refresh)
    with tarfile.open(opts.output.with_suffix(".tar"), "w") as bundle:
        for slug in REPOSITORIES:
            for asset in (opts.output / slug).rglob("*"):
                if asset.is_file():
                    name = unicodedata.normalize("NFC", asset.relative_to(opts.output).as_posix())
                    bundle.add(asset, name, recursive=False)


if __name__ == "__main__":
    main()
