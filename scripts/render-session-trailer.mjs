// Authoring tool only: requires ffmpeg/ffprobe. CI consumes the checked-in media.
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifestPath = path.join(root, 'docs/session-7-trailer.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const work = await mkdtemp(path.join(tmpdir(), 'icespire-trailer-'));
const output = path.join(root, 'public/media/sessions');
await mkdir(output, { recursive: true });
const run = (command, args) => {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed:\n${result.stderr}`);
  return result.stdout;
};
const stills = manifest.shots.filter(shot => shot.image);
const inputs = stills.flatMap(shot => ['-loop', '1', '-framerate', String(manifest.fps), '-t', '5.4', '-i', shot.image]);
inputs.push('-f', 'lavfi', '-i', `color=c=0x11171d:s=${manifest.width}x${manifest.height}:r=${manifest.fps}:d=6`);
const filters = stills.map((_, index) => `[${index}:v]scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x11171d,setsar=1,settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p,fps=24[s${index}]`);
filters.push('[4:v]setsar=1,settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p,fps=24[s4]');
let current = 's0';
for (let index = 1; index <= 4; index++) {
  filters.push(`[${current}][s${index}]xfade=transition=fade:duration=0.4:offset=${index * 5},fps=${manifest.fps},settb=1/24[x${index}]`);
  current = `x${index}`;
}
const overlays = ["drawbox=x=64:y=550:w=1792:h=270:color=0x0c1219@0.84:t=fill:enable='lt(t,20)'", "drawbox=x=96:y=576:w=1728:h=2:color=0xcbb383@0.55:t=fill:enable='lt(t,20)'"];
let textIndex = 0;
async function text(value, { start, end, x = '96', y, size = 96, font = manifest.fonts.body, color = '0xe6ebee' }) {
  const file = path.join(work, `text-${textIndex++}.txt`);
  await writeFile(file, value);
  overlays.push(`drawtext=fontfile=${font}:textfile=${file}:expansion=none:fontsize=${size}:fontcolor=${color}:x=${x}:y=${y}:shadowcolor=black@0.8:shadowx=2:shadowy=2:enable='gte(t,${start})*lt(t,${end})'`);
}
for (const shot of manifest.shots) {
  if (shot.kicker) await text(shot.kicker, { ...shot, x: shot.card ? '(w-text_w)/2' : '96', y: shot.card ? 260 : 66, size: shot.card ? 64 : 62, font: manifest.fonts.display, color: '0xd8be85' });
  for (const [index, line] of shot.lines.entries()) {
    const y = shot.card ? 432 + index * 122 : shot.lines.length === 1 ? 644 : 592 + index * 104;
    await text(line, { ...shot, x: shot.card ? '(w-text_w)/2' : '96', y, size: shot.card ? 104 : 88 });
  }
  if (shot.urlLines) for (const [index, line] of shot.urlLines.entries()) await text(line, { ...shot, x: '(w-text_w)/2', y: 580 + index * 95, size: 76, color: '0xd8be85' });
}
filters.push(`[${current}]${overlays.join(',')},fade=t=in:st=0:d=0.35,fade=t=out:st=25.6:d=0.4,format=yuv420p[out]`);
const filterFile = path.join(work, 'filter.ffscript');
await writeFile(filterFile, filters.join(';\n'));
const movie = path.join(work, 'session-7.mp4');
run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-filter_complex_threads', '1', ...inputs, '-filter_complex_script', filterFile, '-map', '[out]', '-an', '-t', String(manifest.duration), '-r', String(manifest.fps), '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-threads', '2', '-movflags', '+faststart', movie]);
const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', movie]));
if (probe.streams.length !== 1 || probe.streams[0].codec_name !== 'h264' || probe.streams[0].pix_fmt !== 'yuv420p' || probe.streams[0].width !== manifest.width || probe.streams[0].height !== manifest.height || Math.abs(Number(probe.format.duration) - manifest.duration) > .05) throw new Error('Unexpected trailer codec, dimensions, streams or duration');
const movieBytes = await readFile(movie);
if (movieBytes.length > 15 * 1024 * 1024 || movieBytes.indexOf('moov') < 0 || movieBytes.indexOf('moov') > movieBytes.indexOf('mdat')) throw new Error('Trailer must stay below 15 MiB with its metadata before media data');
const frame = path.join(work, 'poster.png');
run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '1.5', '-i', movie, '-frames:v', '1', frame]);
const poster = await sharp(frame).resize(1280).webp({ quality: 85 }).toBuffer();
const stamp = seconds => {
  const ms = Math.round(seconds * 1000);
  return [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60].map(part => String(part).padStart(2, '0')).join(':') + `.${String(ms % 1000).padStart(3, '0')}`;
};
const captions = 'WEBVTT\n\n' + manifest.shots.map((shot, index) => `${index + 1}\n${stamp(shot.start)} --> ${stamp(shot.end)}\n${[shot.kicker, ...shot.lines, ...(shot.urlLines ?? [])].filter(Boolean).join('\n')}\n`).join('\n');
const assets = {};
for (const [key, extension, bytes] of [['video', 'mp4', movieBytes], ['poster', 'webp', poster], ['captions', 'vtt', Buffer.from(captions)]]) {
  const hash = createHash('sha256').update(bytes).digest('hex');
  const filename = `session-7-trailer-${hash.slice(0, 12)}.${extension}`;
  await writeFile(path.join(output, filename), bytes);
  assets[key] = { path: `/media/sessions/${filename}`, bytes: bytes.length, sha256: hash };
}
manifest.output = { ...assets, codec: 'H.264', pixelFormat: 'yuv420p', audioStreams: 0, fastStart: true };
manifest.sourceHashes = Object.fromEntries(await Promise.all(stills.map(async shot => [shot.image, createHash('sha256').update(await readFile(path.join(root, shot.image))).digest('hex')])));
manifest.renderer = { command: 'node scripts/render-session-trailer.mjs', ffmpeg: run('ffmpeg', ['-version']).split('\n')[0] };
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ work, assets, duration: probe.format.duration, dimensions: [probe.streams[0].width, probe.streams[0].height] }, null, 2));
