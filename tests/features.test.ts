import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, writeFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { inspectBase64Media, encodeMediaFilesAsBase64, exportBase64Batch } from '../src/main/modules/base64/index';
import { processImageJob } from '../src/main/processors/imageProcessor';
import { createGif, extractGifFrames, processAudioJob, processVideoJob, scanMedia } from '../src/main/processors/ffmpegProcessor';
import { formatTranscript, extractVideoFrames, transcribeVideo } from '../src/main/modules/videoReview/index';
import { unlockSecurePack } from '../src/main/modules/securePack/decrypt';
import { runSecurePack } from '../src/main/modules/securePack/index';
import crypto from 'node:crypto';
import archiver from 'archiver';
import { PassThrough } from 'node:stream';
import type { BatchConfig, ImageJob } from '../src/shared/types';

const tmp = await mkdtemp(path.join(tmpdir(), 'aldha-fixtures-'));
const config = (destinationFolder: string): BatchConfig => ({ id: 'test', destinationFolder, targetPresets: [], strategy: 'append', globalOutput: { format: 'png', quality: 95, removeMetadata: true, maintainTransparency: true, filenamePattern: '{name}_out' } });
const job = (sourcePath: string, type: ImageJob['type']): ImageJob => ({ id: 'test', sourcePath, type, status: 'pending', originalMetadata: { width: 32, height: 24, sizeBytes: 10000, format: 'test', hasTransparency: false, duration: 1 } });
const result = (events: any[]) => { const failure = events.find(e => e.type === 'job-error'); assert.equal(failure, undefined, failure?.error); const complete = events.find(e => e.type === 'job-complete'); assert.ok(complete, 'missing completion event'); return complete.result; };
const image = path.join(tmp, 'source.png');
await sharp({ create: { width: 32, height: 24, channels: 3, background: '#aabbcc' } }).png().toFile(image);

test('images: resize and export a real PNG with the requested dimensions', async () => {
    const c = config(path.join(tmp, 'image-output')); c.targetPresets = ['small']; c.customDefinitions = [{ id: 'small', label: 'Test', width: 16, height: 12, mode: 'cover', format: 'png', suffix: '_small' }];
    const events: any[] = []; await processImageJob(job(image, 'image'), c, event => events.push(event));
    const output = result(events); const meta = await sharp(output.outputPath).metadata(); assert.equal(meta.width, 16); assert.equal(meta.height, 12); assert.equal(meta.format, 'png');
});
test('images: concurrent exports preserve original and previous outputs', async () => {
    const folder = path.join(tmp, 'image-preservation'); await mkdir(folder);
    const source = path.join(folder, 'photo.png'); await writeFile(source, await readFile(image));
    const original = await readFile(source); const c = config(folder); c.globalOutput.filenamePattern = '{name}';
    const events1: any[] = [], events2: any[] = [];
    await Promise.all([processImageJob(job(source, 'image'), c, event => events1.push(event)), processImageJob(job(source, 'image'), c, event => events2.push(event))]);
    const a = result(events1).outputPath, b = result(events2).outputPath;
    assert.notEqual(a, b); assert.notEqual(a, source); assert.notEqual(b, source);
    assert.deepEqual(await readFile(source), original);
    assert.equal((await sharp(a).metadata()).format, 'png'); assert.equal((await sharp(b).metadata()).format, 'png');
});

