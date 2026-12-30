"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Module = require("node:module");
const { after, before, test } = require("node:test");

const originalLoad = Module._load;
const originalTmpDir = process.env.TMPDIR;
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "david-media-test-"));
const calls = [];
let media;

before(() => {
  process.env.TMPDIR = tempRoot;
  Module._load = function (request, parent, isMain) {
    if (request === "fs-extra") {
      return Object.assign({}, fs, {
        ensureDirSync(dir) { fs.mkdirSync(dir, { recursive: true }); },
        removeSync(file) { fs.rmSync(file, { recursive: true, force: true }); }
      });
    }
    if (request === "youtube-dl-exec") {
      return async (url, options) => {
        calls.push({ url, options });
        if (options.output) {
          const extension = options.audio ? "mp3" : "mp4";
          const output = options.output.replace(/%\([^)]+\)s/, extension);
          fs.writeFileSync(output, "test media");
        }
        return {};
      };
    }
    if (request === "ffmpeg-static") return "/mock/ffmpeg";
    return originalLoad.call(this, request, parent, isMain);
  };
  media = require("../src/utils/mediaDownloader");
});

after(() => {
  Module._load = originalLoad;
  if (originalTmpDir === undefined) delete process.env.TMPDIR;
  else process.env.TMPDIR = originalTmpDir;
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

test("uses bounded MP4 formats, FFmpeg, and the source page as referer", async () => {
  const pageUrl = "https://www.xvideos.com/video-test";
  const referer = `${pageUrl}/`;

  await media.run(pageUrl, { maxHeight: 360, referer });

  const { url, options } = calls.at(-1);
  assert.equal(url, pageUrl);
  assert.match(options.format, /height<=360/);
  assert.equal(options.mergeOutputFormat, "mp4");
  assert.equal(options.ffmpegLocation, "/mock/ffmpeg");
  assert.ok(options.addHeader.includes(`referer:${referer}`));
  assert.equal(options.noCheckCertificates, undefined);
});

test("uses audio extraction options for song downloads", async () => {
  await media.run("https://soundcloud.com/demo/track", { audio: true });

  const { options } = calls.at(-1);
  assert.equal(options.format, "bestaudio/best");
  assert.equal(options.extractAudio, true);
  assert.equal(options.audioFormat, "mp3");
  assert.equal(options.mergeOutputFormat, "mp3");
});

test("downloads a site page through yt-dlp and removes its temporary file", async () => {
  const pageUrl = "https://www.xhamster.com/videos/demo-video";
  const file = await media.download(pageUrl, { referer: pageUrl });

  assert.equal(calls.at(-1).url, pageUrl);
  assert.equal(fs.existsSync(file), true);
  assert.equal(fs.readFileSync(file, "utf8"), "test media");
  media.remove(file);
  assert.equal(fs.existsSync(file), false);
});