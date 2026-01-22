import fs from 'fs';
import crypto from 'crypto';
import unzipper from 'unzipper';
import { BrowserWindow } from 'electron';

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
        progress: { percent: 0, currentStage: 'Reading Header' }
    });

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

        // 4. Stream & Unzip
        // Read from 33 to FILE_SIZE - 16
        const readStream = fs.createReadStream(inputIpzPath, {
            start: 33,
            end: FILE_SIZE - 16 - 1 // end is inclusive in createReadStream
        });

        window.webContents.send('secure-pack-progress', {
            id: 'decrypt', status: 'optimizing', // Reusing status keys
            progress: { percent: 10, currentStage: 'Decrypting & Extracting...' }
        });

        const unzipStream = unzipper.Extract({ path: outputDir });

        // Pipeline: Read -> Decrypt -> Unzip
        await new Promise<void>((resolve, reject) => {
            readStream
                .pipe(decipher)
                .on('error', (err) => reject(new Error('Decryption Failed: ' + err.message)))
                .pipe(unzipStream)
                .on('close', resolve) // Unzipper emits close when done
                .on('error', reject);
        });

        window.webContents.send('secure-pack-progress', {
            id: 'decrypt', status: 'done',
            progress: { percent: 100, currentStage: 'Extraction Complete' }
        });
        console.log('[SecurePack] Decryption Successful');

    } catch (error) {
        console.error('[SecurePack] Decryption Error:', error);
        window.webContents.send('secure-pack-progress', {
            id: 'decrypt', status: 'error', error: String(error)
        });
        throw error;
    }
}
