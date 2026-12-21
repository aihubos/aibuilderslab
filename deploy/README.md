# 빌더 결과물 쇼케이스 적용

이 문서는 제안된 서버 설정입니다. 저장소에 기존 `nginx.conf`, `docker-compose.yml`, `deploy.sh`는 없습니다. 운영 중인 `/opt/aibuilderslab/nginx.conf`와 웹 컨테이너 마운트에 아래 내용을 직접 넣습니다.

쇼케이스 API와 업로드는 `/opt/aibuilderslab/public` 안에 두면 안 됩니다. `deploy.sh`의 `rsync -a --delete`가 그 디렉터리를 지웁니다.

정적 페이지는 `lounge/showcase/`와 `lounge/samples/`입니다. 라운지 본문(`/lounge/`)은 계속 `noindex,nofollow`이고, 쇼케이스와 샘플 영상 페이지는 `index,follow`입니다.

## 1. 디렉터리와 관리 토큰

토큰 파일은 저장소에 넣지 않습니다.

```bash
sudo install -d -o 1000 -g 1000 -m 750 /opt/aibl-showcase/data
sudo install -d -o 1000 -g 1000 -m 751 /opt/aibl-showcase/uploads
sudo install -d -o 1000 -g 1000 -m 755 /opt/aibl-showcase/media/samples
sudo install -d -o 1000 -g 1000 -m 700 /opt/aibl-showcase/secrets
sudo install -d -o root -g root -m 750 /opt/backups/aibl-showcase
umask 077
openssl rand -base64 32 | sudo tee /opt/aibl-showcase/secrets/admin-token >/dev/null
sudo chown 1000:1000 /opt/aibl-showcase/secrets/admin-token
sudo chmod 600 /opt/aibl-showcase/secrets/admin-token
```

업로드 디렉터리는 751입니다. nginx는 다른 사용자로 실행되므로 디렉터리를 통과할 실행 권한이 필요합니다. 750이면 이미지와 첨부 주소가 403이 됩니다. 이미 만든 디렉터리는 `sudo chmod 751 /opt/aibl-showcase/uploads`로 고칩니다. 데이터베이스 디렉터리는 nginx가 읽지 않으므로 750을 유지합니다.

관리 화면은 `https://aibuilderslab.kr/lounge/showcase/?admin` 입니다. 토큰은 페이지 입력칸에 넣고, 요청 헤더 `X-Admin-Token`으로만 전송합니다. URL에 붙이지 않습니다.

Turnstile을 쓰려면 컨테이너 환경변수 `TURNSTILE_SITE_KEY`와 `TURNSTILE_SECRET_KEY`만 넣습니다. 둘 다 비어 있으면 확인 단계는 꺼집니다.

## 2. API 컨테이너

코드가 `/opt/aibuilderslab/src`에 들어온 뒤:

```bash
cd /opt/aibuilderslab/src
sudo docker compose -p aibl-showcase -f deploy/docker-compose.showcase.yml build
sudo docker compose -p aibl-showcase -f deploy/docker-compose.showcase.yml up -d
sudo docker compose -p aibl-showcase -f deploy/docker-compose.showcase.yml ps
curl -fsS http://127.0.0.1:4332/health
```

compose는 반드시 `-p aibl-showcase`로 실행합니다. 파일 위치의 기본 프로젝트 이름은 `deploy`라서 blogos의 compose 프로젝트와 충돌합니다.

서비스 이름과 컨테이너 이름은 `aibl-showcase-api`입니다. `aibuilderslab_default` 네트워크에만 붙고, 공개 포트는 없습니다. 디버그는 `127.0.0.1:4332`입니다. 루트 파일시스템은 읽기 전용이고, 데이터는 `/opt/aibl-showcase/data/showcase.db`, 업로드는 `/opt/aibl-showcase/uploads/`입니다. 메모리 256MB, CPU 0.5입니다.

## 3. 웹 컨테이너 마운트

`aibuilderslab-web`에 읽기 전용 마운트를 추가합니다. 기존 public, nginx.conf 마운트는 유지합니다.

```yaml
- /opt/aibl-showcase/uploads:/var/showcase/uploads:ro
- /opt/aibl-showcase/media/samples:/var/showcase/media/samples:ro
```

마운트를 바꾼 뒤에는 웹 컨테이너를 다시 만듭니다. `nginx -t`가 성공한 다음에만 reload 또는 recreate 합니다.

## 4. nginx

`/opt/aibuilderslab/nginx.conf`를 먼저 복사해 둡니다.

```bash
sudo cp -a /opt/aibuilderslab/nginx.conf /opt/aibuilderslab/nginx.conf.bak-showcase
```

