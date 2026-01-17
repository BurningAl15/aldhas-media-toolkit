import { parentPort } from 'worker_threads';
import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import { ImageJob, BatchConfig, FileFormat } from '../shared/types';
import { PRESETS } from '../shared/presets';
import { createRequire } from 'module';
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

console.log('Worker Thread Started');

if (!parentPort) throw new Error('Must be run as a worker');

parentPort.on('message', async (message: { type: string, job?: ImageJob, config?: BatchConfig }) => {
    if (message.type === 'process-job' && message.job && message.config) {
        if (message.job.type === 'video' || (message.config.videoOptions && ['.mp4', '.webm', '.mov'].includes(path.extname(message.job.sourcePath).toLowerCase()))) {
            await processVideoJob(message.job, message.config);
        } else {
            await processJob(message.job, message.config);
        }
    } else if (message.type === 'estimate' && message.job && message.config) {
        await estimateSize(message.job, message.config);
    }
});

async function processVideoJob(job: ImageJob, config: BatchConfig) {
    parentPort?.postMessage({ type: 'job-start', jobId: job.id });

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
                        parentPort?.postMessage({
                            type: 'job-warning',
                            jobId: job.id,
                            message: `Optimizing: Reduced target from ${targetBitrateKbps}k to ${finalBitrate} (Source was ${sourceBitrateKbps}k)`
                        });
                    }
                }

                // Apply Strict Bitrate
                command.videoBitrate(finalBitrate);

                // CRITICAL: Force maxrate/bufsize for strict CBR-like control
                // Without this, complex scenes can spike well above the average bitrate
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

        parentPort?.postMessage({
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
        parentPort?.postMessage({
            type: 'job-error',
            jobId: job.id,
            error: error instanceof Error ? error.message : String(error)
        });
    }
}

async function estimateSize(job: ImageJob, config: BatchConfig) {
    try {
        const sourceImage = sharp(job.sourcePath);
        const metadata = await sourceImage.metadata();
        sourceImage.rotate(); // Auto-rotate

        // Use first preset or default
        // Logic largely mirrors processJob but outputs buffer
        const presetId = (config.targetPresets && config.targetPresets.length > 0) ? config.targetPresets[0] : 'default';

        const mergedPresets = { ...PRESETS };
        if (config.customDefinitions) {
            for (const def of config.customDefinitions) {
                mergedPresets[def.id] = def;
            }
        }

        const preset = mergedPresets[presetId];
        let pipeline = sourceImage.clone();

        if (preset && preset.width && preset.height) {
            const fitMode = job.localConfig?.fit || 'cover';
            // ... (Reusing resize logic would be ideal, but for now copy-paste safe subset)
            // Simplified Resize for Estimate:
            if (fitMode === 'contain-blur') {
                // Smart Blur
                const background = sourceImage.clone()
                    .resize({ width: preset.width, height: preset.height, fit: 'cover', position: 'center' })
                    .blur(50).modulate({ brightness: 0.9, saturation: 1.2 });
                const foreground = await sourceImage.clone()
                    .resize({ width: preset.width, height: preset.height, fit: 'inside' }).toBuffer();
                pipeline = background.composite([{ input: foreground, gravity: 'center' }]);
            } else {
                let position: any = 'center';
                if (job.localConfig?.focus) {
                    // Map focus string to sharp
                    const f = job.localConfig.focus;
                    if (f === 'top') position = 'top';
                    else if (f === 'bottom') position = 'bottom';
                    else if (f === 'attention') position = sharp.strategy.attention;
                    else if (f === 'entropy') position = sharp.strategy.entropy;
                    // ... others
                }
                pipeline.resize({ width: preset.width, height: preset.height, fit: preset.mode as any, position });
            }
        }

        // Format & Quality
        let targetFormat = preset?.format || config.globalOutput.format;
        if (targetFormat === 'auto') targetFormat = (metadata.hasAlpha && config.globalOutput.maintainTransparency) ? 'webp' : 'jpg';
        const targetQuality = config.globalOutput.quality || 80;

        if (targetFormat === 'webp') pipeline.webp({ quality: targetQuality });
        else if (targetFormat === 'jpg') pipeline.jpeg({ quality: targetQuality });
        else if (targetFormat === 'png') pipeline.png({ compressionLevel: 9, palette: targetQuality < 90 }); // Simple logic
        else if (targetFormat === 'avif') pipeline.avif({ quality: targetQuality });

        if (!config.globalOutput.removeMetadata) {
            pipeline.withMetadata();
        }

        const buffer = await pipeline.toBuffer();

        parentPort?.postMessage({
            type: 'estimate-result',
            size: buffer.length
        });

    } catch (error) {
        parentPort?.postMessage({ type: 'job-error', error: String(error) });
    }
}

