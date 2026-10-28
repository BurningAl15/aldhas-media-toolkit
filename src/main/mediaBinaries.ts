import fs from 'fs';
import path from 'path';

export function getMediaBinaries(): { ffmpeg: string; ffprobe: string } {
    const platformArch = `${process.platform}-${process.arch}`;
    const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
    const isPackaged = Boolean(resourcesPath && fs.existsSync(path.join(resourcesPath, 'app.asar')));
    const runtimeRoot = isPackaged
        ? path.join(resourcesPath!, 'ffmpeg', platformArch)
        : path.join(process.cwd(), 'build', 'ffmpeg', platformArch);
    const suffix = process.platform === 'win32' ? '.exe' : '';
    const ffmpeg = path.join(runtimeRoot, 'bin', `ffmpeg${suffix}`);
    const ffprobe = path.join(runtimeRoot, 'bin', `ffprobe${suffix}`);

    // Development may use the developer's system binaries. Release builds must
    // use the pinned, app-bundled runtime staged by build_release.sh.
    if (!isPackaged && (!fs.existsSync(ffmpeg) || !fs.existsSync(ffprobe))) {
        return {
            ffmpeg: process.env.IMAGEPREP_FFMPEG_PATH || 'ffmpeg',
            ffprobe: process.env.IMAGEPREP_FFPROBE_PATH || 'ffprobe'
        };
    }

    const missing = [ffmpeg, ffprobe].filter(binary => !fs.existsSync(binary));
    if (missing.length > 0) {
        throw new Error(
            `Aldha's Media Toolkit media runtime is incomplete for ${platformArch}: ${missing.join(', ')}. ` +
            'Rebuild the app with build_release.sh.'
        );
    }

    return { ffmpeg, ffprobe };
}
