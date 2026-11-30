import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const deployDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(deployDir, "..");
const script = path.join(deployDir, "kirachan-sync.sh");
const nginx = path.join(deployDir, "nginx/kirachan-locations.conf");

test("kirachan sync stays outside the public rsync tree and does not proxy GitHub Pages", () => {
  const sync = readFileSync(script, "utf8");
  const locations = readFileSync(nginx, "utf8");
  const guide = readFileSync(path.join(deployDir, "README.md"), "utf8");

  assert.match(sync, /KIRACHAN_BASE:-\/opt\/kirachan/);
  assert.match(sync, /https:\/\/github\.com\/aihubos\/kira-chan\.git/);
  assert.match(sync, /refusing to sync kirachan into \/opt\/aibuilderslab/);
  assert.match(sync, /rsync -a --delete --delay-updates "\$stage\/" "\$dest\/"/);
  assert.match(sync, /s\{https:\/\/aihubos\\.github\\.io\/kira-chan\}\{https:\/\/aibuilderslab\.kr\/kirachan\}g/);
  assert.doesNotMatch(sync, /proxy_pass/);
  assert.match(sync, /outside \/opt\/aibuilderslab\/public/);

  assert.match(locations, /location = \/kirachan \{/);
  assert.match(locations, /absolute_redirect off;/);
  assert.match(locations, /return 301 \/kirachan\/;/);
  assert.match(locations, /location \^~ \/kirachan\/ \{/);
  assert.match(locations, /alias \/srv\/kirachan\/;/);
  assert.match(locations, /index index\.html;/);
  assert.match(locations, /autoindex off;/);
  assert.match(locations, /expires 5m;/);
  assert.doesNotMatch(locations, /proxy_pass/);
  assert.match(locations, /Do not proxy this location/);

  assert.match(guide, /\/opt\/kirachan\/www/);
  assert.match(guide, /deploy\.sh/);
  assert.match(guide, /rsync -a --delete/);
  assert.match(guide, /aihubos\/kira-chan/);
  assert.match(guide, /4-59\/5 \* \* \* \*/);
  assert.match(guide, /\/srv\/kirachan:ro/);
  assert.match(guide, /프록시하지 않습니다/);
});

test("kirachan sync publishes a date tree and rewrites only the GitHub Pages origin", () => {
  const work = mkdtempSync(path.join(tmpdir(), "kirachan-sync-"));
  const source = path.join(work, "source");
  const base = path.join(work, "opt");
  try {
    mkdirSync(path.join(source, "2026-09-25/economy"), { recursive: true });
    mkdirSync(path.join(source, "assets/2026-09-25/economy"), { recursive: true });
    writeFileSync(path.join(source, "index.html"), "<html><body>home assets/2026-09-25/</body></html>\n");
    writeFileSync(
      path.join(source, "2026-09-25/index.html"),
      "<html><head><meta property=\"og:url\" content=\"https://aihubos.github.io/kira-chan/2026-09-25/\"></head><img src=\"../assets/2026-09-25/card.png\"></html>\n",
    );
    writeFileSync(
      path.join(source, "2026-09-25/economy/index.html"),
      "<html><meta property=\"og:image\" content=\"https://aihubos.github.io/kira-chan/assets/2026-09-25/economy/card.png\"><img src=\"../../assets/2026-09-25/economy/card.png\"></html>\n",
    );
    writeFileSync(path.join(source, "assets/2026-09-25/card.png"), "png-ai");
    writeFileSync(path.join(source, "assets/2026-09-25/economy/card.png"), "png-eco");
    writeFileSync(path.join(source, "reader.css"), "body{height:100dvh}\n");
    execFileSync("git", ["init", "-b", "main"], { cwd: source });
    execFileSync("git", ["add", "."], { cwd: source });
    execFileSync("git", ["-c", "user.email=kirachan@example.com", "-c", "user.name=kirachan", "commit", "-m", "fixture"], {
      cwd: source,
    });

    const env = { ...process.env, KIRACHAN_BASE: base, KIRACHAN_REPO: source };
    execFileSync(script, ["--full"], { env });

    const www = path.join(base, "www");
    const ai = readFileSync(path.join(www, "2026-09-25/index.html"), "utf8");
    const economy = readFileSync(path.join(www, "2026-09-25/economy/index.html"), "utf8");
    assert.match(ai, /https:\/\/aibuilderslab\.kr\/kirachan\/2026-09-25\//);
    assert.doesNotMatch(ai, /github\.io/);
    assert.match(ai, /\.\.\/assets\/2026-09-25\/card\.png/);
    assert.match(economy, /https:\/\/aibuilderslab\.kr\/kirachan\/assets\/2026-09-25\/economy\/card\.png/);
    assert.match(economy, /\.\.\/\.\.\/assets\/2026-09-25\/economy\/card\.png/);
    assert.equal(readFileSync(path.join(www, "assets/2026-09-25/card.png"), "utf8"), "png-ai");
    assert.equal(readFileSync(path.join(www, "assets/2026-09-25/economy/card.png"), "utf8"), "png-eco");
    assert.match(readFileSync(path.join(www, "index.html"), "utf8"), /assets\/2026-09-25\//);
    assert.match(readFileSync(path.join(www, "reader.css"), "utf8"), /100dvh/);
    assert.equal(readFileSync(path.join(base, "state/kira-chan.commit"), "utf8").trim().length, 40);

    const logBefore = readFileSync(path.join(base, "logs/sync.log"), "utf8");
    execFileSync(script, [], { env });
    assert.equal(readFileSync(path.join(base, "logs/sync.log"), "utf8"), logBefore);

    assert.throws(() =>
      execFileSync(script, [], {
        env: { ...env, KIRACHAN_BASE: "/opt/aibuilderslab/public/kirachan" },
        stdio: ["ignore", "pipe", "pipe"],
      }),
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("npm test runs the kirachan contract", () => {
  assert.match(readFileSync(path.join(root, "package.json"), "utf8"), /node --test deploy\/kirachan-contract\.test\.mjs/);
});
