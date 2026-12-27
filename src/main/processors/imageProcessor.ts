import sharp, { type Sharp } from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import { Blob } from 'node:buffer';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { removeBackground } from '@imgly/background-removal-node';
import { ImageJob, BatchConfig, CropPosition } from '../../shared/types';
import { PRESETS } from '../../shared/presets';
import { reserveOutputPath } from './outputPath';

// Resolve assets relative to the installed package, not process.cwd(). The
// latter changes depending on how the user launches the app and can point
// outside the installation, leaving the bundled model files unreachable.
const require = createRequire(import.meta.url);
const backgroundRemovalEntry = require.resolve('@imgly/background-removal-node');
const backgroundRemovalPublicPath = new URL('./', pathToFileURL(backgroundRemovalEntry)).href;

type StatusCallback = (message: any) => void;

function coverCropRect(sourceWidth: number, sourceHeight: number, targetWidth: number, targetHeight: number, position: CropPosition) {
    const sourceRatio = sourceWidth / sourceHeight;
    const targetRatio = targetWidth / targetHeight;
    const width = sourceRatio > targetRatio ? Math.max(1, Math.round(sourceHeight * targetRatio)) : sourceWidth;
    const height = sourceRatio > targetRatio ? sourceHeight : Math.max(1, Math.round(sourceWidth / targetRatio));
    const left = Math.round((sourceWidth - width) * Math.max(0, Math.min(1, position.x)));
    const top = Math.round((sourceHeight - height) * Math.max(0, Math.min(1, position.y)));
    return { left, top, width, height };
}

export async function processImageJob(job: ImageJob, config: BatchConfig, onStatus: StatusCallback) {
    let pendingOutput: string | undefined;
    try {
        // Notify started
        onStatus({ type: 'job-start', jobId: job.id });
        onStatus({ type: 'job-status', jobId: job.id, status: 'Preparing image' });

        let sourceImage: Sharp;

        // 0. BACKGROUND REMOVAL (if enabled)
        if (config.globalOutput.removeBackground) {
            onStatus({ type: 'job-status', jobId: job.id, status: 'Removing background...' });

            try {
                // Read file buffer for input
                const inputBuffer = await fs.readFile(job.sourcePath);
                const normalizedInput = await sharp(inputBuffer).png().toBuffer();
                const inputBlob = new Blob([Uint8Array.from(normalizedInput)], { type: 'image/png' });

                // Remove background
                // @ts-ignore - types for imgly might be loose
                const blob = await removeBackground(inputBlob, {
                    publicPath: backgroundRemovalPublicPath,
                    model: 'medium'
                });
                const arrayBuffer = await blob.arrayBuffer();
                const pngBuffer = Buffer.from(arrayBuffer);

                // Create sharp instance from the new PNG buffer
                sourceImage = sharp(pngBuffer, { animated: true });
            } catch (err: any) {
                // Throw explicit error to be caught by main catch block
                throw new Error(`Background Removal Failed: ${err.message || String(err)}`);
            }
        } else {
            sourceImage = sharp(job.sourcePath, { animated: true });
        }

        const metadata = await sourceImage.metadata();

        // Auto-rotate once
        sourceImage.rotate();

        const cropPosition = job.localConfig?.cropPosition;
        const cropSource = cropPosition ? await sourceImage.clone().toBuffer() : undefined;
        const cropMetadata = cropSource ? await sharp(cropSource, { animated: true }).metadata() : undefined;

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
            let pipeline = cropSource ? sharp(cropSource, { animated: true }) : sourceImage.clone();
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
                        if (cropSource && cropMetadata?.width && (cropMetadata.pageHeight || cropMetadata.height)) {
                            const cropHeight = cropMetadata.pageHeight || cropMetadata.height || 0;
                            const rect = coverCropRect(cropMetadata.width, cropHeight, preset.width, preset.height, cropPosition!);
                            pipeline = sharp(cropSource, { animated: true })
                                .extract(rect)
                                .resize({ width: preset.width, height: preset.height, fit: 'fill' });
                        } else {
                            // Default Cover Logic with Focus
                            let resizePosition: number | string = 'center';
                            const userFocus = job.localConfig?.focus;

                            if (userFocus) {
                                switch (userFocus) {
                                    case 'top': resizePosition = 'top'; break;
                                    case 'bottom': resizePosition = 'bottom'; break;
                                    case 'left': resizePosition = 'left'; break;
                                    case 'right': resizePosition = 'right'; break;
                                    case 'top-left': resizePosition = 'left top'; break;
                                    case 'top-right': resizePosition = 'right top'; break;
                                    case 'bottom-left': resizePosition = 'left bottom'; break;
                                    case 'bottom-right': resizePosition = 'right bottom'; break;
                                    case 'center': resizePosition = 'center'; break;
                                    case 'entropy': resizePosition = sharp.strategy.entropy; break;
                                    case 'attention': resizePosition = sharp.strategy.attention; break;
                                }
                            }

                            pipeline.resize({
                                width: preset.width,
                                height: preset.height,
                                fit: 'cover', // Always cover for standard crop
                                position: resizePosition as any
                            });
                        }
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
                targetFormat = (metadata.hasAlpha || config.globalOutput.removeBackground) && config.globalOutput.maintainTransparency ? 'webp' : 'jpg';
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

            // Add BG removed indicator if active
            if (config.globalOutput.removeBackground) {
                fileName += '_nobg';
            }

            const outputPath = await reserveOutputPath(outputDir, `${fileName}.${targetFormat}`);
            pendingOutput = outputPath;

            // 5. Output Generation
            onStatus({ type: 'job-status', jobId: job.id, status: 'Resizing and saving image' });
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

            // Read output stats and dimensions from the actual generated file.
            onStatus({ type: 'job-status', jobId: job.id, status: 'Finalizing output' });
            const [finalStats, outputMetadata] = await Promise.all([
                fs.stat(outputPath),
                sharp(outputPath).metadata()
            ]);
            results.push({
                outputPath,
                preset: presetId,
                size: finalStats.size,
                width: outputMetadata.width,
                height: outputMetadata.height
            });
            pendingOutput = undefined;
        }

        const mainResult = results[0];

        onStatus({
            type: 'job-complete',
            jobId: job.id,
            result: {
                outputPath: mainResult.outputPath,
                finalSizeBytes: mainResult.size,
                finalWidth: mainResult.width,
                finalHeight: mainResult.height
            }
        });

    } catch (error) {
        onStatus({
            type: 'job-error',
            jobId: job.id,
            error: error instanceof Error ? error.message : String(error)
        });
    } finally {
        if (pendingOutput) await fs.unlink(pendingOutput).catch(() => undefined);
    }
}

