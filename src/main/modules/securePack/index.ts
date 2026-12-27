import { BrowserWindow, app } from 'electron';
import { PackSettings, SecurePackJob, ImageJob, BatchConfig } from '../../../shared/types';
import archiver from 'archiver';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import os from 'os';
import { Worker } from 'worker_threads';
import { pathToFileURL } from 'url';
import { Transform } from 'stream';

// Helper: Determine worker path correctly for Prod/Dev
function getWorkerPath() {
    // In production (ASAR), __dirname is .../resources/app.asar/dist-electron/main/modules/securePack
    // Worker is at .../resources/app.asar/dist-electron/main/worker.js

    // In dev: .../dist-electron/main/modules/securePack
    // Worker: .../dist-electron/main/worker.js

    // So usually it is 2 levels up from current file's directory if structure is preserved
    // But due to bundling, importing this file might place it in same dir as main entry?
    // Let's rely on app.getAppPath() 

    const isDev = !app.isPackaged;
    if (isDev) {
        return path.join(app.getAppPath(), 'dist-electron/main/worker.js');
    } else {
        return path.join(process.resourcesPath, 'app.asar/dist-electron/main/worker.js');
    }
}

// Optimization Config Mapping
function getOptimizationConfig(file: string, settings: PackSettings): BatchConfig {
    const ext = path.extname(file).toLowerCase();
    const isVideo = ['.mp4', '.mov', '.webm', '.mkv', '.m4v'].includes(ext);
    const isImage = ['.jpg', '.jpeg', '.png', '.webp', '.avif'].includes(ext);

    const config: BatchConfig = {
        id: 'secure-pack-temp-' + Date.now(),
        destinationFolder: os.tmpdir(), // Temp output
        targetPresets: [],
        globalOutput: {
            format: settings.keepOriginalExtension ? 'auto' : (isVideo ? 'auto' : 'webp'), // Default images to WebP if not keeping original
            quality: settings.optimization.images === 'lossless' ? 100 : (settings.optimization.images === 'aggressive' ? 60 : 80),
            removeMetadata: true,
            maintainTransparency: true,
            filenamePattern: '{name}_opt'
        },
        strategy: 'overwrite'
    };

    if (isVideo) {
        let bitrate = '2500k';
        if (settings.optimization.videos === 'small') bitrate = '1000k';
        if (settings.optimization.videos === 'copy') bitrate = 'copy'; // Special handling needed? No, worker needs valid bitrate or logic.

        config.videoOptions = {
            format: 'mp4',
            bitrate: bitrate === 'copy' ? '5000k' : bitrate, // If copy, we shouldn't be optimizing really. Logic below should skip.
            removeAudio: false
        };
    }

    return config;
}

