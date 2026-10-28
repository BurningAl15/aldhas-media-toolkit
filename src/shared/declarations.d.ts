declare module 'ffmpeg-static' {
    const path: string;
    export = path;
}

declare module 'ffprobe-static' {
    const ffprobe: { path: string };
    export = ffprobe;
}