export async function estimateImageSize(job: ImageJob, config: BatchConfig, onStatus: StatusCallback) {
    try {
        const sourceImage = sharp(job.sourcePath);
        const metadata = await sourceImage.metadata();
        sourceImage.rotate(); // Auto-rotate

        // Use first preset or default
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
            if (fitMode === 'contain-blur') {
                const background = sourceImage.clone()
                    .resize({ width: preset.width, height: preset.height, fit: 'cover', position: 'center' })
                    .blur(50).modulate({ brightness: 0.9, saturation: 1.2 });
                const foreground = await sourceImage.clone()
                    .resize({ width: preset.width, height: preset.height, fit: 'inside' }).toBuffer();
                pipeline = background.composite([{ input: foreground, gravity: 'center' }]);
            } else if (job.localConfig?.cropPosition) {
                const orientedBuffer = await sourceImage.clone().toBuffer();
                const orientedMetadata = await sharp(orientedBuffer, { animated: true }).metadata();
                const sourceHeight = orientedMetadata.pageHeight || orientedMetadata.height || 0;
                if (orientedMetadata.width && sourceHeight) {
                    const rect = coverCropRect(orientedMetadata.width, sourceHeight, preset.width, preset.height, job.localConfig.cropPosition);
                    pipeline = sharp(orientedBuffer, { animated: true }).extract(rect).resize({ width: preset.width, height: preset.height, fit: 'fill' });
                }
            } else {
                let position: any = 'center';
                if (job.localConfig?.focus) {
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
        else if (targetFormat === 'png') pipeline.png({ compressionLevel: 9, palette: targetQuality < 90 });
        else if (targetFormat === 'avif') pipeline.avif({ quality: targetQuality });

        if (!config.globalOutput.removeMetadata) {
            pipeline.withMetadata();
        }

        const buffer = await pipeline.toBuffer();

        onStatus({
            type: 'estimate-result',
            size: buffer.length
        });

    } catch (error) {
        onStatus({ type: 'job-error', error: String(error) });
    }
}
