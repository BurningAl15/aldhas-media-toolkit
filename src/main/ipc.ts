import { ipcMain, dialog, BrowserWindow, app, shell } from 'electron';
import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { Worker } from 'worker_threads';
import { ImageMetadata, ImageJob, BatchConfig, SecurePackJob, PackSettings, GifCreationConfig } from '../shared/types';
import { getMediaBinaries } from './mediaBinaries';
import { encodeMediaFilesAsBase64, exportBase64Batch, inspectBase64Media, saveBase64Payload } from './modules/base64';
import {
    downloadWhisperModel,
    extractVideoFrames,
    formatTranscript,
    getTranscriptionSetup,
    setWhisperModelPath,
    setWhisperPath,
    transcribeVideo,
    TranscriptSegment,
} from './modules/videoReview';

import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ffmpeg = require('fluent-ffmpeg');
const mediaBinaries = getMediaBinaries();
ffmpeg.setFfmpegPath(mediaBinaries.ffmpeg);
ffmpeg.setFfprobePath(mediaBinaries.ffprobe);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function registerIpcHandlers(mainWindow?: BrowserWindow) {

    // 1. Select Files
    ipcMain.handle('select-files', async () => {
        const result = await dialog.showOpenDialog({
            properties: ['openFile', 'multiSelections'],
            filters: [
                { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif'] },
                { name: 'GIFs', extensions: ['gif'] },
                { name: 'Videos', extensions: ['mp4', 'webm', 'mov', 'mkv'] },
                { name: 'Audio', extensions: ['mp3', 'aac', 'wav', 'ogg', 'm4a'] },
                { name: 'All supported media', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'mp4', 'webm', 'mov', 'mkv', 'mp3', 'aac', 'wav', 'ogg', 'm4a'] }
            ]
        });
        return result.filePaths;
    });

    ipcMain.handle('video-review:select-video', async () => {
        const result = await dialog.showOpenDialog({
            properties: ['openFile'],
            filters: [{ name: 'Video', extensions: ['mp4', 'webm', 'mov', 'mkv', 'm4v'] }],
        });
        return result.filePaths[0] || null;
    });

    ipcMain.handle('video-review:extract-frames', async (_, videoPath: string, destination: string, interval: number, format: 'jpg' | 'png') =>
        extractVideoFrames(videoPath, destination, interval, format));

    ipcMain.handle('base64:inspect', async (_, input: string) => inspectBase64Media(input));

    ipcMain.handle('base64:save', async (_, input: string, suggestedName: string) => {
        const info = await inspectBase64Media(input);
        const suggestedStem = path.parse(path.basename(suggestedName || 'media')).name || 'media';
        const result = await dialog.showSaveDialog({
            defaultPath: suggestedStem + '.' + info.extension,
            filters: [{ name: info.format, extensions: [info.extension] }],
        });
        if (result.canceled || !result.filePath) return null;
        const parsed = path.parse(result.filePath);
        const outputExtension = '.' + info.extension;
        const outputPath = path.extname(result.filePath).toLowerCase() === outputExtension
            ? result.filePath
            : path.join(parsed.dir, parsed.name + outputExtension);
        await saveBase64Payload(input, outputPath);
        return outputPath;
    });

    ipcMain.handle('base64:export-batch', async (_, items: Array<{ input: string; name: string }>, destination: string) =>
        exportBase64Batch(items, destination));

    ipcMain.handle('base64:encode-files', async (_, paths: string[], destination: string, useDataUrl: boolean) =>
        encodeMediaFilesAsBase64(paths, destination, useDataUrl));

    ipcMain.handle('video-review:setup', () => getTranscriptionSetup());

    ipcMain.handle('video-review:choose-whisper', async () => {
        const result = await dialog.showOpenDialog({ properties: ['openFile'], title: 'Selecciona whisper-cli' });
        if (!result.filePaths[0]) return getTranscriptionSetup();
        await setWhisperPath(result.filePaths[0]);
        return getTranscriptionSetup();
    });

    ipcMain.handle('video-review:choose-model', async () => {
        const result = await dialog.showOpenDialog({
            properties: ['openFile'],
            title: 'Selecciona el modelo local de Whisper',
            filters: [{ name: 'Modelo Whisper', extensions: ['bin'] }],
        });
        if (!result.filePaths[0]) return getTranscriptionSetup();
        await setWhisperModelPath(result.filePaths[0]);
        return getTranscriptionSetup();
    });

    ipcMain.handle('video-review:download-model', async (event) => {
        const modelPath = await downloadWhisperModel(percent => {
            if (!event.sender.isDestroyed()) event.sender.send('video-review:setup-progress', { phase: 'download-model', percent });
        });
        return { ...(await getTranscriptionSetup()), modelPath };
    });

    ipcMain.handle('video-review:transcribe', async (event, videoPath: string, language?: string) => transcribeVideo(videoPath, (message, percent) => {
        if (!event.sender.isDestroyed()) event.sender.send('video-review:transcription-progress', { message, percent });
    }, language));

    ipcMain.handle('video-review:save-transcript', async (_, fileName: string, segments: TranscriptSegment[], format: 'txt' | 'srt') => {
        const result = await dialog.showSaveDialog({
            defaultPath: `${path.parse(fileName).name}.${format}`,
            filters: [{ name: format.toUpperCase(), extensions: [format] }],
        });
        if (!result.filePath || result.canceled) return null;
        await fs.writeFile(result.filePath, formatTranscript(segments, format), 'utf8');
        return result.filePath;
    });

    // 1b. Select Folder
    ipcMain.handle('select-folder', async () => {
        const result = await dialog.showOpenDialog({
            properties: ['openDirectory']
        });
        return result.filePaths[0] || null;
    });

    // 1c. Generic Open File (for SecurePack etc)
    ipcMain.handle('dialog:openFile', async (_, options: Electron.OpenDialogOptions) => {
        const result = await dialog.showOpenDialog({
            properties: ['openFile'],
            filters: options?.filters
        });
        return result.filePaths[0] || null;
    });

    // New IPC handler for export functionality
    ipcMain.handle('export-batch', async (event, jobs: ImageJob[], destination: string) => {
        console.log('Sidebar: Export clicked. Jobs:', jobs.length, 'Destination:', destination);
        if (jobs.length === 0) {
            console.warn('Sidebar: No jobs to export');
            return;
        }
        if (!destination) {
            console.warn('Sidebar: No destination selected');
            return;
        }
    });

    // 2. Scan Image/Video (Get Metadata)
    ipcMain.handle('scan-image', async (_, filePath: string): Promise<ImageMetadata> => {
        try {
            const ext = path.extname(filePath).toLowerCase();
            const isVideo = ['.mp4', '.webm', '.mov', '.mkv'].includes(ext);
            const isAudio = ['.mp3', '.aac', '.wav', '.ogg', '.m4a'].includes(ext);

            if (isVideo || isAudio) {
                const { scanMedia } = await import('./processors/ffmpegProcessor');
                const metadata = await scanMedia(filePath);

                let thumbPath: string | undefined;

                if (isVideo) {
                    const thumbDir = path.join(app.getPath('userData'), 'thumbnails');
                    await fs.mkdir(thumbDir, { recursive: true });
                    const thumbName = `${path.basename(filePath, ext)}_${Date.now()}.jpg`;
                    thumbPath = path.join(thumbDir, thumbName);

                    try {
                        await new Promise<void>((resolve, reject) => {
                            ffmpeg(filePath)
                                .on('error', reject)
                                .on('end', () => resolve())
                                .screenshots({
                                    count: 1,
                                    filename: thumbName,
                                    folder: thumbDir,
                                    size: '320x?'
                                });
                        });
                    } catch (e) {
                        console.error('Thumbnail failed', e);
                        thumbPath = undefined;
                    }
                }

                const stats = await fs.stat(filePath);

                return {
                    width: metadata.width,
                    height: metadata.height,
                    sizeBytes: stats.size,
                    format: metadata.format,
                    hasTransparency: false,
                    isAnimated: isVideo, // Audio is technically not animated in the visual sense
                    duration: metadata.duration,
                    fps: metadata.fps,
                    thumbnailPath: thumbPath
                };
            } else {
                // Image Logic (Existing)
                const metadata = await sharp(filePath, { animated: true }).metadata();
                const stats = await fs.stat(filePath);
                const isAnimated = metadata.pages ? metadata.pages > 1 : false;

                let duration: number | undefined;
                let fps: number | undefined;

                if (isAnimated && metadata.delay) {
                    const totalDelay = metadata.delay.reduce((a, b) => a + b, 0);
                    duration = totalDelay / 1000;
                    // Generic FPS based on average delay handling
                    const avgDelay = totalDelay / (metadata.pages || 1);
                    fps = avgDelay > 0 ? Math.round(1000 / avgDelay) : undefined;
                }

                return {
                    width: metadata.width || 0,
                    // Sharp reports animated GIF height as the full vertically
                    // stacked frame buffer. For the UI, report one frame's size.
                    height: metadata.pageHeight || (isAnimated && metadata.pages && metadata.pages > 1
                        ? Math.round((metadata.height || 0) / metadata.pages)
                        : metadata.height || 0),
                    sizeBytes: stats.size,
                    format: metadata.format || 'unknown',
                    hasTransparency: metadata.hasAlpha || false,
                    isAnimated: isAnimated,
                    pages: metadata.pages,
                    duration,
                    fps
                };
            }
        } catch (error) {
            console.error(`Failed to scan file: ${filePath}`, error);
            throw new Error(`Failed to scan file: ${error}`);
        }
    });

    ipcMain.handle('prepare-video-preview', async (_, filePath: string): Promise<string> => {
        const { createCompatibleVideoPreview } = await import('./processors/ffmpegProcessor');
        const cacheDirectory = path.join(app.getPath('userData'), 'video-preview-cache');
        return createCompatibleVideoPreview(filePath, cacheDirectory);
    });

    // 3. Start Batch
    ipcMain.handle('start-batch', async (event, jobs: ImageJob[], config: BatchConfig) => {
        console.log('Starting batch with', jobs.length, 'jobs');

        const workerPath = path.join(__dirname, 'worker.js');
        console.log('Spawning worker at', workerPath);

        // @ts-ignore
        const worker = new Worker(workerPath, { type: 'module' });

        const window = mainWindow || BrowserWindow.fromWebContents(event.sender);

        worker.on('message', (msg) => {
            if (['job-start', 'job-status', 'job-progress', 'job-warning', 'job-complete', 'job-error'].includes(msg.type)) {
                window?.webContents.send('batch-progress', msg);
            }
        });

        worker.on('error', (err: any) => {
            console.error('Worker error:', err);
            // Notify UI of the specific error
            for (const job of jobs) {
                window?.webContents.send('batch-progress', {
                    type: 'job-error',
                    jobId: job.id,
                    error: err.message || String(err)
                });
            }
        });

        worker.on('exit', (code) => {
            console.log('Worker exited with code', code);
            if (code !== 0) {
                // If worker crashes, notify pending jobs or send a general error
                for (const job of jobs) {
                    window?.webContents.send('batch-progress', {
                        type: 'job-error',
                        jobId: job.id,
                        error: `Worker Process Crashed (Exit Code: ${code}). Please check logs.`
                    });
                }
            }
        });

        for (const job of jobs) {
            worker.postMessage({ type: 'process-job', job, config });
        }
    });

    // 4. Estimate Size
    ipcMain.handle('estimate-size', async (event, job: ImageJob, config: BatchConfig) => {
        const workerPath = path.join(__dirname, 'worker.js');
        // @ts-ignore
        const worker = new Worker(workerPath, { type: 'module' });

        return new Promise<number>((resolve, reject) => {
            worker.on('message', (msg) => {
                if (msg.type === 'estimate-result') {
                    resolve(msg.size);
                    worker.terminate();
                } else if (msg.type === 'job-error') {
                    console.error('Estimate error:', msg.error);
                    resolve(0);
                    worker.terminate();
                }
            });

            worker.on('error', (err) => {
                console.error('Worker error:', err);
                resolve(0);
                worker.terminate();
            });

            worker.postMessage({ type: 'estimate', job, config });
        });
    });

    // 5. Start Secure Pack
    ipcMain.handle('open-licenses', async () => {
        const folder = app.isPackaged ? path.join(process.resourcesPath, 'licenses') : path.join(app.getAppPath(), 'build/licenses');
        const problem = await shell.openPath(folder);
        if (problem) throw new Error(problem);
    });

    ipcMain.handle('start-secure-pack', async (event, job: SecurePackJob, outputIpzPath: string, password: string, settings: PackSettings) => {
        const { runSecurePack } = await import('./modules/securePack/index');
        const window = mainWindow || BrowserWindow.fromWebContents(event.sender);

        if (window) {
            runSecurePack(job, outputIpzPath, password, settings, window);
        }
    });

    // 6. Unlock Secure Pack
    ipcMain.handle('unlock-secure-pack', async (event, inputIpz: string, outputDir: string, password: string) => {
        const { unlockSecurePack } = await import('./modules/securePack/decrypt');
        const window = mainWindow || BrowserWindow.fromWebContents(event.sender);

        if (window) {
            unlockSecurePack(inputIpz, outputDir, password, window);
        }
    });

    // 7. Scan Directory (Smart Analysis)
    ipcMain.handle('scan-directory', async (event, dirPath: string) => {
        const stats = {
            totalFiles: 0,
            totalSize: 0,
            imageCount: 0,
            videoCount: 0,
            otherCount: 0,
            images: [] as string[],
            videos: [] as string[]
        };

        async function recursiveScan(dir: string) {
            const dirents = await fs.readdir(dir, { withFileTypes: true });
            for (const dirent of dirents) {
                const res = path.resolve(dir, dirent.name);
                if (dirent.isDirectory()) {
                    await recursiveScan(res);
                } else {
                    stats.totalFiles++;
                    const s = await fs.stat(res);
                    stats.totalSize += s.size;

                    const ext = path.extname(res).toLowerCase();
                    if (['.jpg', '.jpeg', '.png', '.webp', '.avif'].includes(ext)) {
                        stats.imageCount++;
                        stats.images.push(res);
                    } else if (['.mp4', '.mov', '.webm', '.mkv'].includes(ext)) {
                        stats.videoCount++;
                        stats.videos.push(res);
                    } else {
                        stats.otherCount++;
                    }
                }
            }
        }

        try {
            await recursiveScan(dirPath);
            return stats;
        } catch (error) {
            console.error('Scan failed:', error);
            throw error;
        }
    });

    // 8. Create GIF & 9. Extract GIF Frames
    // Integrated into 'start-batch' via worker dispatcher. Legacy handlers removed.
}
