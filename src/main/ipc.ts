import { ipcMain, dialog, BrowserWindow, app } from 'electron';
import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { Worker } from 'worker_threads';
import { ImageMetadata, ImageJob, BatchConfig, SecurePackJob, PackSettings, GifCreationConfig } from '../shared/types';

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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function registerIpcHandlers(mainWindow?: BrowserWindow) {

    // 1. Select Files
    ipcMain.handle('select-files', async () => {
        const result = await dialog.showOpenDialog({
            properties: ['openFile', 'multiSelections'],
            filters: [
                { name: 'Media', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'mp4', 'webm', 'mov'] }
            ]
        });
        return result.filePaths;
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

            if (isVideo) {
                return new Promise(async (resolve, reject) => {
                    const thumbDir = path.join(app.getPath('userData'), 'thumbnails');
                    await fs.mkdir(thumbDir, { recursive: true });
                    const thumbName = `${path.basename(filePath, ext)}_${Date.now()}.jpg`;
                    const thumbPath = path.join(thumbDir, thumbName);

                    ffmpeg(filePath)
                        .on('error', (err: any) => {
                            console.error('Thumbnail generation failed:', err);
                            // Proceed without thumbnail
                            resolveMetadata(null);
                        })
                        .on('end', () => {
                            resolveMetadata(thumbPath);
                        })
                        .screenshots({
                            count: 1,
                            filename: thumbName,
                            folder: thumbDir,
                            size: '320x?'
                        });

                    function resolveMetadata(thumbnail: string | null) {
                        ffmpeg.ffprobe(filePath, async (err: any, metadata: any) => {
                            if (err) return reject(err);
                            const stream = metadata.streams.find((s: any) => s.codec_type === 'video');
                            const stats = await fs.stat(filePath);

                            resolve({
                                width: stream?.width || 0,
                                height: stream?.height || 0,
                                sizeBytes: stats.size,
                                format: ext.replace('.', ''),
                                hasTransparency: false,
                                isAnimated: true,
                                duration: metadata.format.duration,
                                fps: stream?.r_frame_rate ? (() => {
                                    const parts = stream.r_frame_rate.split('/');
                                    return parts.length === 2 ? parseInt(parts[0]) / parseInt(parts[1]) : 30;
                                })() : 30,
                                thumbnailPath: thumbnail || undefined
                            });
                        });
                    }
                });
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
                    height: metadata.height || 0,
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

    // 3. Start Batch
    ipcMain.handle('start-batch', async (event, jobs: ImageJob[], config: BatchConfig) => {
        console.log('Starting batch with', jobs.length, 'jobs');

        const workerPath = path.join(__dirname, 'worker.js');
        console.log('Spawning worker at', workerPath);

        // @ts-ignore
        const worker = new Worker(workerPath, { type: 'module' });

        const window = mainWindow || BrowserWindow.fromWebContents(event.sender);

        worker.on('message', (msg) => {
            if (msg.type === 'job-start' || msg.type === 'job-complete' || msg.type === 'job-error') {
                window?.webContents.send('batch-progress', msg);
            }
        });

        worker.on('error', (err) => {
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
