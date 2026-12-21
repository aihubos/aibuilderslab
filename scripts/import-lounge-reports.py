#!/usr/bin/env python3
"""Build a standalone public Report Hub archive for /lounge/reports/.

Run against an unpacked reportmode tree. Pass a fresh destination directory
and a newline-separated list of unpublished report IDs from the live archive.
"""
import argparse
import base64
from collections import Counter
import html
import json
from pathlib import Path
import re
import shutil
from urllib.parse import unquote

BASE = "/lounge/reports/"
PUBLIC = "https://aibuilderslab.kr" + BASE
BOARD = "/lounge/community/?category=report_opinion#board"
LOGO_LABEL = "AI 빌더스랩 메인으로 이동"
LOGO_VERSION = "20261221-lab-home"
API = "https://aibuilderslab.kr/lounge/services"
OLD_API = "https://reportmode-request-board.report-request-board.workers.dev"
OLD_ROOTS = ("https://aireport.ai-hub-os.com/", "https://aihubos.github.io/reportmode/",
             "https://aibuilderslab.kr/reporthub/")
ARTICLE = re.compile(r'<article class="archive-post" data-report-item\b.*?</article>', re.S)
REFERENCE = re.compile(
    r'''(?:\b(?:href|src|poster|data-src|data-image)\s*=\s*|(?:fetch|url)\(\s*)["']?([^"'\s<>?#)]+)''', re.I
)
MEDIA = {".png", ".webp", ".gif", ".svg", ".jpg", ".jpeg", ".avif", ".mp4", ".mp3",
         ".woff", ".woff2", ".ttf", ".webm", ".ico", ".wav"}
DOCUMENTS = {".pdf", ".pptx", ".ppt", ".docx", ".zip", ".xlsx", ".txt", ".md",
             ".csv", ".py", ".json"}
PUBLIC_UI = {
    "archive-comment-explorer.js", "archive-request-board.js", "archive-visitor-counter.js",
    "archive-weather.js", "report-hub-brand.css", "report-hub-brand.js",
    "report-entry-tracker.js", "report-comments.css", "report-comments.js",
    "report-page-layout.css", "report-page-layout.js", "report-view-counter.js",
    "report-history.js", "view-counter.js"
}
LINK_BAR = (
    '<div class="builders-return" style="display:flex;align-items:center;justify-content:center;'
    'flex-wrap:wrap;gap:22px;padding:10px 16px;background:#f6f3ff;color:#6034c5;'
    'font:700 14px/1.5 system-ui,sans-serif">'
    '<a href="/lounge/" style="color:inherit;text-decoration:none">← 빌더스 라운지</a>'
    '<a href="/lounge/reports/" style="color:inherit;text-decoration:none">리포트 목록</a></div>'
)


def capture(pattern, text):
    match = re.search(pattern, text, re.S)
    return html.unescape(match.group(1)).strip() if match else ""


def logo_home(match):
    anchor = re.sub(r'''\s+(?:href|target|rel|aria-label)=(?:"[^"]*"|'[^']*')''', "", match[0])
    return anchor[:-1] + f' href="/" aria-label="{LOGO_LABEL}">'


def rewrite(text):
    text = text.replace(OLD_API, API)
    for origin in OLD_ROOTS:
        for suffix, target in (("board/", BOARD), ("archive/", PUBLIC), ("reports/", PUBLIC + "read/")):
            text = text.replace(origin + suffix, target)
        text = text.replace(origin, PUBLIC)
    text = text.replace('new URL("board/", HOME).href', json.dumps(BOARD))
    text = re.sub(r'''(?<=["'])/(?:reportmode|reporthub)/board/(?:index\.html)?''', BOARD, text)
    text = re.sub(r'''(?<=["'])/(?:reportmode|reporthub)/archive/(?:index\.html)?''', BASE, text)
    text = re.sub(r'''(?<=["'])/(?:reportmode|reporthub)/reports/''', BASE + "read/", text)
    text = re.sub(r'''(?<=["'])/(?:reportmode|reporthub)/assets/''', BASE + "assets/", text)
    text = re.sub(r'(?:\.\./)+board/(?:index\.html)?', BOARD, text)
    text = re.sub(r'(?:\.\./)+archive/(?:index\.html)?', BASE, text)
    text = re.sub(r'(?:\.\./)+reports/', BASE + "read/", text)
    text = re.sub(r'https://builderslab\.ai-hub-os\.com/?(?=["\'])', "/lounge/", text)
    text = re.sub(r'<a\b(?=[^>]*\sclass="(?:[^"]* )?(?:archive-brand|archive-builders-card|report-home-button)(?: [^"]*)?")[^>]*>',
                  logo_home, text)
    # The layout script can load the brand script before its HTML tag is parsed.
    text = re.sub(r'''((?:report-hub-brand|report-page-layout)\.js)(?:\?v=[\w.-]+)?(?=["'](?:\s|>|,|;))''',
                  rf'\1?v={LOGO_VERSION}', text)
    return text