test('Base64: round trip preserves bytes and avoids overwriting previous output', async () => {
    const bytes = await readFile(image); const info = await inspectBase64Media(bytes.toString('base64')); assert.equal(info.mime, 'image/png');
    const out = path.join(tmp, 'base64'); const [txt] = await encodeMediaFilesAsBase64([image], out); const encoded = await readFile(txt, 'utf8');
    const [a] = await exportBase64Batch([{ input: encoded, name: 'copy' }], out); const [b] = await exportBase64Batch([{ input: encoded, name: 'copy' }], out);
    assert.notEqual(a, b); assert.deepEqual(await readFile(a), bytes); assert.deepEqual(await readFile(b), bytes);
    await assert.rejects(() => inspectBase64Media('not valid!'));
});
test('Base64: reject invalid batches before writing any output', async () => {
    const output = path.join(tmp, 'invalid-base64-batch');
    const valid = (await readFile(image)).toString('base64');
    await assert.rejects(() => exportBase64Batch([{ input: valid, name: 'valid' }, { input: 'invalid!', name: 'invalid' }], output));
    await assert.rejects(() => readFile(path.join(output, 'valid.png')), { code: 'ENOENT' });
    await assert.rejects(() => exportBase64Batch(Array.from({ length: 51 }, () => ({ input: valid })), output), /50|count/i);
    await assert.rejects(() => encodeMediaFilesAsBase64([], output));
});
test('images: missing source reports an error without changing an existing file', async () => {
    const output = path.join(tmp, 'missing-image-output'); await mkdir(output);
    const sentinel = path.join(output, 'untouched.txt'); await writeFile(sentinel, 'preserve');
    const events: any[] = [];
    await processImageJob(job(path.join(tmp, 'missing.png'), 'image'), config(output), event => events.push(event));
    assert.ok(events.some(event => event.type === 'job-error'));
    assert.equal(await readFile(sentinel, 'utf8'), 'preserve');
});
test('images: real background removal exports an image with transparency', { skip: process.env.ALDHA_TEST_REAL_MODELS !== '1' && 'Set ALDHA_TEST_REAL_MODELS=1 to run local model tests', timeout: 180_000 }, async () => {
    const c = config(path.join(tmp, 'background-output')); c.globalOutput.removeBackground = true;
    const events: any[] = []; await processImageJob(job(image, 'image'), c, event => events.push(event));
    const output = result(events); const meta = await sharp(output.outputPath).metadata();
    assert.equal(meta.format, 'png'); assert.equal(meta.hasAlpha, true);
});