`deploy/nginx/showcase-locations.conf`의 `location` 블록만 기존 `server { }` 안에 붙여 넣습니다. 파일 전체를 교체하지 않습니다. `{16}`이 들어 있는 정규식은 작은따옴표로 감싸야 합니다. 따옴표가 없으면 `nginx -t`가 중괄호를 블록으로 읽습니다. 확인 후 컨테이너 설정 파일을 다시 읽힙니다.

```bash
sudo docker exec aibuilderslab-web nginx -t
sudo docker exec aibuilderslab-web nginx -s reload
```

적용되는 제한:

- `/lounge/api/`는 API로 프록시하고 `client_max_body_size 25m`입니다. `CF-Connecting-IP`를 그대로 넘깁니다.
- `/lounge/uploads/`는 업로드 디스크의 별칭입니다. `nosniff`, `Content-Security-Policy: default-src 'none'`, `X-Robots-Tag: noindex`를 붙입니다. 이미지가 아닌 파일은 `Content-Disposition: attachment`입니다.
- `/lounge/media/samples/`는 샘플 mp4 별칭이고 `expires 30d`입니다. Range 요청은 nginx 기본 동작으로 동작합니다.

## 5. 정적 파일

소유자가 배포를 승인한 뒤에만 기존 배포 스크립트를 실행합니다. 이 변경만으로 자동 배포하지 않습니다.

```bash
sudo /opt/aibuilderslab/deploy.sh
```

`lounge/showcase/`, `lounge/samples/`, 포스터 webp가 `public/`로 복사됩니다. 업로드 디렉터리는 rsync 대상이 아닙니다. 샘플 영상만 바꿀 때는 이 정적 배포로 충분합니다. API 컨테이너를 다시 만들지 않습니다.

## 6. 샘플 영상

원본 mp4는 저장소에 없습니다. 원본 폴더 구조(`01_숏드라마_캐릭터/`, `02_매장홍보_실사합성/`, `03_당근홍보_더미광고/`, `thumbs/`)를 서버에 둔 다음:

```bash
sudo bash /opt/aibuilderslab/src/scripts/prepare-samples.sh \
  /path/to/original-samples \
  /opt/aibl-showcase/media/samples
sudo chown -R 1000:1000 /opt/aibl-showcase/media
```

스크립트는 ffmpeg로 CRF 26, maxrate 2.5M, AAC 96k, `+faststart`, 720x1280으로 다시 인코딩해 `samples.json`의 ASCII 슬러그 파일명으로 저장합니다. 포스터는 이미 `lounge/showcase/posters/`에 있습니다. 포스터를 다시 만들 때는 같은 명령 끝에 `--posters`를 붙입니다.

당근 홍보 6개 카드에는 `샘플용 가상 광고` 배지가 표시됩니다.

## 7. 매일 백업

호스트에 `sqlite3`가 있으면 그 명령으로, 없으면 API 컨테이너의 `better-sqlite3` 백업으로 동작합니다. 최근 7일만 남깁니다.

```bash
sudo apt-get install -y sqlite3
sudo bash /opt/aibuilderslab/src/deploy/backup-showcase.sh
sudo crontab -e
```

cron 예:

```cron
15 3 * * * /opt/aibuilderslab/src/deploy/backup-showcase.sh >> /var/log/aibl-showcase-backup.log 2>&1
```

## 8. 동작 확인

- `https://aibuilderslab.kr/lounge/showcase/` 빈 목록
- 테스트 항목 1개 등록. 수정 코드가 한 번 보이는지 확인
- 이미지, 첨부, 유튜브 임베드, 외부 링크의 `rel="ugc nofollow noopener"`
- `https://aibuilderslab.kr/lounge/samples/` 샘플 영상과 모달 재생
- `/?admin`은 경로가 아니라 `https://aibuilderslab.kr/lounge/showcase/?admin`

제한: 이미지 jpg/png/webp/gif 각 5MB, 4장. 첨부 pdf/zip/pptx/docx/xlsx/txt/md 각 20MB, 4개. 요청 합계 25MB. 전체 업로드 3GB를 넘으면 새 파일을 거절합니다. 같은 IP는 한 시간에 5번, 하루에 20번까지 등록·수정·삭제할 수 있습니다. 허니팟 칸은 `company_website`입니다.

## 9. 롤백

데이터 디렉터리는 지우지 않습니다.

```bash
sudo docker compose -p aibl-showcase -f /opt/aibuilderslab/src/deploy/docker-compose.showcase.yml down
sudo cp -a /opt/aibuilderslab/nginx.conf.bak-showcase /opt/aibuilderslab/nginx.conf
```

웹 컨테이너에서 쇼케이스 마운트 두 줄을 제거한 뒤 `nginx -t`와 reload를 다시 합니다. 정적 페이지만 되돌리려면 이전 커밋으로 `deploy.sh`를 다시 실행합니다. 업로드와 DB는 `/opt/aibl-showcase/`에 남습니다.