def public_url(link):
    return link.replace("../reports/", BASE + "read/", 1)


def build_archive(source, hidden):
    catalog, links, rows = [], [], []
    categories, tags = Counter(), Counter()
    for match in ARTICLE.finditer(source):
        row = match.group()
        report_id = capture(r'data-report-id="([^"]+)"', row)
        link = capture(r'<a class="archive-post-link" href="([^"]+)"', row)
        category = capture(r'data-category="([^"]+)"', row)
        if not report_id or not link.startswith("../reports/") or report_id in hidden:
            continue
        if category == "Private" or re.search(r'data-(?:report-draft|admin-force-hidden)="true"', row):
            continue
        categories[category] += 1
        tags.update(capture(r'data-tag-keys="([^"]+)"', row).split("|"))
        catalog.append({
            "id": report_id,
            "title": capture(r'<h2>(.*?)</h2>', row),
            "url": public_url(link),
            "category": category,
            "date": capture(r'data-created-at="([^"]+)"', row)[:10],
            "thumbnail": public_url(capture(r'<figure class="archive-post-cover"><img src="([^"]+)"', row)),
            "summary": capture(r'<p>(.*?)</p>', row)[:220],
        })
        links.append(unquote(link[3:]))
        rows.append(row)
    count = len(rows)
    categories["all"] = count
    visible = {record["id"] for record in catalog}
    numbered = []
    for n, row in enumerate(rows):
        row = re.sub(r'data-report-order="\d+"', f'data-report-order="{n}"', row)
        row = re.sub(r'(<div class="archive-post-number"[^>]*>)\d+', rf'\g<1>{count-n}', row)
        numbered.append(row)
    insert = iter(["\n".join(numbered)])
    archive = ARTICLE.sub(lambda _: next(insert, ""), source)
    archive = re.sub(
        r'<a class="archive-spotlight-item" [^>]*data-spotlight-report-id="([^"]+)"[^>]*>.*?</a>',
        lambda match: match.group() if match[1] in visible else "", archive, flags=re.S)
    archive = re.sub(r'<(?:link|script)\b[^>]*(?:archive-private-library|archive-report-admin)[^>]*>(?:</script>)?',
                     "", archive)
    archive = re.sub(r'<button [^>]*data-category-filter="Private"[^>]*>.*?</button>', "", archive, flags=re.S)
    archive = re.sub(r'(<p id="archiveResultCount">총 )\d+', rf'\g<1>{count}', archive)
    for field, totals in (("category", categories), ("tag", tags)):
        def update(match):
            total = totals[html.unescape(match[1])]
            return re.sub(r'<b>\d+</b>', f'<b>{total}</b>', match.group()) if total else ""
        archive = re.sub(fr'<button [^>]*data-{field}-filter="([^"]+)"[^>]*>.*?</button>',
                         update, archive, flags=re.S)
    archive = re.sub(r'(<body\b[^>]*>)', lambda m: m[1] + LINK_BAR, archive, count=1)
    return archive, catalog, links


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(data, encoding="utf-8")


