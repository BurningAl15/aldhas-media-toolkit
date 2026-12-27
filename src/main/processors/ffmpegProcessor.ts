import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import sharp from 'sharp';
import { createHash, randomUUID } from 'crypto';
import { createRequire } from 'module';
import { ImageJob, BatchConfig, GifCreationConfig } from '../../shared/types';
import { getVideoPlatformPreset } from '../../shared/videoPresets';
import { getMediaBinaries } from '../mediaBinaries';
import { reserveOutputPath } from './outputPath';

const require = createRequire(import.meta.url);
const ffmpeg = require('fluent-ffmpeg');
const mediaBinaries = getMediaBinaries();
ffmpeg.setFfmpegPath(mediaBinaries.ffmpeg);
ffmpeg.setFfprobePath(mediaBinaries.ffprobe);

type StatusCallback = (message: any) => void;

function reportFfmpegProgress(command: any, jobId: string, onStatus: StatusCallback, label: string, range = { start: 0, end: 99 }) {
    let lastReported = -1;
    onStatus({ type: 'job-status', jobId, status: label });
    command.on('progress', (data: { percent?: number }) => {
        if (!Number.isFinite(data.percent)) return;
        const mapped = range.start + (Math.max(0, Math.min(100, data.percent!)) / 100) * (range.end - range.start);
        const percent = Math.min(range.end, Math.max(range.start, Math.floor(mapped)));
        if (percent <= lastReported) return;
        lastReported = percent;
        onStatus({ type: 'job-progress', jobId, percent, status: label });
    });
}

/** Create a small H.264/AAC cache copy when Chromium cannot decode the source container or codec. */
export async function createCompatibleVideoPreview(sourcePath: string, cacheDirectory: string): Promise<string> {
    const sourceStats = await fs.stat(sourcePath);
    const cacheKey = createHash('sha256')
        .update(`${path.resolve(sourcePath)}\0${sourceStats.size}\0${sourceStats.mtimeMs}`)
        .digest('hex');
    const previewPath = path.join(cacheDirectory, `${cacheKey}.mp4`);

    try {
        const cachedStats = await fs.stat(previewPath);
        if (cachedStats.isFile() && cachedStats.size > 0) return previewPath;
    } catch {
        // Build the cached preview below.
    }

    await fs.mkdir(cacheDirectory, { recursive: true });
    const temporaryPath = path.join(cacheDirectory, `${cacheKey}.${randomUUID()}.tmp.mp4`);
    try {
        await new Promise<void>((resolve, reject) => {
            ffmpeg(sourcePath)
                .videoCodec('libx264')
                .audioCodec('aac')
                .audioBitrate('96k')
                .videoFilters('scale=960:540:force_original_aspect_ratio=decrease:force_divisible_by=2')
                .outputOptions(['-preset ultrafast', '-crf 30', '-pix_fmt yuv420p', '-movflags +faststart'])
                .format('mp4')
                .on('end', () => resolve())
                .on('error', reject)
                .save(temporaryPath);
        });

        await fs.rename(temporaryPath, previewPath);
        return previewPath;
    } catch (error) {
        await fs.unlink(temporaryPath).catch(() => undefined);
        throw error;
    }
}