export async function runSecurePack(
    job: SecurePackJob,
    outputIpzPath: string,
    password: string,
    settings: PackSettings,
    window: BrowserWindow
) {
    console.log(`[SecurePack] Starting job ${job.id}`);

    // Notify Start
    job.progress.indeterminate = true;
    job.progress.currentStage = 'Analyzing...';
    window.webContents.send('secure-pack-progress', { ...job, status: 'scanning' });

    let worker: Worker | null = null;
    let output: fs.WriteStream | undefined;
    let createdOutput = false;
    let complete = false;
    const tempFilesToDelete: string[] = [];
    try {
        const sourceRoot = await fs.promises.realpath(job.sourceRoot);
        const outputParent = await fs.promises.realpath(path.dirname(outputIpzPath));
        const relativeOutput = path.relative(sourceRoot, path.join(outputParent, path.basename(outputIpzPath)));
        if (relativeOutput && !relativeOutput.startsWith(`..${path.sep}`) && relativeOutput !== '..' && !path.isAbsolute(relativeOutput)) {
            throw new Error('El archivo de salida debe estar fuera de la carpeta de origen.');
        }
        // Never truncate an existing archive, even if its name was selected in
        // the save dialog. The caller can choose another name explicitly.
        const reserved = await fs.promises.open(outputIpzPath, 'wx');
        createdOutput = true;
        output = reserved.createWriteStream();
        // Attach an error listener immediately; finalization installs its own
        // rejection handler below after input scanning finishes.
        let outputError: Error | undefined;
        output.on('error', error => { outputError = error; });
        // 0. Worker Setup
        const workerPath = getWorkerPath();
        console.log('[SecurePack] Worker Path:', workerPath);
        worker = new Worker(workerPath);

        // Track temps
        // 2. Encryption Setup
        // Derive key: scrypt(password, salt, 32) -> AES-256 key
        const salt = crypto.randomBytes(16);
        const iv = crypto.randomBytes(12); // GCM standard IV size
        const key = await new Promise<Buffer>((resolve, reject) => {
            crypto.scrypt(password, salt, 32, (err, derivedKey) => {
                if (err) reject(err);
                // @ts-ignore
                else resolve(derivedKey);
            });
        });

        const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

        // Custom Header: [Magic:4][Version:1][Salt:16][IV:12] = 33 bytes
        const MAGIC = Buffer.from('IPZ1'); // Legacy SecurePack archive format marker, version 1
        const VERSION = Buffer.from([1]);
        const header = Buffer.concat([MAGIC, VERSION, salt, iv]);

        output.write(header);

        // 3. Archive
        const archive = archiver('zip', {
            zlib: { level: settings.optimization.videos === 'copy' ? 1 : 9 }
        });
        archive.on('progress', (progress: any) => {
            const total = Number(progress.entries?.total);
            const completed = Number(progress.entries?.processed);
            if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(completed)) return;
            job.progress.percent = 85 + Math.min(14, Math.floor((completed / total) * 14));
            job.progress.indeterminate = false;
            job.progress.currentStage = 'Encrypting archive...';
            window.webContents.send('secure-pack-progress', { ...job, status: 'encrypting' });
        });

        // Pipeline: Archive -> Cipher -> File
        archive.pipe(cipher).pipe(output, { end: false });

        // 4. Scan
        const files: string[] = [];
        async function scan(dir: string) {
            const dirents = await fs.promises.readdir(dir, { withFileTypes: true });
            for (const dirent of dirents) {
                const res = path.resolve(dir, dirent.name);
                if (dirent.isDirectory()) {
                    await scan(res);
                } else {
                    files.push(res);
                    if (files.length % 25 === 0) {
                        job.progress.currentFile = path.relative(job.sourceRoot, res);
                        job.progress.currentStage = 'Analyzing...';
                        job.progress.indeterminate = true;
                        window.webContents.send('secure-pack-progress', { ...job, status: 'scanning' });
                    }
                }
            }
        }
        await scan(job.sourceRoot);

        job.progress.totalFiles = files.length;
        job.stats.originalSize = 0;
        job.progress.currentStage = 'Analyzing...';
        job.progress.indeterminate = true;

        // Calculate initial size
        for (const [index, f] of files.entries()) {
            const s = await fs.promises.stat(f);
            job.stats.originalSize += s.size;
            if ((index + 1) % 25 === 0) {
                job.progress.currentFile = path.relative(job.sourceRoot, f);
                window.webContents.send('secure-pack-progress', { ...job, status: 'scanning' });
            }
        }

        job.progress.indeterminate = false;
        window.webContents.send('secure-pack-progress', { ...job, status: 'optimizing' });

        // 5. Process Files
        let processed = 0;
        let savedBytes = 0;
        const finalSizeEstimate = 0; // Hard to know yet

        for (const file of files) {
            const relPath = path.relative(job.sourceRoot, file);
            const ext = path.extname(file).toLowerCase();
            const originalStats = await fs.promises.stat(file);

            job.progress.currentFile = relPath;
            job.progress.percent = files.length ? Math.floor((processed / files.length) * 85) : 0;
            job.progress.indeterminate = false;
            window.webContents.send('secure-pack-progress', { ...job });

            // Determine if optimizable
            const isVideo = ['.mp4', '.mov', '.webm', '.mkv'].includes(ext);
            const isImage = ['.jpg', '.jpeg', '.png', '.webp', '.avif'].includes(ext);
            const shouldOptimizeVideo = isVideo && settings.optimization.videos !== 'copy';
            const shouldOptimizeImage = isImage; // Always try unless strict raw mode (not imp yet)

            if (shouldOptimizeVideo || shouldOptimizeImage) {
                job.progress.currentStage = `Optimizing ${path.basename(file)}...`;
                job.progress.indeterminate = true;
                window.webContents.send('secure-pack-progress', { ...job, status: 'optimizing' });
            }

            let streamToAdd: fs.ReadStream;
            let finalFilePath = file;
            let tempFile: string | null = null;

            if (shouldOptimizeImage || shouldOptimizeVideo) {
                try {
                    // Notify "Optimizing [filename]"
                    job.progress.currentStage = `Optimizing ${path.basename(file)}...`;
                    window.webContents.send('secure-pack-progress', { ...job });

                    // Prepare Job
                    const config = getOptimizationConfig(file, settings);
                    const tempId = crypto.randomUUID();
                    const processJob: ImageJob = {
                        id: tempId,
                        sourcePath: file,
                        type: isVideo ? 'video' : 'image',
                        status: 'pending',
                        originalMetadata: {
                            width: 0, height: 0, sizeBytes: originalStats.size,
                            format: ext.slice(1), hasTransparency: false
                        }
                    };

                    // Run Worker Promise with Timeout
                    const result = await new Promise<any>((resolve, reject) => {
                        const timeoutDuration = isVideo ? 600000 : 60000; // 10 min for Video, 1 min for Image

                        const timeout = setTimeout(() => {
                            worker?.off('message', handler);
                            reject(new Error(`Optimization Timeout (${timeoutDuration / 1000}s)`));
                        }, timeoutDuration);

                        const handler = (msg: any) => {
                            if (msg.jobId === tempId && msg.type === 'job-status') {
                                job.progress.currentStage = msg.status || `Optimizing ${path.basename(file)}...`;
                                job.progress.percent = Math.max(job.progress.percent, Math.floor((processed / files.length) * 85));
                                job.progress.indeterminate = true;
                                window.webContents.send('secure-pack-progress', { ...job, status: 'optimizing' });
                            } else if (msg.jobId === tempId && msg.type === 'job-progress' && Number.isFinite(msg.percent)) {
                                const withinFile = Math.max(0, Math.min(99, msg.percent)) / 100;
                                job.progress.currentStage = msg.status || `Optimizing ${path.basename(file)}...`;
                                job.progress.percent = Math.floor(((processed + withinFile) / Math.max(1, files.length)) * 85);
                                job.progress.indeterminate = false;
                                window.webContents.send('secure-pack-progress', { ...job, status: 'optimizing' });
                            }
                            if (msg.type === 'job-complete' && msg.jobId === tempId) {
                                clearTimeout(timeout);
                                worker?.off('message', handler);
                                resolve(msg.result);
                            } else if (msg.type === 'job-error' && msg.jobId === tempId) {
                                clearTimeout(timeout);
                                worker?.off('message', handler);
                                reject(msg.error);
                            }
                        };
                        worker?.on('message', handler);
                        worker?.postMessage({ type: 'process-job', job: processJob, config });
                    });

                    // Check Result
                    if (result && result.outputPath) {
                        const optimizedStats = await fs.promises.stat(result.outputPath);

                        // Rule: MUST be smaller than original to be worth it
                        if (optimizedStats.size >= originalStats.size) {
                            console.log(`[SecurePack] Optimization skipped (result larger/same): ${relPath} (${optimizedStats.size} >= ${originalStats.size})`);
                            await fs.promises.unlink(result.outputPath).catch(() => { }); // Delete temp
                        } else {
                            // Good optimization
                            tempFile = result.outputPath;
                            finalFilePath = result.outputPath;
                            savedBytes += (originalStats.size - optimizedStats.size);
                        }
                    }

                } catch (err) {
                    console.warn(`[SecurePack] Optimization failed for ${relPath}, using original.`, err);
                    if (settings.stopOnError) throw err;
                }
            }

            // Notify "Archiving [filename]"
            job.progress.currentStage = `Archiving ${path.basename(file)}...`;
            job.progress.indeterminate = false;
            window.webContents.send('secure-pack-progress', { ...job });

            // Add to Archive
            let entryName = relPath;
            if (tempFile && !settings.keepOriginalExtension) {
                const newExt = path.extname(tempFile);
                const oldExt = path.extname(relPath);
                if (newExt !== oldExt) {
                    entryName = relPath.slice(0, -oldExt.length) + newExt;
                }
            }

            archive.file(finalFilePath, { name: entryName });

            if (tempFile) {
                tempFilesToDelete.push(tempFile);
            }

            processed++;
            job.progress.processedFiles = processed;
            job.progress.percent = files.length ? Math.floor((processed / files.length) * 85) : 85;
            job.stats.savedBytes = savedBytes;
            job.progress.currentFile = relPath; // Update current file for UI

            // Always send progress update
            window.webContents.send('secure-pack-progress', { ...job });
        }

        // 6. Finalize
        job.progress.percent = 85;
        job.progress.currentStage = 'Encrypting archive...';
        job.progress.indeterminate = true;
        window.webContents.send('secure-pack-progress', { ...job, status: 'encrypting' });

        // Attach completion listeners before finalizing. Small archives can
        // finish the cipher synchronously relative to finalize(), otherwise
        // the `end` event can be missed and the UI remains stuck at 100%.
        const encryptionComplete = new Promise<void>((resolve, reject) => {
            let settled = false;
            const fail = (error: Error) => {
                if (settled) return;
                settled = true;
                output.destroy();
                reject(error);
            };

            if (outputError) { fail(outputError); return; }

            output.once('error', fail);
            cipher.once('error', fail);
            archive.once('error', fail);
            output.once('finish', () => {
                if (settled) return;
                settled = true;
                resolve();
            });
            cipher.once('end', () => {
                try {
                    output.write(cipher.getAuthTag());
                    output.end();
                } catch (error) {
                    fail(error instanceof Error ? error : new Error(String(error)));
                }
            });
        });

        await archive.finalize();
        await encryptionComplete;

        // Cleanup Temps
        for (const t of tempFilesToDelete) {
            await fs.promises.unlink(t).catch(() => { });
        }
        if (worker) worker.terminate();

        const finalStats = await fs.promises.stat(outputIpzPath);
        job.stats.finalSize = finalStats.size;
        complete = true;

        window.webContents.send('secure-pack-progress', { ...job, status: 'done', progress: { ...job.progress, percent: 100, indeterminate: false } });
        console.log(`[SecurePack] Job ${job.id} Completed. Saved ${savedBytes} bytes.`);

    } catch (error) {
        output?.destroy();
        console.error('[SecurePack] Error:', error);
        const message = (error as NodeJS.ErrnoException)?.code === 'EEXIST'
            ? 'Ya existe un archivo con ese nombre. Elige otro nombre para proteger el archivo existente.'
            : String(error);
        window.webContents.send('secure-pack-progress', { ...job, status: 'error', error: message, progress: { ...job.progress, indeterminate: false } });
        if (worker) worker.terminate();
    } finally {
        for (const file of tempFilesToDelete) await fs.promises.unlink(file).catch(() => undefined);
        if (createdOutput && !complete) await fs.promises.unlink(outputIpzPath).catch(() => undefined);
    }
}


