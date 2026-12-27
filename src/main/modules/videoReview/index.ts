import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { constants, createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { app } from 'electron';
import { basename, delimiter, join, parse } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { getMediaBinaries } from '../../mediaBinaries';
import { isWhisperLanguage } from '../../../shared/whisperLanguages';

export type TranscriptSegment = { start: number; end: number; text: string };
export type ExtractedFrame = { path: string; timestampSeconds: number; fileName: string };
type ReviewSettings = { whisperPath?: string; modelPath?: string };

const MODEL_URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin';
// SHA-256 published by Hugging Face for this file (git LFS object id).
const MODEL_SHA256 = '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b';
const MODEL_MIN_BYTES = 100 * 1024 * 1024;
const CHUNK_SECONDS = 10 * 60;
const settingsPath = () => join(app.getPath('userData'), 'video-review-settings.json');
const bundledMedia = getMediaBinaries();

async function readSettings(): Promise<ReviewSettings> {
    try { return JSON.parse(await readFile(settingsPath(), 'utf8')) as ReviewSettings; }
    catch { return {}; }
}

async function saveSettings(settings: ReviewSettings): Promise<void> {
    await mkdir(app.getPath('userData'), { recursive: true });
    await writeFile(settingsPath(), JSON.stringify(settings, null, 2), 'utf8');
}

function executableCandidates(settings: ReviewSettings): string[] {
    const command = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
    return [
        process.env.WHISPER_CPP_BIN,
        settings.whisperPath,
        ...((process.env.PATH || '').split(delimiter).map(dir => join(dir, command))),
        '/opt/homebrew/bin/whisper-cli',
        '/usr/local/bin/whisper-cli',
        '/usr/bin/whisper-cli',
    ].filter((value): value is string => Boolean(value));
}

async function findExecutable(settings: ReviewSettings): Promise<string | undefined> {
    for (const candidate of executableCandidates(settings)) {
        try {
            await access(candidate, constants.X_OK);
            return candidate;
        } catch { /* try next known installation path */ }
    }
}

function modelCandidates(settings: ReviewSettings): string[] {
    return [
        process.env.WHISPER_MODEL_PATH,
        settings.modelPath,
        join(homedir(), '.cache', 'whisper.cpp', 'ggml-small.bin'),
        join(app.getPath('userData'), 'models', 'ggml-small.bin'),
    ].filter((value): value is string => Boolean(value));
}

async function findModel(settings: ReviewSettings): Promise<string | undefined> {
    for (const candidate of modelCandidates(settings)) {
        try {
            const info = await stat(candidate);
            if (info.isFile() && info.size >= MODEL_MIN_BYTES) return candidate;
        } catch { /* try next known location */ }
    }
}

export async function getTranscriptionSetup() {
    const settings = await readSettings();
    const whisperPath = await findExecutable(settings);
    const modelPath = await findModel(settings);
    return {
        ready: Boolean(whisperPath && modelPath),
        whisperPath,
        modelPath,
        modelSizeBytes: modelPath ? (await stat(modelPath)).size : undefined,
        modelDownloadSizeBytes: 488_000_000,
    };
}

export async function setWhisperPath(filePath: string): Promise<void> {
    await access(filePath, constants.X_OK);
    const settings = await readSettings();
    await saveSettings({ ...settings, whisperPath: filePath });
}

export async function setWhisperModelPath(filePath: string): Promise<void> {
    const info = await stat(filePath);
    if (!info.isFile() || info.size < MODEL_MIN_BYTES) throw new Error('El archivo no parece un modelo Whisper completo.');
    const settings = await readSettings();
    await saveSettings({ ...settings, modelPath: filePath });
}

export async function downloadWhisperModel(onProgress: (percent: number) => void): Promise<string> {
    const response = await fetch(MODEL_URL, { redirect: 'follow' });
    if (!response.ok || !response.body) throw new Error(`No se pudo descargar el modelo (HTTP ${response.status}).`);
    const target = join(app.getPath('userData'), 'models', 'ggml-small.bin');
    const partial = `${target}.partial`;
    await mkdir(join(app.getPath('userData'), 'models'), { recursive: true });
    const output = createWriteStream(partial);
    const reader = Readable.fromWeb(response.body as import('node:stream/web').ReadableStream);
    const hash = createHash('sha256');
    let received = 0;
    const expected = Number(response.headers.get('content-length')) || 488_000_000;
    reader.on('data', (chunk: Buffer) => {
        received += chunk.length;
        hash.update(chunk);
        onProgress(Math.min(99, Math.floor((received / expected) * 100)));
    });
    try {
        reader.pipe(output);
        await finished(output);
        const info = await stat(partial);
        if (info.size < MODEL_MIN_BYTES) throw new Error('La descarga quedó incompleta.');
        if (hash.digest('hex') !== MODEL_SHA256) throw new Error('El modelo descargado no coincide con el original. Vuelve a intentarlo.');
        const { rename } = await import('node:fs/promises');
        await rename(partial, target);
        const settings = await readSettings();
        await saveSettings({ ...settings, modelPath: target });
        onProgress(100);
        return target;
    } catch (error) {
        reader.destroy();
        output.destroy();
        await rm(partial, { force: true }).catch(() => undefined);
        throw error;
    }
}

function run(command: string, args: string[], onStderr?: (text: string) => void): Promise<{ stdout: string; stderr: string }> {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
        let stdout = '';
        let stderr = '';
        child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
        child.stderr.setEncoding('utf8').on('data', chunk => {
            const text = String(chunk);
            stderr += text;
            onStderr?.(text);
        });
        child.once('error', reject);
        child.once('close', code => code === 0 ? resolve({ stdout, stderr }) : reject(new Error(stderr || `${command} terminó con código ${code}`)));
    });
}