export async function processVideoJob(job: ImageJob, config: BatchConfig, onStatus: StatusCallback) {
    onStatus({ type: 'job-start', jobId: job.id });
    let outputPath: string | undefined;
    let completed = false;
    try {
        const outputDir = config.destinationFolder;
        await fs.mkdir(outputDir, { recursive: true });

        const opts = config.videoOptions || { format: 'mp4', bitrate: '2500k' };

        const baseName = path.basename(job.sourcePath, path.extname(job.sourcePath));
        const ext = opts.format === 'gif' ? 'gif' : opts.format;
        const profileSuffix = opts.platformPreset && opts.platformPreset !== 'original' ? `_${opts.platformPreset}` : '';
        outputPath = await reserveOutputPath(outputDir, `${baseName}${profileSuffix}_v.${ext}`);

        await new Promise<void>((resolve, reject) => {
            let command = ffmpeg(job.sourcePath);

            // 1. Bitrate Logic (Smart Clamping & Strict Constraints)
            if (opts.bitrate && opts.format !== 'gif') {
                const targetBitrateKbps = parseInt(opts.bitrate); // "1000k" -> 1000
                const sourceSizeBits = job.originalMetadata.sizeBytes * 8;
                const sourceDuration = job.originalMetadata.duration || 0;

                let finalBitrate = opts.bitrate;

                if (sourceDuration > 0) {
                    const sourceBitrateKbps = Math.round((sourceSizeBits / sourceDuration) / 1000);

                    console.log(`[Worker] Job ${job.id}: Source ${sourceBitrateKbps}k, Target ${targetBitrateKbps}k`);

                    if (targetBitrateKbps > sourceBitrateKbps * 1.1) {
                        // Clamp to 90% of source to guarantee reduction
                        finalBitrate = `${Math.floor(sourceBitrateKbps * 0.90)}k`;
                        onStatus({
                            type: 'job-warning',
                            jobId: job.id,
                            message: `Optimizing: Reduced target from ${targetBitrateKbps}k to ${finalBitrate} (Source was ${sourceBitrateKbps}k)`
                        });
                    }
                }

                // Apply Strict Bitrate
                command.videoBitrate(finalBitrate);

                // CRITICAL: Force maxrate/bufsize for strict CBR-like control
                command.outputOptions([
                    `-maxrate ${finalBitrate}`,
                    `-bufsize ${parseInt(finalBitrate) * 2}k`
                ]);
            }

            // 2. FPS
            if (opts.fps) {
                command.fps(opts.fps);
            }

            // 3. Audio
            if (opts.removeAudio) {
                command.noAudio();
            }

            // 4. Output framing and dimensions for common social destinations.
            const platformPreset = getVideoPlatformPreset(opts.platformPreset);
            if (platformPreset.width && platformPreset.height) {
                const scale = opts.scale ?? 1;
                const width = Math.max(2, Math.round(platformPreset.width * scale / 2) * 2);
                const height = Math.max(2, Math.round(platformPreset.height * scale / 2) * 2);
                const position = job.localConfig?.cropPosition ?? { x: 0.5, y: 0.5 };
                const cropX = Math.max(0, Math.min(1, position.x)).toFixed(4);
                const cropY = Math.max(0, Math.min(1, position.y)).toFixed(4);
                const filter = opts.fitMode === 'contain'
                    ? `scale=${width}:${height}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1`
                    : `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height}:(iw-ow)*${cropX}:(ih-oh)*${cropY},setsar=1`;
                command.videoFilters(filter);
            } else if (opts.scale && opts.scale !== 1.0) {
                // For Original, resize proportionally without changing the aspect ratio.
                command.size(`${opts.scale * 100}%`);
            }

            // 5. Format Specifics
            if (opts.format === 'mp4') {
                command.format('mp4').videoCodec('libx264').outputOptions('-pix_fmt yuv420p'); // Ensure compatibility
            } else if (opts.format === 'webm') {
                command.format('webm').videoCodec('libvpx-vp9');
            } else if (opts.format === 'gif') {
                command.format('gif');
                // Basic GIF optimization for now
                if (opts.fps) command.fps(opts.fps);
            }

            reportFfmpegProgress(command, job.id, onStatus, 'Encoding video');
            command.on('end', () => resolve());
            command.on('error', (err: any) => reject(err));

            command.save(outputPath!);
        });

        onStatus({ type: 'job-status', jobId: job.id, status: 'Finalizing output' });
        const [stats, metadata] = await Promise.all([fs.stat(outputPath), scanMedia(outputPath)]);
        completed = true;

        onStatus({
            type: 'job-complete',
            jobId: job.id,
            result: {
                outputPath: outputPath,
                finalSizeBytes: stats.size,
                finalWidth: metadata.width || undefined,
                finalHeight: metadata.height || undefined
            }
        });

    } catch (error) {
        onStatus({
            type: 'job-error',
            jobId: job.id,
            error: error instanceof Error ? error.message : String(error)
        });
    } finally {
        if (outputPath && !completed) await fs.unlink(outputPath).catch(() => undefined);
    }
}