async function processJob(job: ImageJob, config: BatchConfig) {
    try {
        // Notify started
        parentPort?.postMessage({ type: 'job-start', jobId: job.id });
        const sourceImage = sharp(job.sourcePath, { animated: true });
        // ... rest of existing logic

        const metadata = await sourceImage.metadata();

        // Auto-rotate once
        sourceImage.rotate();

        // Determine output list (Presets or fallback)
        const activePresets = config.targetPresets || [];

        // If no presets, use a "default" pass that acts like the old "Original" logic
        const passes = activePresets.length > 0 ? activePresets : ['default'];

        // Merge custom definitions if any
        const mergedPresets = { ...PRESETS };
        if (config.customDefinitions) {
            for (const def of config.customDefinitions) {
                mergedPresets[def.id] = def;
            }
        }

        const results: any[] = [];
        const outputDir = config.destinationFolder;
        await fs.mkdir(outputDir, { recursive: true });

        for (const presetId of passes) {
            // Clone pipeline for this pass
            let pipeline = sourceImage.clone();
            const preset = mergedPresets[presetId];

            // 2. Resize Logic (if preset exists)
            if (preset) {
                if (preset.width && preset.height) {
                    const fitMode = job.localConfig?.fit || 'cover';

                    if (fitMode === 'contain-blur') {
                        // Smart Blur Logic
                        // 1. Create blurred background (resized to cover)
                        const background = sourceImage.clone()
                            .resize({
                                width: preset.width,
                                height: preset.height,
                                fit: 'cover',
                                position: 'center'
                            })
                            .blur(50) // Strong blur
                            .modulate({ brightness: 0.9, saturation: 1.2 }); // Darken slightly + Pop colors

                        // 2. Resize main image to fit inside (contain)
                        const foreground = await sourceImage.clone()
                            .resize({
                                width: preset.width,
                                height: preset.height,
                                fit: 'inside'
                            })
                            .toBuffer();

                        // 3. Composite
                        pipeline = background.composite([{
                            input: foreground,
                            gravity: 'center'
                        }]);
                    } else {
                        // Default Cover Logic with Focus
                        let position: number | string = 'center';
                        const userFocus = job.localConfig?.focus;

                        if (userFocus) {
                            switch (userFocus) {
                                case 'top': position = 'top'; break;
                                case 'bottom': position = 'bottom'; break;
                                case 'left': position = 'left'; break;
                                case 'right': position = 'right'; break;
                                case 'top-left': position = 'left top'; break;
                                case 'top-right': position = 'right top'; break;
                                case 'bottom-left': position = 'left bottom'; break;
                                case 'bottom-right': position = 'right bottom'; break;
                                case 'center': position = 'center'; break;
                                case 'entropy': position = sharp.strategy.entropy; break;
                                case 'attention': position = sharp.strategy.attention; break;
                            }
                        }

                        pipeline.resize({
                            width: preset.width,
                            height: preset.height,
                            fit: 'cover', // Always cover for standard crop
                            position: position as any
                        });
                    }
                }
            } else if (presetId === 'default') {
                // Legacy Logic: Resize if huge
                const MAX_WIDTH = 1600;
                if (metadata.width && metadata.width > MAX_WIDTH) {
                    pipeline.resize({ width: MAX_WIDTH, withoutEnlargement: true });
                }
            }

            // 3. Format & Quality
            let targetFormat = preset?.format || config.globalOutput.format;
            if (targetFormat === 'auto') {
                targetFormat = (metadata.hasAlpha && config.globalOutput.maintainTransparency) ? 'webp' : 'jpg';
            }

            const targetQuality = config.globalOutput.quality || 80;

            // 4. Filename Construction
            const baseName = path.basename(job.sourcePath, path.extname(job.sourcePath));
            let suffix = preset?.suffix || '';

            let fileName = config.globalOutput.filenamePattern
                .replace('{name}', baseName)
                .replace('{w}', String(preset?.width || metadata.width))
                .replace('{h}', String(preset?.height || metadata.height));

            // Append preset suffix if it's not already covered by pattern logic or if we want to ensure uniqueness
            if (preset && !fileName.includes(suffix)) {
                fileName += suffix;
            }

            const outputPath = path.join(outputDir, `${fileName}.${targetFormat}`);

            // 5. Output Generation
            if (targetFormat === 'webp') {
                pipeline.webp({ quality: targetQuality, smartSubsample: true });
            } else if (targetFormat === 'jpg') {
                pipeline.jpeg({ quality: targetQuality, mozjpeg: true });
            } else if (targetFormat === 'png') {
                pipeline.png({ compressionLevel: 9, palette: targetQuality < 90 });
            } else if (targetFormat === 'avif') {
                pipeline.avif({ quality: targetQuality });
            } else if (targetFormat === 'gif') {
                const gifOpts = config.gifOptions || { colors: 256, dither: true, loop: 0 };
                pipeline.gif({
                    colours: gifOpts.colors,
                    dither: gifOpts.dither ? 1.0 : 0.0,
                    loop: gifOpts.loop,
                    effort: gifOpts.effort || 7
                });
            }

            if (!config.globalOutput.removeMetadata) {
                pipeline.withMetadata();
            }

            await pipeline.toFile(outputPath);

            // Collect stats
            const finalStats = await fs.stat(outputPath);
            results.push({
                outputPath,
                preset: presetId,
                size: finalStats.size
            });
        }

        // For now, just return the first result or a summary? 
        // The UI expects a single result currently. We'll update the store to handle this or just pass the first one for status.
        // Ideally, we'd report "N files generated".

        const mainResult = results[0];

        parentPort?.postMessage({
            type: 'job-complete',
            jobId: job.id,
            result: {
                outputPath: mainResult.outputPath,
                finalSizeBytes: mainResult.size,
                finalWidth: 0, // Todo: get from file if needed
                finalHeight: 0
            }
        });

    } catch (error) {
        parentPort?.postMessage({
            type: 'job-error',
            jobId: job.id,
            error: error instanceof Error ? error.message : String(error)
        });
    }
}

