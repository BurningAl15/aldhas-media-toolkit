import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { inspectBase64Media, encodeMediaFilesAsBase64, exportBase64Batch } from '../src/main/modules/base64/index';
import { processImageJob } from '../src/main/processors/imageProcessor';
import { createGif, extractGifFrames, processAudioJob, processVideoJob, scanMedia } from '../src/main/processors/ffmpegProcessor';
import { formatTranscript, extractVideoFrames } from '../src/main/modules/videoReview/index';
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

test('Base64: round trip preserves bytes and avoids overwriting previous output', async () => {
    const bytes = await readFile(image); const info = await inspectBase64Media(bytes.toString('base64')); assert.equal(info.mime, 'image/png');
    const out = path.join(tmp, 'base64'); const [txt] = await encodeMediaFilesAsBase64([image], out); const encoded = await readFile(txt, 'utf8');
    const [a] = await exportBase64Batch([{ input: encoded, name: 'copy' }], out); const [b] = await exportBase64Batch([{ input: encoded, name: 'copy' }], out);
    assert.notEqual(a, b); assert.deepEqual(await readFile(a), bytes); assert.deepEqual(await readFile(b), bytes);
    await assert.rejects(() => inspectBase64Media('not valid!'));
});

const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); execFileSync('ffprobe', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const mediaTest = (name: string, fn: () => Promise<void>) => test(name, { skip: hasFfmpeg ? false : 'FFmpeg and FFprobe are required' }, fn);
mediaTest('GIF: create animation from images and extract frames', async () => {
    const second = path.join(tmp, 'second.jpg'); await sharp({ create: { width: 32, height: 24, channels: 3, background: '#ff2200' } }).jpeg().toFile(second);
    const gif = await createGif([image, second], path.join(tmp, 'gif'), { fps: 2, repeat: 0, quality: 80 }); const m = await sharp(gif, { animated: true }).metadata(); assert.equal(m.format, 'gif'); assert.ok((m.pages ?? 0) >= 2);
    const frames = path.join(tmp, 'gif-frames'); assert.ok(await extractGifFrames(gif, frames, 'png') >= 2);
});
mediaTest('audio: convert generated WAV to mono MP3', async () => {
    const input = path.join(tmp, 'tone.wav'); execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-y', input]);
    const c = config(path.join(tmp, 'audio')); c.audioOptions = { format: 'mp3', bitrate: '128k', channels: 'mono', normalize: false }; const events: any[] = [];
    await processAudioJob(job(input, 'audio'), c, event => events.push(event)); const out = result(events); assert.ok((await readFile(out.outputPath)).length > 0); const meta = await scanMedia(out.outputPath); assert.ok((meta.duration ?? 0) > 0);
});
mediaTest('video: convert and extract timestamped frames', async () => {
    const input = path.join(tmp, 'clip.mp4'); execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x48:r=2:d=2', '-pix_fmt', 'yuv420p', '-y', input]);
    const c = config(path.join(tmp, 'video')); c.videoOptions = { format: 'mp4', bitrate: '200k', platformPreset: 'original' }; const events: any[] = [];
    await processVideoJob(job(input, 'video'), c, event => events.push(event)); const out = result(events); assert.ok((await scanMedia(out.outputPath)).duration! > 0);
    const frames = await extractVideoFrames(input, path.join(tmp, 'video-frames'), 1, 'png'); assert.ok(frames.frames.length >= 1); assert.equal((await sharp(frames.frames[0].path).metadata()).format, 'png');
});
test('transcription: export timestamps to SRT and plain text', () => {
    const segments = [{ start: 1.5, end: 3, text: 'Hola' }]; assert.match(formatTranscript(segments, 'srt'), /00:00:01,500 --> 00:00:03,000\nHola/); assert.match(formatTranscript(segments, 'txt'), /\[00:00:01\.500\] Hola/);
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
});
test.after(async () => { await rm(tmp, { recursive: true, force: true }); });