export async function createGif(imagePaths: string[], outputDir: string, config: GifCreationConfig, onProgress?: (percent: number, label: string) => void): Promise<string> {
    await fs.mkdir(outputDir, { recursive: true });
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'aldha-gif-'));
    const listPath = path.join(tempDir, 'frames.txt');
    let outputPath: string | undefined;
    let completed = false;

    try {
        outputPath = await reserveOutputPath(outputDir, `animation_${Date.now()}.gif`);
        const frameDuration = 1 / (config.fps || 10);
        const firstMetadata = await sharp(imagePaths[0]).metadata();
        const sourceWidth = firstMetadata.width || 1;
        const sourceHeight = firstMetadata.height || 1;
        const targetWidth = config.width
            ? Math.max(1, Math.round(config.width))
            : config.height
                ? Math.max(1, Math.round(config.height * sourceWidth / sourceHeight))
                : sourceWidth;
        const targetHeight = config.height
            ? Math.max(1, Math.round(config.height))
            : config.width
                ? Math.max(1, Math.round(config.width * sourceHeight / sourceWidth))
                : sourceHeight;

        // The concat demuxer reads every image as the first frame's codec, so
        // mixed JPEG/PNG/WebP inputs can silently produce empty GIFs. Normalize
        // all frames to PNG with matching dimensions before passing them on.
        const normalizedFrames: string[] = [];
        for (const [index, imagePath] of imagePaths.entries()) {
            onProgress?.(Math.floor((index / imagePaths.length) * 35), 'Preparing GIF frames');
            const framePath = path.join(tempDir, `frame_${String(index + 1).padStart(5, '0')}.png`);
            await sharp(imagePath)
                .rotate()
                .resize(targetWidth, targetHeight, {
                    fit: 'contain',
                    background: { r: 0, g: 0, b: 0, alpha: 0 }
                })
                // Keep a consistent pixel format across all frames. Without
                // this, JPEG (RGB) followed by PNG (RGBA) makes FFmpeg rebuild
                // the palette graph mid-stream and can silently drop frames.
                .ensureAlpha()
                .png()
                .toFile(framePath);
            normalizedFrames.push(framePath);
            onProgress?.(Math.floor(((index + 1) / imagePaths.length) * 35), 'Preparing GIF frames');
        }

        // Format: 
        // file 'path'
        // duration 0.5
        const fileContent = normalizedFrames.map(p => `file '${p}'\nduration ${frameDuration}`).join('\n');
        // Add last file again to ensure the last frame is shown for its duration
        const finalContent = fileContent + `\nfile '${normalizedFrames[normalizedFrames.length - 1]}'`;

        await fs.writeFile(listPath, finalContent);

        await new Promise<void>((resolve, reject) => {
            const command = ffmpeg(listPath)
                .inputOptions(['-f concat', '-safe 0'])
                .complexFilter([
                    `fps=${config.fps || 10},scale=${targetWidth}:${targetHeight}:flags=lanczos,split [a][b];[a] palettegen [p];[b][p] paletteuse`
                ])
                .outputOption('-loop', String(config.repeat ?? 0));
            reportFfmpegProgress(command, 'gif-create', (event) => {
                onProgress?.(event.type === 'job-progress' ? event.percent : 35, 'Encoding GIF');
            }, 'Encoding GIF', { start: 35, end: 99 });
            command
                .on('end', () => resolve())
                .on('error', (err: any) => reject(err))
                .save(outputPath!);
        });

        completed = true;
        return outputPath;

    } finally {
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => { });
        if (!completed && outputPath) await fs.unlink(outputPath).catch(() => { });
    }
}

export async function extractGifFrames(gifPath: string, outputDir: string, format: 'png' | 'jpg', onProgress?: (percent: number, label: string) => void): Promise<number> {
    await fs.mkdir(outputDir, { recursive: true });
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'aldha-gif-frames-'));
    const outputPattern = path.join(tempDir, `frame_%04d.${format}`);
    const created: string[] = [];
    try {
    await new Promise<void>((resolve, reject) => {
        const command = ffmpeg(gifPath).output(outputPattern);
        reportFfmpegProgress(command, 'gif-extract', (event) => {
            if (event.type === 'job-progress') onProgress?.(event.percent, 'Extracting GIF frames');
        }, 'Extracting GIF frames');
        command
            .on('end', () => resolve())
            .on('error', (err: any) => reject(err))
            .run();
    });

    // Count files
        const files = (await fs.readdir(tempDir)).filter(f => /^frame_\d+\.(png|jpg)$/.test(f)).sort();
        for (const name of files) {
            const output = await reserveOutputPath(outputDir, name);
            created.push(output);
            await fs.copyFile(path.join(tempDir, name), output);
        }
        return files.length;
    } catch (error) {
        await Promise.all(created.map(file => fs.unlink(file).catch(() => undefined)));
        throw error;
    } finally {
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
}

