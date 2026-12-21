"""Stage the published textbooks and builderslab-curriculum for /lounge/learn/."""

import argparse
import json
import re
import shutil
import tarfile
import unicodedata
from pathlib import Path


HUB = Path(__file__).resolve().parents[1] / ".work/hub"
DEPLOY = Path.home() / "Projects/01 AI 빌더스랩/AI 빌더스 교육 Program 제작/.deploy"
LEARN = "/lounge/learn"
BACK = '<a href="/lounge/#resources">← 라운지</a>'
KIT = "textbooks/exports/homepage-student-kit.zip"


def public_files(deploy, course):
    for source, section in (
        (course, "course"),
        (deploy / "textbooks", "textbooks"),
        (deploy / "assets/materials", "assets/materials"),
    ):
        if section == "course":
            # Only the published pages, accompanying data and student assets.
            paths = [p for p in source.iterdir() if p.suffix in {".html", ".js", ".css", ".json"}]
            paths.extend((source / "assets").rglob("*"))
        else:
            paths = source.rglob("*")
        for path in sorted(paths):
            relative = path.relative_to(source)
            if not path.is_file() or any(name.startswith(".") for name in relative.parts):
                continue
            name = unicodedata.normalize("NFC", f"{section}/{relative.as_posix()}")
            if name.startswith(KIT + ".part"):
                continue
            if name.endswith(".mjs"):
                # Use the same JS content type as the rest of the static site.
                name = name[:-4] + ".js"
            yield path, name


def localize(text, name):
    text = text.replace("https://aihubos.github.io/builderslab-curriculum/",
                        f"https://aibuilderslab.kr{LEARN}/course/")
    text = text.replace(".mjs", ".js")
    text = text.replace("https://jeremy.ai-hub-os.com/textbooks/", f"{LEARN}/textbooks/")
    if name.startswith("textbooks/"):
        text = text.replace("/assets/materials/", f"{LEARN}/assets/materials/")
    if name.endswith("/namecard.js"):
        # Keep the reward requirements. Card generation is restricted to teachers
        # on the original service, so the public page never collects a photo.
        return """import {canIssueCard} from './namecard-rules.js';
export function mountNamecard(main,profile,onLobby) {
  const eligible=canIssueCard(profile);
  main.innerHTML=`<section class="namecard-page">
    <p class="eyebrow">BUILDER REWARD</p><h1>나의 빌더 네임카드</h1>
    <div class="namecard-conditions">
      <strong>${eligible?'발급 조건을 달성했습니다':'아직 도전이 남아 있어요'}</strong>
      <p>빌더 1,000 XP · 현재 ${Number(profile.xp)} XP<br>
      에이전트 실습 · ${profile.completed.includes('agent')?'완료':'도전 중'}</p>
    </div>
    <p>네임카드는 강사가 발급합니다. 두 조건을 달성하면 수업 시간에 이 화면을 보여 주세요.</p>
    <button type="button" id="card-back">← 로비로 돌아가기</button>
  </section>`;
  main.querySelector('#card-back').addEventListener('click',onLobby);
}
"""
    if not name.endswith(".html"):
        return text
    # Only site-level wordmarks link home. Leave in-lesson branding alone.
    def link_logo(section):
        return re.sub(
            r'<a class="(brand(?: pixel-brand)?)" href="[^"]*"(?: aria-label="[^"]*")?>'
            r'(?=<img [^>]*builders(?:-lab)?-logo\.png"|AI BUILDERS LAB<)',
            r'<a class="\1" href="/" aria-label="AI 빌더스랩 홈">',
            section.group(),
        )

    text = re.sub(r'<(header|footer)\b[^>]*>.*?</\1>', link_logo, text, flags=re.S)
    # Keep the classroom page layout and use the existing desktop and mobile menus.
    for menu in ("주요 메뉴", "모바일 메뉴", "게임 메뉴"):
        nav = f'<nav aria-label="{menu}">'
        text = text.replace(nav, nav + BACK, 1)
    if name.startswith("textbooks/"):
        text = text.replace('<a href="/">홈페이지</a>', BACK)
    if name == "textbooks/games/builders-league/briefing.html":
        text = text.replace("</header>", BACK + "</header>", 1)
    return text


def copy_material(source, target, name):
    target.parent.mkdir(parents=True, exist_ok=True)
    if name == KIT and source.with_suffix(".zip.part1").exists():
        # The old hosting service rebuilds this split download server-side.
        parts = json.loads(source.read_text(encoding="utf-8"))["parts"]
        with target.open("wb") as output:
            for part in parts:
                with (source.parent / part).open("rb") as chunk:
                    shutil.copyfileobj(chunk, output)
    elif source.suffix in {".html", ".js", ".mjs", ".css", ".json"} and not re.search(
        r"^course/assets/practice/|^textbooks/courses/homepage/(starter|example)/", name
    ):
        target.write_text(localize(source.read_text(encoding="utf-8"), name), encoding="utf-8")
    else:
        shutil.copyfile(source, target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--deploy-source", type=Path, default=DEPLOY)
    parser.add_argument("--course-source", type=Path, default=HUB / "class-src")
    parser.add_argument("--output", type=Path, default=HUB / "learn")
    parser.add_argument("--tar", type=Path, default=HUB / "learn.tar")
    args = parser.parse_args()
    args.tar.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with tarfile.open(args.tar, mode="w", format=tarfile.PAX_FORMAT) as archive:
        for source, name in public_files(args.deploy_source, args.course_source):
            target = args.output / name
            copy_material(source, target, name)
            archive.add(target, arcname=name, recursive=False)
            count += 1
    print(f"교재와 실습 자료 {count}개를 {args.tar}에 저장했습니다.")


if __name__ == "__main__":
    main()
