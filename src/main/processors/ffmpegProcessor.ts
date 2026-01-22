import fs from 'fs/promises';
import path from 'path';
import { createRequire } from 'module';
import { ImageJob, BatchConfig, GifCreationConfig } from '../../shared/types';

const require = createRequire(import.meta.url);
const ffmpeg = require('fluent-ffmpeg');
const ffmpegStatic = require('ffmpeg-static');
const ffprobeStatic = require('ffprobe-static');

// Configure FFmpeg/FFprobe paths for Production (ASAR)
if (ffmpegStatic) {
    ffmpeg.setFfmpegPath(ffmpegStatic.replace('app.asar', 'app.asar.unpacked'));
}
if (ffprobeStatic && ffprobeStatic.path) {
    ffmpeg.setFfprobePath(ffprobeStatic.path.replace('app.asar', 'app.asar.unpacked'));
}

type StatusCallback = (message: any) => void;

export async function processVideoJob(job: ImageJob, config: BatchConfig, onStatus: StatusCallback) {
    onStatus({ type: 'job-start', jobId: job.id });

    try {
        const outputDir = config.destinationFolder;
        await fs.mkdir(outputDir, { recursive: true });

        const opts = config.videoOptions || { format: 'mp4', bitrate: '2500k' };

        const baseName = path.basename(job.sourcePath, path.extname(job.sourcePath));
        const ext = opts.format === 'gif' ? 'gif' : opts.format;
        const outputPath = path.join(outputDir, `${baseName}_v.${ext}`);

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

            // 4. Scale
            if (opts.scale && opts.scale !== 1.0) {
                // iw*scale : ih*scale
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

            command.on('end', () => resolve());
            command.on('error', (err: any) => reject(err));

            command.save(outputPath);
        });

        const stats = await fs.stat(outputPath);

        onStatus({
            type: 'job-complete',
            jobId: job.id,
            result: {
                outputPath: outputPath,
                finalSizeBytes: stats.size,
                finalWidth: 0,
                finalHeight: 0
            }
        });

    } catch (error) {
        onStatus({
            type: 'job-error',
            jobId: job.id,
            error: error instanceof Error ? error.message : String(error)
        });
    }
}

export async function createGif(imagePaths: string[], outputDir: string, config: GifCreationConfig): Promise<string> {
    const listPath = path.join(outputDir, `temp_file_list_${Date.now()}.txt`);

    try {
        await fs.mkdir(outputDir, { recursive: true });

        const frameDuration = 1 / (config.fps || 10);

        // Format: 
        // file 'path'
        // duration 0.5
        const fileContent = imagePaths.map(p => `file '${p}'\nduration ${frameDuration}`).join('\n');
        // Add last file again to ensure the last frame is shown for its duration
        const finalContent = fileContent + `\nfile '${imagePaths[imagePaths.length - 1]}'`;

        await fs.writeFile(listPath, finalContent);

        const outputPath = path.join(outputDir, `animation_${Date.now()}.gif`);

        await new Promise<void>((resolve, reject) => {
            ffmpeg(listPath)
                .inputOptions(['-f concat', '-safe 0'])
                .complexFilter([
                    `fps=${config.fps || 10},scale=${config.width || -1}:${config.height || -1}:flags=lanczos,split [a][b];[a] palettegen [p];[b][p] paletteuse`
                ])
                .outputOption('-loop', String(config.repeat ?? 0))
                .save(outputPath)
                .on('end', () => resolve())
                .on('error', (err: any) => reject(err));
        });

        return outputPath;

    } finally {
        // Always cleanup temp list
        await fs.unlink(listPath).catch(() => { });
    }
}

export async function extractGifFrames(gifPath: string, outputDir: string, format: 'png' | 'jpg'): Promise<number> {
    await fs.mkdir(outputDir, { recursive: true });

    const outputPattern = path.join(outputDir, `frame_%04d.${format}`);

    await new Promise<void>((resolve, reject) => {
        ffmpeg(gifPath)
            .output(outputPattern)
            .on('end', () => resolve())
            .on('error', (err: any) => reject(err))
            .run();
    });

    // Count files
    const files = await fs.readdir(outputDir);
    const count = files.filter(f => f.startsWith('frame_') && f.endsWith(format)).length;

    return count;
}
