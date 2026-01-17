import { ipcMain, dialog, BrowserWindow, app } from 'electron';
import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { Worker } from 'worker_threads';
import { ImageMetadata, ImageJob, BatchConfig } from '../shared/types';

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
                const metadata = await sharp(filePath).metadata();
                const stats = await fs.stat(filePath);
                const isAnimated = metadata.pages ? metadata.pages > 1 : false;

                return {
                    width: metadata.width || 0,
                    height: metadata.height || 0,
                    sizeBytes: stats.size,
                    format: metadata.format || 'unknown',
                    hasTransparency: metadata.hasAlpha || false,
                    isAnimated: isAnimated,
                    pages: metadata.pages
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
        });

        worker.on('exit', (code) => {
            console.log('Worker exited with code', code);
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
}
