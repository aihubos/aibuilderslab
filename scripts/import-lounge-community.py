"""Copy the published Builders Lounge client. No database or account export."""
import re
import shutil
import argparse
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("client", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=False)
for item in args.client.iterdir():
    if item.name in {"assets", "home", "lookbook-source"}:
        shutil.copytree(item, args.output / item.name, ignore=shutil.ignore_patterns(".*"))
    elif item.is_file() and item.suffix in {".js", ".css", ".json", ".html", ".md"}:
        shutil.copy2(item, args.output / item.name)

for file in args.output.iterdir():
    if file.suffix not in {".js", ".html"}:
        continue
    s = file.read_text()
    s = s.replace('https://lounge.ai-hub-os.com/', 'https://aibuilderslab.kr/lounge/community/')
    s = s.replace("https://aihubos.github.io/builders-lounge/", "/lounge/community/")
    s = s.replace("https://aihubos.github.io/reportmode/archive/", "/lounge/reports/")
    s = s.replace("https://aihubos.github.io/builderslab-curriculum/", "/lounge/learn/course/")
    s = s.replace("https://jeremy.ai-hub-os.com/textbooks/", "/lounge/learn/textbooks/")
    s = s.replace("https://jeremy.ai-hub-os.com/assets/materials/", "/lounge/learn/assets/materials/")
    s = s.replace('href="/curriculum/"', 'href="/class/"').replace('1기 신청', '수강 신청')
    s = s.replace('"/curriculum/', '"/lounge/cohorts/1/').replace('레포트 허브','리포트')
    if file.name == "index.html":
        s = re.sub(r' +<link rel="preconnect".*?\n', '', s)
        s = s.replace('href="#home" aria-label="Builders Lounge 홈"', 'href="/" aria-label="AI 빌더스랩 홈"')
        s = s.replace('src="assets/builders-lounge-logo.webp"', 'src="/assets/ai-builders-lab-logo-transparent-576.webp"')
        s = s.replace('alt="Builders Lounge"', 'alt="AI Builders Lab"')
        s = s.replace('</head>', '<link rel="stylesheet" href="/lounge/community-violet.css?v=20261221-1">\n  </head>')
    if file.name == "app.js":
        s = re.sub(r'const API = window.location.port[^;]+;', 'const API = "/lounge/services";', s)
        s = s.replace('https://builders-lounge-calendar.report-request-board.workers.dev/calendar', '/lounge/meetings')
        s = s.replace('if (name === "home") return renderLibraryHome();','if (name === "home") return renderBoard();')
        s = s.replace('const CATEGORIES = { ai_question:', 'const CATEGORIES = { report_opinion: "리포트 의견", ai_question:')
        s = s.replace('window.location.replace(COHORT1.full)', 'window.location.replace("/class/")')
    if file.name == "membership.js":
        s = s.replace("innerHTML=Object.entries(labels)", """innerHTML='<a href="/lounge/"><span>라운지 홈</span></a><a href="/lounge/#resources"><span>수업 자료</span></a>'+Object.entries(labels)""")
        s = s.replace('<a href="/class/" data-nav="classes"><span>수강 신청</span></a>', '<a href="/lounge/reports/"><span>리포트</span></a><a href="/lounge/#showcase"><span>작품</span></a>')
        s = s.replace('<a href="/lounge/reports/" target="_blank" rel="noopener noreferrer"><span>리포트</span></a>', '<a href="/class/"><span>수강 신청</span></a>')
    file.write_text(s)

for guide in (args.output / "assets/prompts").glob("*/index.html"):
    guide.write_text(guide.read_text().replace(
        '<a class="brand" href="#top">', '<a class="brand" href="/" aria-label="AI 빌더스랩 홈">'))