def save_json(path, obj):
    write(path, json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n")


def output_relative(relative):
    if relative.parts[0] == "reports":
        return Path("read", *relative.parts[1:])
    return relative


def referenced(root, page, text):
    for match in REFERENCE.finditer(text):
        raw = match[1]
        if len(raw) > 420 or raw.startswith(("data:", "//", "mailto:", "javascript:")):
            continue
        for origin in OLD_ROOTS:
            if raw.startswith(origin):
                raw = "/" + raw[len(origin):]
                break
        if "://" in raw:
            continue
        ref = re.sub(r"^/(?:reportmode|reporthub)/", "/", unquote(html.unescape(raw)))
        target = (root / ref.lstrip("/") if ref.startswith("/") else page.parent / ref).resolve()
        if root not in target.parents or not target.is_file():
            continue
        relative = target.relative_to(root)
        if relative.parts[0] not in ("reports", "assets"):
            continue
        ext = target.suffix.lower()
        if ext in MEDIA or ext in DOCUMENTS or target.name in PUBLIC_UI or ext == ".css":
            yield target


def import_reports(root, destination, hidden):
    archive_file = root / "archive/index.html"
    archive, catalog, links = build_archive(archive_file.read_text(encoding="utf-8"), hidden)
    destination.mkdir(parents=True, exist_ok=True)
    files = set(referenced(root, archive_file, archive))
    for item in (root / "assets").glob("*"):
        if item.is_file() and (item.name in PUBLIC_UI or item.name.startswith("favicon")
                             or item.name.startswith("report-hub-logo") or item.name == "apple-touch-icon.png"):
            files.add(item)
    archive = rewrite(archive).replace("../assets/", "./assets/").replace("../site.webmanifest", "./site.webmanifest")
    write(destination / "index.html", archive)
    save_json(destination / "catalog.json", catalog)
    if (root / "site.webmanifest").exists():
        manifest = json.loads((root / "site.webmanifest").read_text(encoding="utf-8"))
        manifest["start_url"] = "./"
        save_json(destination / "site.webmanifest", manifest)

    for link in links:
        page = root / link
        if page.is_dir():
            page /= "index.html"
        body = page.read_text(encoding="utf-8")
        files.update(referenced(root, page, body))
        # Galleries and slide shows construct some image paths at run time.
        media = page.parent / "assets"
        if page.parent == root / "reports":
            media /= page.stem
        if media.is_dir():
            files.update(p for p in media.rglob("*") if p.suffix.lower() in MEDIA and p.is_file())
        transcript = "sources/AI_Job_Strategy_Summary_Transcript_v2.md"
        if transcript in body and not (page.parent / transcript).exists():
            body = body.replace('href="' + transcript + '"', 'aria-disabled="true" title="원본 전사 파일 미제공"')
        body = rewrite(body).replace('data-has-previous="true"', 'data-has-previous="false"')
        body = re.sub(r'<a class="brand" [^>]*>', logo_home, body)
        body = body.replace('<div class="brand"><a href="/lounge/reports/">REPORT HUB</a>',
                            '<div class="brand"><a href="/" aria-label="AI 빌더스랩 홈">REPORT HUB</a>')
        local_url = PUBLIC + "read/" + link.removeprefix("reports/").removesuffix("index.html")
        body = re.sub(r'<link rel="canonical" href="[^"]*"', f'<link rel="canonical" href="{local_url}"', body)
        if "260817-ai-builders-lab-first-cohort-textbook" in link:
            body = re.sub(r'<div class="nav-links" aria-label="회차 선택">.*?</div>',
                          '<div class="nav-links"><a href="/lounge/cohorts/1/cohort1.html">1기 커리큘럼</a></div>',
                          body, flags=re.S)
        # Some published reports embed their downloads in the article itself.
        payload = re.search(r'id="(?:[\w-]+-)?download-payloads" type="application/json">(.*?)</script>', body, re.S)
        if payload:
            for name, asset in json.loads(payload[1]).items():
                if name in {"report-a4.pdf", "report.pptx"}:
                    target = destination / output_relative(page.relative_to(root)).parent / name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(base64.b64decode(asset["base64"]))
        body = body.replace("</body>", LINK_BAR + "</body>")
        write(destination / output_relative(page.relative_to(root)), body)

    for source in sorted(files):
        relative = source.relative_to(root)
        if any(part in hidden or part in {"admin", "private", "drafts", "versions"} for part in relative.parts):
            continue
        target = destination / output_relative(relative)
        if source.name in PUBLIC_UI:
            code = rewrite(source.read_text(encoding="utf-8"))
            if source.name == "report-hub-brand.js":
                code = code.replace('var HOME = "' + PUBLIC + '";', 'var HOME = new URL("/lounge/reports/", location.origin).href;')
                # Only the logo renderer changes destination. Text links still use HOME.
                code = re.sub(r'(function setLink\(link\) \{[^{}]*?)link\.href = HOME;\s*'
                              r'link\.setAttribute\("aria-label", "[^"]*"\);',
                              rf'\1link.setAttribute("href", "/");' + '\n'
                              '    link.removeAttribute("target");\n'
                              f'    link.setAttribute("aria-label", "{LOGO_LABEL}");', code)
            if source.name == "archive-comment-explorer.js":
                code = code.replace("var reports = reportMap();",
                                    "var reports = reportMap();\n"
                                    "        comments = comments.filter(function(item) { return !!reports[item.report_id]; });")
            write(target, code)
        elif source.name != "view-counts.json":
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
    # Preserve current editions' public version notes without publishing past snapshots.
    current = {row["id"]: row["url"] for row in catalog}
    history = []
    manifest = root / "versions/manifest.json"
    if manifest.exists():
        for record in json.loads(manifest.read_text(encoding="utf-8")).get("reports", []):
            if record["id"] in current:
                fields = ("id", "title", "currentVersion", "updatedAt", "changeSummary", "status", "contentReview")
                history.append({key: record[key] for key in fields if key in record})
    save_json(destination / "versions/manifest.json", {"reports": history})
    counts_file = root / "reports/view-counts.json"
    counts = json.loads(counts_file.read_text(encoding="utf-8")) if counts_file.exists() else {}
    save_json(destination / "read/view-counts.json", {r["id"]: counts.get(r["id"], 0) for r in catalog})
    print(f'공개 리포트 {len(catalog)}건을 {destination}에 생성했습니다.')


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--exclude-file", type=Path, required=True)
    args = parser.parse_args()
    exclusions = args.exclude_file.read_text(encoding="utf-8").splitlines()
    import_reports(args.source.resolve(), args.output, set(exclusions))