const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); execFileSync('ffprobe', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const mediaTest = (name: string, fn: () => Promise<void>) => test(name, { skip: hasFfmpeg ? false : 'FFmpeg and FFprobe are required' }, fn);
mediaTest('GIF: create animation from images and extract frames', async () => {
    const second = path.join(tmp, 'second.jpg'); await sharp({ create: { width: 32, height: 24, channels: 3, background: '#ff2200' } }).jpeg().toFile(second);
    const gif = await createGif([image, second], path.join(tmp, 'gif'), { fps: 2, repeat: 0, quality: 80 }); const m = await sharp(gif, { animated: true }).metadata(); assert.equal(m.format, 'gif'); assert.ok((m.pages ?? 0) >= 2);
    const frames = path.join(tmp, 'gif-frames'); assert.ok(await extractGifFrames(gif, frames, 'png') >= 2);
    const existingFrame = path.join(frames, 'frame_0001.png'); const previous = await readFile(existingFrame);
    assert.ok(await extractGifFrames(gif, frames, 'png') >= 2);
    assert.deepEqual(await readFile(existingFrame), previous);
    assert.ok((await readFile(path.join(frames, 'frame_0001-2.png'))).length > 0);
});
mediaTest('audio: convert generated WAV to mono MP3', async () => {
    const input = path.join(tmp, 'tone.wav'); execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-y', input]);
    const c = config(path.join(tmp, 'audio')); c.audioOptions = { format: 'mp3', bitrate: '128k', channels: 'mono', normalize: false }; const events: any[] = [];
    await processAudioJob(job(input, 'audio'), c, event => events.push(event)); const out = result(events); assert.ok((await readFile(out.outputPath)).length > 0); const meta = await scanMedia(out.outputPath); assert.ok((meta.duration ?? 0) > 0);
});
mediaTest('audio: same-format exports preserve the source and previous results', async () => {
    const output = path.join(tmp, 'audio-preservation'); await mkdir(output);
    const input = path.join(output, 'tone.wav');
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-y', input]);
    const original = await readFile(input);
    const c = config(output); c.audioOptions = { format: 'wav', bitrate: '128k', channels: 'mono', normalize: false };
    const first: any[] = []; await processAudioJob(job(input, 'audio'), c, event => first.push(event));
    const firstPath = result(first).outputPath; const firstBytes = await readFile(firstPath);
    const second: any[] = []; await processAudioJob(job(input, 'audio'), c, event => second.push(event));
    assert.notEqual(firstPath, input); assert.notEqual(result(second).outputPath, firstPath);
    assert.deepEqual(await readFile(input), original); assert.deepEqual(await readFile(firstPath), firstBytes);
});
mediaTest('audio: failed processing removes the incomplete output', async () => {
    const output = path.join(tmp, 'audio-failure'); await mkdir(output);
    const input = path.join(tmp, 'broken-audio.wav'); await writeFile(input, 'not audio');
    const events: any[] = []; await processAudioJob(job(input, 'audio'), config(output), event => events.push(event));
    assert.ok(events.some(event => event.type === 'job-error'));
    await assert.rejects(() => readFile(path.join(output, 'broken-audio.mp3')), { code: 'ENOENT' });
});
mediaTest('video: convert and extract timestamped frames', async () => {
    const input = path.join(tmp, 'clip.mp4'); execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x48:r=2:d=2', '-pix_fmt', 'yuv420p', '-y', input]);
    const c = config(path.join(tmp, 'video')); c.videoOptions = { format: 'mp4', bitrate: '200k', platformPreset: 'original' }; const events: any[] = [];
    await processVideoJob(job(input, 'video'), c, event => events.push(event)); const out = result(events); assert.ok((await scanMedia(out.outputPath)).duration! > 0);
    const frames = await extractVideoFrames(input, path.join(tmp, 'video-frames'), 1, 'png'); assert.ok(frames.frames.length >= 1); assert.equal((await sharp(frames.frames[0].path).metadata()).format, 'png');
});
mediaTest('video: preserve an existing output and create a separate export', async () => {
    const folder = path.join(tmp, 'video-preservation'); await mkdir(folder);
    const input = path.join(folder, 'source.mp4');
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x48:r=2:d=1', '-pix_fmt', 'yuv420p', '-y', input]);
    const original = await readFile(input); const existing = path.join(folder, 'source_v.mp4'); await writeFile(existing, 'preserve');
    const c = config(folder); c.videoOptions = { format: 'mp4', bitrate: '200k', platformPreset: 'original' };
    const events: any[] = []; await processVideoJob(job(input, 'video'), c, event => events.push(event));
    const output = result(events).outputPath;
    assert.notEqual(output, existing); assert.deepEqual(await readFile(input), original); assert.equal(await readFile(existing, 'utf8'), 'preserve');
    assert.ok((await scanMedia(output)).duration! > 0);
});
mediaTest('video: corrupted input reports failure without damaging existing files', async () => {
    const input = path.join(tmp, 'corrupt-video.mp4'); await writeFile(input, 'not a video');
    const output = path.join(tmp, 'corrupt-video-output'); await mkdir(output);
    const sentinel = path.join(output, 'untouched.txt'); await writeFile(sentinel, 'preserve');
    const events: any[] = [];
    await processVideoJob(job(input, 'video'), config(output), event => events.push(event));
    assert.ok(events.some(event => event.type === 'job-error'), 'Expected a processing error');
    assert.equal(await readFile(sentinel, 'utf8'), 'preserve');
    await assert.rejects(() => readFile(path.join(output, 'corrupt-video_v.mp4')), { code: 'ENOENT' });
});
for (const sample of [
    { language: 'English', voice: 'Samantha', text: 'Hello, this is a test of the local transcription system.', words: ['hello', 'test', 'transcription'] },
    { language: 'Spanish', voice: 'Paulina', text: 'Hola, esta es una prueba del sistema de transcripción local.', words: ['hola', 'prueba', 'transcripcion'] },
]) test(`transcription: recognize ${sample.language} speech with local Whisper`, { skip: process.env.ALDHA_TEST_REAL_MODELS !== '1' && 'Set ALDHA_TEST_REAL_MODELS=1 to run local model tests', timeout: 180_000 }, async () => {
    assert.equal(process.platform, 'darwin', 'This fixture currently requires macOS say');
    const speech = path.join(tmp, `speech-${sample.language}.aiff`);
    execFileSync('say', ['-v', sample.voice, '-o', speech, sample.text]);
    const progress: number[] = [];
    const transcript = await transcribeVideo(speech, (_message, percent) => progress.push(percent), sample.language === 'Spanish' ? 'es' : 'auto');
    assert.ok(transcript.audioStreams > 0);
    assert.ok(transcript.segments.length > 0, 'Expected at least one recognized speech segment');
    const text = transcript.segments.map(segment => segment.text).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const recognized = sample.words.filter(word => text.includes(word));
    assert.ok(recognized.length >= 2, `${sample.language}: expected at least two keywords; recognized: ${text}`);
    for (const segment of transcript.segments) {
        assert.ok(Number.isFinite(segment.start) && Number.isFinite(segment.end) && segment.start >= 0 && segment.end >= segment.start, 'Invalid transcript timestamps');
    }
    assert.equal(progress.at(-1), 100);
});
test('transcription: reject invalid language codes', async () => {
    await assert.rejects(() => transcribeVideo('not-needed.mp4', () => {}, 'invalid'), /idioma.*no admitido/i);
});
test('transcription: reject a video with no audio track', { skip: process.env.ALDHA_TEST_REAL_MODELS !== '1' && 'Set ALDHA_TEST_REAL_MODELS=1 to run local model tests', timeout: 30_000 }, async () => {
    const silentVideo = path.join(tmp, 'no-audio.mp4');
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=64x48:r=2:d=1', '-an', '-y', silentVideo]);
    await assert.rejects(() => transcribeVideo(silentVideo, () => {}), /no contiene una pista de audio/i);
});
test('transcription: export timestamps to SRT and plain text', () => {
    const segments = [{ start: 1.5, end: 3, text: 'Hola' }]; assert.match(formatTranscript(segments, 'srt'), /00:00:01,500 --> 00:00:03,000\nHola/); assert.match(formatTranscript(segments, 'txt'), /\[00:00:01\.500\] Hola/);
});
test('video: invalid frame intervals fail before creating the output folder', async () => {
    const output = path.join(tmp, 'invalid-frame-output');
    for (const interval of [0, -1, 3601, Number.NaN]) {
        await assert.rejects(() => extractVideoFrames('not-needed.mp4', output, interval, 'png'), /intervalo/i);
    }
    await assert.rejects(() => readFile(path.join(output, 'any-file')), { code: 'ENOENT' });
});
test('SecurePack: wrong password rejects before writing to destination', async () => {
    const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12); const key = crypto.scryptSync('correct', salt, 32); const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const payload = Buffer.concat([cipher.update('synthetic content'), cipher.final()]); const archive = path.join(tmp, 'bad-password.ipz');
    await writeFile(archive, Buffer.concat([Buffer.from('IPZ1'), Buffer.from([1]), salt, iv, payload, cipher.getAuthTag()]));
    const dest = path.join(tmp, 'secure-output'); await mkdir(dest); const sentinel = path.join(dest, 'untouched.txt'); await writeFile(sentinel, 'preserve');
    const mockWindow = { webContents: { send() {} } } as any; await assert.rejects(() => unlockSecurePack(archive, dest, 'incorrect', mockWindow)); assert.equal(await readFile(sentinel, 'utf8'), 'preserve');
});
test('SecurePack: decrypt and extract a valid archive', async () => {
    const stream = new PassThrough(); const chunks: Buffer[] = [];
    stream.on('data', chunk => chunks.push(Buffer.from(chunk)));
    const finished = new Promise<void>((resolve, reject) => { stream.on('end', resolve); stream.on('error', reject); });
    const zip = archiver('zip'); zip.pipe(stream); zip.append('hello', { name: 'folder/example.txt' }); await zip.finalize(); await finished;
    const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.scryptSync('correct', salt, 32);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(Buffer.concat(chunks)), cipher.final()]);
    const archive = path.join(tmp, 'valid.ipz'); await writeFile(archive, Buffer.concat([Buffer.from('IPZ1'), Buffer.from([1]), salt, iv, ciphertext, cipher.getAuthTag()]));
    const dest = path.join(tmp, 'valid-output'); await mkdir(dest);
    await unlockSecurePack(archive, dest, 'correct', { webContents: { send() {} } } as any);
    assert.equal(await readFile(path.join(dest, 'folder/example.txt'), 'utf8'), 'hello');
});
test('SecurePack: a crafted archive cannot write outside the chosen folder', async () => {
    for (const [index, name] of ['XX/crafted-output-evil/a.txt', 'XX/escaped.txt'].entries()) {
        const stream = new PassThrough(); const chunks: Buffer[] = [];
        stream.on('data', chunk => chunks.push(Buffer.from(chunk)));
        const zip = archiver('zip'); zip.pipe(stream); zip.append('escaped', { name }); await zip.finalize();
        const payload = Buffer.from(Buffer.concat(chunks).toString('latin1').replaceAll('XX/', '../'), 'latin1');
        assert.ok(payload.includes('../'));
        const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', crypto.scryptSync('correct', salt, 32), iv);
        const archive = path.join(tmp, `crafted-${index}.ipz`);
        await writeFile(archive, Buffer.concat([Buffer.from('IPZ1'), Buffer.from([1]), salt, iv, cipher.update(payload), cipher.final(), cipher.getAuthTag()]));
        const parent = path.join(tmp, `crafted-parent-${index}`), dest = path.join(parent, 'crafted-output'); await mkdir(dest, { recursive: true });
        await unlockSecurePack(archive, dest, 'correct', { webContents: { send() {} } } as any).catch(() => undefined);
        assert.deepEqual(await readdir(parent), ['crafted-output'], 'a file escaped the destination');
    }
});
test('SecurePack: create an archive and restore the original files', async () => {
    const source = path.join(tmp, 'pack-source');
    await mkdir(path.join(source, 'nested'), { recursive: true });
    await writeFile(path.join(source, 'nested', 'note.txt'), 'Private synthetic fixture');
    const archive = path.join(tmp, 'created.ipz');
    const events: any[] = [];
    const window = { webContents: { send: (_channel: string, event: any) => events.push(event) } } as any;
    await runSecurePack({ id: 'roundtrip', sourceRoot: source, status: 'idle', progress: { totalFiles: 0, processedFiles: 0, currentStage: '', percent: 0 }, stats: { originalSize: 0, finalSize: 0, savedBytes: 0 } }, archive, 'correct', { optimization: { images: 'lossless', videos: 'copy' }, keepOriginalExtension: true, stopOnError: true }, window);
    assert.equal(events.at(-1)?.status, 'done', events.at(-1)?.error);
    const destination = path.join(tmp, 'created-output'); await mkdir(destination);
    await unlockSecurePack(archive, destination, 'correct', window);
    assert.equal(await readFile(path.join(destination, 'nested', 'note.txt'), 'utf8'), 'Private synthetic fixture');
    const existing = path.join(tmp, 'existing.ipz'); await writeFile(existing, 'preserve');
    const sourceJob = { id: 'collision', sourceRoot: source, status: 'idle' as const, progress: { totalFiles: 0, processedFiles: 0, currentStage: '', percent: 0 }, stats: { originalSize: 0, finalSize: 0, savedBytes: 0 } };
    const options = { optimization: { images: 'lossless' as const, videos: 'copy' as const }, keepOriginalExtension: true, stopOnError: true };
    await runSecurePack(sourceJob, existing, 'correct', options, window);
    assert.equal(events.at(-1)?.status, 'error'); assert.equal(await readFile(existing, 'utf8'), 'preserve');
    await runSecurePack(sourceJob, path.join(source, 'unsafe.ipz'), 'correct', options, window);
    assert.equal(events.at(-1)?.status, 'error');
    await assert.rejects(() => readFile(path.join(source, 'unsafe.ipz')), { code: 'ENOENT' });
    await assert.rejects(() => unlockSecurePack(archive, destination, 'correct', window), /carpeta de extracción vacía/i);
    assert.equal(await readFile(path.join(destination, 'nested', 'note.txt'), 'utf8'), 'Private synthetic fixture');
    const contents = await readFile(archive); contents[40] ^= 1;
    const corrupted = path.join(tmp, 'corrupted.ipz'); await writeFile(corrupted, contents);
    const corruptOutput = path.join(tmp, 'corrupt-output'); await mkdir(corruptOutput);
    const sentinel = path.join(corruptOutput, 'sentinel.txt'); await writeFile(sentinel, 'preserve');
    await assert.rejects(() => unlockSecurePack(corrupted, corruptOutput, 'correct', window));
    assert.equal(await readFile(sentinel, 'utf8'), 'preserve');
    await assert.rejects(() => readFile(path.join(corruptOutput, 'nested', 'note.txt')), { code: 'ENOENT' });
});
test('SecurePack: reject a truncated archive without extracting', async () => {
    const archive = path.join(tmp, 'truncated.ipz'); await writeFile(archive, 'IPZ1');
    const destination = path.join(tmp, 'truncated-output'); await mkdir(destination);
    await assert.rejects(() => unlockSecurePack(archive, destination, 'correct', { webContents: { send() {} } } as any), /too small/i);
});
test.after(async () => { await rm(tmp, { recursive: true, force: true }); });