## 로컬 확인

Docker 없이:

```bash
cd services/showcase-api
npm ci
npm test
node src/dev-server.js
```

브라우저에서 `http://127.0.0.1:4180/lounge/showcase/`를 엽니다. 로컬 Docker는 `deploy/docker-compose.local.yml`을 사용합니다. 운영 네트워크 이름 `aibuilderslab_default`는 만들지 않습니다.

## 기수 커리큘럼 (/curriculum/) — 2026-11-29 GitHub Pages에서 이전

- 원본: 공개 저장소 `aihubos/builderslab-batch1`(1기) · `aihubos/builderslab-batch2`(2기) · `aihubos/builderslab-batch3`(3기, GitHub Pages 없음) · `aihubos/builderslab-batch4`(4기, GitHub Pages 없음). 저장소는 그대로 두고 VPS가 읽기만 합니다.
- VPS: `/opt/curriculum/curriculum-sync.sh`(이 폴더의 `curriculum-sync.sh`와 같은 파일)가 cron `2-59/5 * * * *`로 5분마다 동기화해
  `/opt/curriculum/www/batch1`, `/opt/curriculum/www/batch2`, `/opt/curriculum/www/batch3`, `/opt/curriculum/www/batch4`에 복사합니다. 복사본에서만 GitHub Pages 주소를 `https://aibuilderslab.kr/curriculum/…`로,
  "빌더스 라운지" 메뉴 링크를 `/lounge/`로 바꿉니다.
- `aibuilderslab-web` 컨테이너에 `/opt/curriculum/www:/srv/curriculum:ro`로 연결하고, nginx `location ^~ /curriculum/cohort4/`(batch4), `location ^~ /curriculum/cohort3/`(batch3), `location ^~ /curriculum/cohort2/`(batch2)와 `location ^~ /curriculum/`(batch1)로 서비스합니다.
- 수동 동기화: `/opt/curriculum/curriculum-sync.sh --full`

## 키라쨩 카드뉴스 (/kirachan/) — GitHub Pages에서 이전

공개 뷰어의 원본은 계속 `aihubos/kira-chan` `main`입니다. 카드 이미지와 날짜 HTML은 이 저장소에 넣지 않습니다. `deploy.sh`의 `rsync -a --delete`가 지우는 `/opt/aibuilderslab/public` 밖에 둡니다.

매일 발행은 지금과 같습니다. 새 `YYYY-MM-DD/`, `YYYY-MM-DD/economy/`, `assets/YYYY-MM-DD/`를 `aihubos/kira-chan` `main`에 `git push` 하면 됩니다. `aibuilderslab`로 푸시하지 않습니다. 생성된 HTML에 GitHub Pages용 리다이렉트 태그를 넣지 않습니다. `main`은 실제 뷰어로 남고, VPS가 그 트리를 읽습니다.

`aihubos.github.io`로 프록시하지 않습니다. 예전 주소는 나중에 이 주소로 리다이렉트하므로, 프록시를 걸면 서로 오갑니다.

### 1. 동기화

호스트에 `git`, `rsync`, `perl`, `flock`이 있어야 합니다. 첫 실행은 저장소 전체를 shallow clone 합니다(이미지 포함, 수백 MB).

```bash
sudo install -d -m 755 /opt/kirachan
sudo cp /opt/aibuilderslab/src/deploy/kirachan-sync.sh /opt/kirachan/kirachan-sync.sh
sudo chmod 755 /opt/kirachan/kirachan-sync.sh
sudo /opt/kirachan/kirachan-sync.sh --full
```

복사본만 `https://aihubos.github.io/kira-chan`을 `https://aibuilderslab.kr/kirachan`으로 바꿉니다. `../assets/`, `../../assets/`, `reader.css`, `card-frame.css` 같은 상대 경로는 그대로입니다. 서빙 디렉터리는 `/opt/kirachan/www`입니다.

스크립트를 고친 뒤에는 이 복사 명령을 다시 실행하고 `--full`을 한 번 돌립니다. 커밋이 같으면 일반 실행은 파일을 다시 쓰지 않습니다.

### 2. 웹 컨테이너 마운트

`aibuilderslab-web`의 기존 public, nginx.conf 마운트는 유지하고 아래 한 줄을 추가합니다.

```yaml
- /opt/kirachan/www:/srv/kirachan:ro
```

마운트는 reload로 적용되지 않습니다. 컨테이너를 다시 만든 뒤 `nginx -t`가 성공한 다음에만 reload 합니다.

### 3. nginx

`/opt/aibuilderslab/nginx.conf`를 먼저 복사해 둡니다.

