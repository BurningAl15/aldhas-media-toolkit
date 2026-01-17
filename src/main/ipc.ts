import { ipcMain, dialog, BrowserWindow } from 'electron';
import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { Worker } from 'worker_threads';
import { ImageMetadata, ImageJob, BatchConfig } from '../shared/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function registerIpcHandlers(mainWindow?: BrowserWindow) {

    // 1. Select Files
    ipcMain.handle('select-files', async () => {
        const result = await dialog.showOpenDialog({
            properties: ['openFile', 'multiSelections'],
            filters: [
                { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif'] }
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

    // 2. Scan Image (Get Metadata)
    ipcMain.handle('scan-image', async (_, filePath: string): Promise<ImageMetadata> => {
        try {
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
        } catch (error) {
            console.error(`Failed to scan image: ${filePath}`, error);
            throw new Error(`Failed to scan image: ${error}`);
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