function toSeconds(value: unknown): number | undefined {
    if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
    if (typeof value !== 'string') return undefined;
    const parts = value.trim().replace(',', '.').split(':').map(Number);
    if (!parts.length || parts.some(part => !Number.isFinite(part))) return undefined;
    return parts.reduce((total, part) => total * 60 + part, 0);
}

function parseTranscript(value: unknown): TranscriptSegment[] {
    const root = value as { transcription?: Array<Record<string, unknown>>; segments?: Array<Record<string, unknown>> };
    return (root.transcription ?? root.segments ?? []).map(segment => {
        const timestamps = segment.timestamps as { from?: unknown; to?: unknown } | undefined;
        const offsets = segment.offsets as { from?: unknown; to?: unknown } | undefined;
        const start = toSeconds(timestamps?.from) ?? (Number.isFinite(Number(offsets?.from)) ? Number(offsets?.from) / 1000 : undefined) ?? toSeconds(segment.start) ?? 0;
        const end = toSeconds(timestamps?.to) ?? (Number.isFinite(Number(offsets?.to)) ? Number(offsets?.to) / 1000 : undefined) ?? toSeconds(segment.end) ?? start;
        return { start, end, text: String(segment.text ?? '').trim() };
    }).filter(segment => segment.text.length > 0);
}

