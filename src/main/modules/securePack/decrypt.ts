import fs from 'fs';
import crypto from 'crypto';
import os from 'os';
import path from 'path';
import { pipeline } from 'stream/promises';
import unzipper from 'unzipper';
import { BrowserWindow } from 'electron';
import { Transform } from 'stream';

function progressTransform(
    totalBytes: number,
    startPercent: number,
    endPercent: number,
    label: string,
    window: BrowserWindow
) {
    let processedBytes = 0;
    let lastPercent = startPercent;
    return new Transform({
        transform(chunk, _encoding, callback) {
            processedBytes += chunk.length;
            const ratio = totalBytes > 0 ? Math.min(1, processedBytes / totalBytes) : 1;
            const percent = Math.min(endPercent, startPercent + Math.floor(ratio * (endPercent - startPercent)));
            if (percent > lastPercent) {
                lastPercent = percent;
                window.webContents.send('secure-pack-progress', {
                    id: 'decrypt',
                    status: 'optimizing',
                    progress: { percent, currentStage: label, indeterminate: false }
                });
            }
            callback(null, chunk);
        }
    });
}

export async function unlockSecurePack(
    inputIpzPath: string,
    outputDir: string,
    password: string,
    window: BrowserWindow
) {
    console.log(`[SecurePack] Decrypting ${inputIpzPath} to ${outputDir}`);

    // Notify Start
    window.webContents.send('secure-pack-progress', {
        id: 'decrypt', status: 'scanning',
        progress: { percent: 0, currentStage: 'Reading Header', indeterminate: true }
    });

    let temporaryDirectory: string | undefined;

    try {
        const stats = await fs.promises.stat(inputIpzPath);
        const FILE_SIZE = stats.size;

        // Header (33 bytes): Magic(4) + Ver(1) + Salt(16) + IV(12)
        // Tag (16 bytes) at the end
        if (FILE_SIZE < 33 + 16) {
            throw new Error('Invalid IPZ file: Too small');
        }

        // 1. Read Header & Tag
        const fd = await fs.promises.open(inputIpzPath, 'r');

        const headerBuf = Buffer.alloc(33);
        await fd.read(headerBuf, 0, 33, 0);

        const tagBuf = Buffer.alloc(16);
        await fd.read(tagBuf, 0, 16, FILE_SIZE - 16);

        await fd.close();

        // Parse Header
        const magic = headerBuf.subarray(0, 4).toString();
        const version = headerBuf[4];
        const salt = headerBuf.subarray(5, 21);
        const iv = headerBuf.subarray(21, 33);

        if (magic !== 'IPZ1') throw new Error('Invalid Magic: Not an IPZ file');
        if (version !== 1) throw new Error(`Unsupported Version: ${version}`);

        // 2. Drive Key
        const key = await new Promise<Buffer>((resolve, reject) => {
            crypto.scrypt(password, salt, 32, (err, derivedKey) => {
                if (err) reject(err);
                // @ts-ignore
                else resolve(derivedKey);
            });
        });

        // 3. Setup Decipher
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tagBuf);

        // 4. Decrypt to a temporary archive first. GCM only authenticates the
        // payload when the stream reaches its end; extracting before then could
        // write unauthenticated or partial files into the user's destination.
        // Read from 33 to FILE_SIZE - 16
        const readStream = fs.createReadStream(inputIpzPath, {
            start: 33,
            end: FILE_SIZE - 16 - 1 // end is inclusive in createReadStream
        });

        window.webContents.send('secure-pack-progress', {
            id: 'decrypt', status: 'optimizing', // Reusing status keys
            progress: { percent: 10, currentStage: 'Decrypting & verifying...', indeterminate: true }
        });

        temporaryDirectory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'aldha-securepack-'));
        const decryptedArchivePath = path.join(temporaryDirectory, 'archive.zip');

        // pipeline waits for decipher.final(), which verifies the GCM tag.
        // The destination folder stays untouched on a bad password or corrupt file.
        const encryptedPayloadSize = FILE_SIZE - 33 - 16;
        await pipeline(
            readStream,
            progressTransform(encryptedPayloadSize, 10, 69, 'Decrypting & verifying...', window),
            decipher,
            fs.createWriteStream(decryptedArchivePath)
        );

        window.webContents.send('secure-pack-progress', {
            id: 'decrypt', status: 'optimizing',
            progress: { percent: 70, currentStage: 'Extracting verified archive...', indeterminate: true }
        });

        const decryptedStats = await fs.promises.stat(decryptedArchivePath);
        // Extraction must not silently replace user files. Requiring an empty
        // destination also keeps a failed preflight from partially extracting.
        await fs.promises.mkdir(outputDir, { recursive: true });
        if ((await fs.promises.readdir(outputDir)).length > 0) {
            throw new Error('Elige una carpeta de extracción vacía para evitar sobrescribir archivos.');
        }
        await pipeline(
            fs.createReadStream(decryptedArchivePath),
            progressTransform(decryptedStats.size, 70, 99, 'Extracting verified archive...', window),
            unzipper.Extract({ path: outputDir })
        );

        window.webContents.send('secure-pack-progress', {
            id: 'decrypt', status: 'done',
            progress: { percent: 100, currentStage: 'Extraction Complete', indeterminate: false }
        });
        console.log('[SecurePack] Decryption Successful');

    } catch (error) {
        console.error('[SecurePack] Decryption Error:', error);
        window.webContents.send('secure-pack-progress', {
            id: 'decrypt', status: 'error', error: String(error),
            progress: { percent: 0, currentStage: 'Error', indeterminate: false }
        });
        throw error;
    } finally {
        if (temporaryDirectory) {
            await fs.promises.rm(temporaryDirectory, { recursive: true, force: true })
                .catch((cleanupError) => console.warn('[SecurePack] Temporary file cleanup failed:', cleanupError));
        }
    }
}