export async function processAudioJob(job: ImageJob, config: BatchConfig, onStatus: StatusCallback) {
    onStatus({ type: 'job-start', jobId: job.id });
    let outputPath: string | undefined;
    let completed = false;
    try {
        const outputDir = config.destinationFolder;
        await fs.mkdir(outputDir, { recursive: true });

        const opts = config.audioOptions || { format: 'mp3', bitrate: '128k', channels: 'stereo', normalize: false };

        const baseName = path.basename(job.sourcePath, path.extname(job.sourcePath));
        // Reserve a new name atomically: it must never overwrite the source or
        // another export, including when two jobs start at the same time.
        outputPath = await reserveOutputPath(outputDir, `${baseName}.${opts.format}`);

        await new Promise<void>((resolve, reject) => {
            const command = ffmpeg(job.sourcePath);

            // 1. Bitrate
            const bitrateVal = parseInt(opts.bitrate); // "128k" -> 128
            command.audioBitrate(bitrateVal); // accepts number (kbps) or string

            // 2. Format
            command.format(opts.format);

            // FFmpeg's built-in Vorbis encoder is experimental. Mark that
            // explicitly so OGG export also works with redistributable builds
            // that do not bundle the separate libvorbis library.
            if (opts.format === 'ogg') {
                command.audioCodec('vorbis');
                command.outputOptions('-strict experimental');
            }

            // 3. Channels
            if (opts.channels === 'mono') {
                command.audioChannels(1);
            } else {
                command.audioChannels(2);
            }

            // 4. Normalization (Loudness Normalization)
            if (opts.normalize) {
                // EBU R128 standard or simple peak normalization
                // Single pass peak normalization is easier with 'loudnorm' filter (EBU R128)
                // or 'volumedetect' + calculated gain (multi-pass).
                // 'loudnorm' is simpler and standard for podcasts.
                command.audioFilters('loudnorm=I=-16:TP=-1.5:LRA=11');
            }

            reportFfmpegProgress(command, job.id, onStatus, 'Encoding audio');
            command.on('end', () => resolve());
            command.on('error', (err: any) => reject(err));

            command.save(outputPath!);
        });

        onStatus({ type: 'job-status', jobId: job.id, status: 'Finalizing output' });
        const stats = await fs.stat(outputPath);
        completed = true;

        onStatus({
            type: 'job-complete',
            jobId: job.id,
            result: {
                outputPath: outputPath,
                finalSizeBytes: stats.size,
            }
        });

    } catch (error) {
        onStatus({
            type: 'job-error',
            jobId: job.id,
            error: error instanceof Error ? error.message : String(error)
        });
    } finally {
        if (outputPath && !completed) await fs.unlink(outputPath).catch(() => undefined);
    }
}

export async function scanMedia(filePath: string): Promise<{ width: number; height: number; duration: number; format: string; fps?: number }> {
    return new Promise((resolve, reject) => {
        ffmpeg.ffprobe(filePath, (err: any, metadata: any) => {
            if (err) return reject(err);

            const stream = metadata.streams.find((s: any) => s.codec_type === 'video') || metadata.streams.find((s: any) => s.codec_type === 'audio');
            const format = metadata.format;
            const [fpsNumerator, fpsDenominator] = String(stream?.avg_frame_rate || stream?.r_frame_rate || '').split('/').map(Number);
            const fps = fpsDenominator > 0 && Number.isFinite(fpsNumerator / fpsDenominator)
                ? Math.round((fpsNumerator / fpsDenominator) * 100) / 100
                : undefined;

            resolve({
                width: stream?.width || 0,
                height: stream?.height || 0,
                duration: format.duration || 0,
                format: format.format_name || 'unknown',
                fps: stream?.codec_type === 'video' ? fps : undefined
            });
        });
    });
}