export async function transcribeVideo(
    videoPath: string,
    onProgress: (message: string, percent: number) => void,
    language: string = 'auto',
): Promise<{ durationSeconds: number; selectedAudioStream: number; audioStreams: number; segments: TranscriptSegment[] }> {
    if (language !== 'auto' && !isWhisperLanguage(language)) throw new Error('Idioma de transcripción no admitido.');
    const setup = await getTranscriptionSetup();
    if (!setup.whisperPath) throw new Error('No encuentro whisper-cli. Selecciona una instalación de whisper.cpp para continuar.');
    if (!setup.modelPath) throw new Error('Falta el modelo local Whisper. Puedes elegir un ggml-small.bin o descargarlo desde aquí (aprox. 466 MB).');
    const workDir = await mkdtemp(join(tmpdir(), 'aldha-review-'));
    try {
        onProgress('Revisando pistas de audio…', 2);
        const { stdout } = await run(bundledMedia.ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', videoPath]);
        const probe = JSON.parse(stdout) as {
            streams?: Array<{ index: number; codec_type: string; channels?: number; sample_rate?: string; bit_rate?: string; disposition?: { default?: number } }>;
            format?: { duration?: string };
        };
        const audioStreams = (probe.streams ?? []).filter(stream => stream.codec_type === 'audio');
        if (audioStreams.length === 0) throw new Error('Este video no contiene una pista de audio para transcribir.');
        const selected = [...audioStreams].sort((a, b) => Number(Boolean(b.disposition?.default)) - Number(Boolean(a.disposition?.default)) || (b.channels ?? 0) - (a.channels ?? 0))[0];
        const audioPattern = join(workDir, 'audio-%05d.wav');
        onProgress('Preparando audio localmente…', 5);
        await run(bundledMedia.ffmpeg, [
            '-hide_banner', '-loglevel', 'error', '-y', '-i', videoPath,
            '-map', `0:${selected.index}`, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le',
            '-af', 'highpass=f=70,lowpass=f=8000,loudnorm=I=-16:TP=-1.5:LRA=11',
            '-f', 'segment', '-segment_time', String(CHUNK_SECONDS), '-segment_format', 'wav', '-reset_timestamps', '1', audioPattern,
        ]);
        const chunks = (await readdir(workDir)).filter(name => /^audio-\d{5}\.wav$/.test(name)).sort();
        if (!chunks.length) throw new Error('FFmpeg no pudo extraer audio de este video.');
        const segments: TranscriptSegment[] = [];
        for (const [index, chunk] of chunks.entries()) {
            const outputBase = join(workDir, `transcript-${String(index).padStart(5, '0')}`);
            onProgress(`Transcribiendo fragmento ${index + 1} de ${chunks.length}…`, 8 + Math.round((index / chunks.length) * 88));
            await run(setup.whisperPath, ['-ng', '-m', setup.modelPath, '-l', language, '-oj', '-of', outputBase, '-np', join(workDir, chunk)]);
            const parsed = JSON.parse(await readFile(`${outputBase}.json`, 'utf8'));
            segments.push(...parseTranscript(parsed).map(segment => ({ ...segment, start: segment.start + index * CHUNK_SECONDS, end: segment.end + index * CHUNK_SECONDS })));
        }
        onProgress('Transcripción lista.', 100);
        return {
            durationSeconds: Number(probe.format?.duration ?? 0),
            selectedAudioStream: selected.index,
            audioStreams: audioStreams.length,
            segments,
        };
    } finally {
        await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
    }
}

export async function extractVideoFrames(videoPath: string, destination: string, intervalSeconds: number, format: 'jpg' | 'png'): Promise<{ outputDir: string; frames: ExtractedFrame[] }> {
    if (!Number.isFinite(intervalSeconds) || intervalSeconds < 1 || intervalSeconds > 3600) throw new Error('El intervalo debe estar entre 1 y 3600 segundos.');
    await mkdir(destination, { recursive: true });
    const name = parse(basename(videoPath)).name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60) || 'video';
    const outputDir = join(destination, `${name}_frames_${new Date().toISOString().replace(/[:.]/g, '-')}`);
    await mkdir(outputDir, { recursive: true });
    const rawPattern = join(outputDir, `frame_raw_%05d.${format}`);
    await run(bundledMedia.ffmpeg, [
        '-hide_banner', '-loglevel', 'error', '-y', '-i', videoPath,
        '-vf', `fps=1/${intervalSeconds}`, '-vsync', 'vfr', '-frames:v', '301', '-q:v', '2', rawPattern,
    ]);
    const rawFrames = (await readdir(outputDir)).filter(file => /^frame_raw_\d{5}\.(jpg|png)$/.test(file)).sort();
    if (rawFrames.length > 300) {
        await Promise.all(rawFrames.map(file => rm(join(outputDir, file), { force: true })));
        throw new Error('El video genera más de 300 fotogramas. Aumenta el intervalo y vuelve a intentarlo.');
    }
    const frames: ExtractedFrame[] = [];
    for (let index = 0; index < rawFrames.length; index += 1) {
        const timestampSeconds = index * intervalSeconds;
        const timestamp = `at_${String(Math.floor(timestampSeconds / 60)).padStart(2, '0')}m${String(Math.floor(timestampSeconds % 60)).padStart(2, '0')}s`;
        const fileName = `${name}_${String(index + 1).padStart(4, '0')}_${timestamp}.${format}`;
        const { rename } = await import('node:fs/promises');
        const outputPath = join(outputDir, fileName);
        await rename(join(outputDir, rawFrames[index]), outputPath);
        frames.push({ path: outputPath, timestampSeconds, fileName });
    }
    return { outputDir, frames };
}

export function formatTranscript(segments: TranscriptSegment[], format: 'txt' | 'srt'): string {
    const stamp = (seconds: number, srt = false) => {
        const ms = Math.floor((seconds % 1) * 1000);
        const whole = Math.floor(seconds);
        const hours = Math.floor(whole / 3600);
        const minutes = Math.floor((whole % 3600) / 60);
        const secs = whole % 60;
        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}${srt ? ',' : '.'}${String(ms).padStart(3, '0')}`;
    };
    if (format === 'srt') return segments.map((segment, index) => `${index + 1}\n${stamp(segment.start, true)} --> ${stamp(segment.end, true)}\n${segment.text}\n`).join('\n');
    return segments.map(segment => `[${stamp(segment.start)}] ${segment.text}`).join('\n');
}