```bash
sudo cp -a /opt/aibuilderslab/nginx.conf /opt/aibuilderslab/nginx.conf.bak-kirachan
```

`deploy/nginx/kirachan-locations.conf`의 `location` 블록만 기존 `server { }` 안에 붙여 넣습니다. 파일 전체를 교체하지 않습니다. `/curriculum/`과 같이 `location ^~` 라서 본 사이트의 `try_files`로 떨어지지 않습니다.

```bash
sudo docker exec aibuilderslab-web nginx -t
sudo docker exec aibuilderslab-web nginx -s reload
```

### 4. cron

커리큘럼 동기화(`2-59/5`)와 분이 겹치지 않게 5분마다 돌립니다. 아침 발행 push 이후 다음 회차에 반영됩니다.

```bash
sudo crontab -e
```

```cron
4-59/5 * * * * /opt/kirachan/kirachan-sync.sh >> /var/log/kirachan-sync.log 2>&1
```

수동으로 바로 반영할 때는 `/opt/kirachan/kirachan-sync.sh --full` 입니다.

### 5. 확인

- `https://aibuilderslab.kr/kirachan/` 홈이 한국시간 오늘 경제판·AI판을 찾는다. 그 날짜 폴더가 없으면 준비 중으로 보이고, 이것은 지금 GitHub Pages와 같습니다.
- `https://aibuilderslab.kr/kirachan/2026-09-25/` AI 10장, `https://aibuilderslab.kr/kirachan/2026-09-25/economy/` 경제 10장
- 표지 PNG가 `/kirachan/assets/2026-09-25/` 아래에서 200
- `https://aibuilderslab.kr/kirachan` 은 `/kirachan/` 로 이동합니다
- 응답의 `server` 뒤 nginx 본문이 카드 HTML이어야 합니다. GitHub Pages로 프록시된 응답이면 안 됩니다

Cloudflare가 `/kirachan` 404를 저장해 두었다면 Caching에서 그 경로만 purge 합니다. 확인 시점의 응답은 `cf-cache-status: DYNAMIC` 이었습니다.

### 6. 예전 주소

`https://aihubos.github.io/kira-chan/` 리다이렉트는 별도 저장소 PR입니다. `/kirachan/`이 위 주소들로 실제로 열린 뒤에만 적용합니다. 그 PR을 먼저 합쳐도 GitHub Pages 소스가 `main`인 동안에는 옛 사이트가 바뀌지 않습니다. 적용 순서는 그 PR에 적혀 있습니다.

### 롤백

```bash
sudo cp -a /opt/aibuilderslab/nginx.conf.bak-kirachan /opt/aibuilderslab/nginx.conf
sudo docker exec aibuilderslab-web nginx -t
sudo docker exec aibuilderslab-web nginx -s reload
```

웹 컨테이너에서 `/opt/kirachan/www` 마운트 한 줄을 뺍니다. `/opt/kirachan` 데이터는 지우지 않아도 됩니다. cron 한 줄을 빼면 동기화가 멈춥니다.

## 메인 방문자 수

한국 표준시로 같은 브라우저는 하루 한 번만 집계합니다. 총 방문자는 집계를 시작한 날부터 일별 방문자 수를 합한 값입니다. 이전의 브라우저별 방문 기록은 합산하지 않습니다. 브라우저 저장소를 사용할 수 없으면 수치만 보여 줍니다.

`GET /api/home-visits`는 서버 날짜와 집계 수치를 반환합니다. 메인을 열면 그 날짜의 임의 식별자를 같은 주소로 보냅니다. 자정이 지난 뒤 도착한 전날 요청은 집계하지 않고 새 날짜를 반환합니다. 서버는 지난 날짜의 식별자를 정리하고 일별 합계만 보존합니다. SQLite 파일은 정적 배포 경로 밖인 `/opt/aibl-home-visits/data`에 둡니다.

```sh
cd /opt/aibuilderslab
sudo install -d -m 700 -o 1000 -g 1000 /opt/aibl-home-visits/data
sudo docker compose -p aibl-visitors -f src/deploy/docker-compose.visits.yml up -d --build
```

처음 배포할 때는 `nginx.conf`와 기존 메인을 백업한 후 `deploy/nginx/visits-location.conf` 내용을 메인 도메인의 server 블록에 한 번만 추가합니다. 기존 파일에 직접 써서 컨테이너의 마운트를 유지합니다. `docker exec aibuilderslab-web nginx -t`가 성공하면 `docker exec aibuilderslab-web nginx -s reload`를 실행합니다. 읽기 요청으로 연결을 확인한 뒤 정적 파일을 배포합니다. 복구 시 기존 메인과 nginx 설정을 되돌리고 집계 데이터 디렉터리는 보존합니다.
