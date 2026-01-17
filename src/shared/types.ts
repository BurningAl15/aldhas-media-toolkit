export type FileFormat = 'png' | 'jpg' | 'webp' | 'avif' | 'gif';

export type AppModule = 'image' | 'gif' | 'video';

export type FocusMode = 'center' | 'top' | 'top-left' | 'top-right' | 'left' | 'right' | 'bottom' | 'bottom-left' | 'bottom-right' | 'entropy' | 'attention';

export interface ImageJob {
    id: string;
    sourcePath: string;
    type: AppModule;
    status: 'pending' | 'processing' | 'done' | 'error';
    originalMetadata: ImageMetadata;
    localConfig?: {
        fit?: 'cover' | 'contain' | 'contain-blur';
        focus?: FocusMode;
    };
    result?: {
        outputPath: string;
        finalSizeBytes: number;
        finalWidth: number;
        finalHeight: number;
    };
    error?: string;
}

export interface ResizeConfig {
    mode: 'fit' | 'fill' | 'cover' | 'contain';
    width?: number;
    height?: number;
    lockAspect: boolean;
    upscale: boolean; // "No upscaling" check
}

export interface CropConfig {
    enabled: boolean;
    type: 'manual' | 'preset';
    presetName?: '1:1' | '4:5' | '9:16' | '16:9' | 'custom';
    rect?: { x: number, y: number, width: number, height: number }; // Normalized or pixels
    smartCenter: boolean;
}

export interface OutputConfig {
    format: FileFormat | 'auto';
    quality: number; // 1-100
    removeMetadata: boolean;
    maintainTransparency: boolean;
    filenamePattern: string; // e.g., "{name}_{w}x{h}"
}

export interface ImageMetadata {
    width: number;
    height: number;
    sizeBytes: number;
    format: string;
    hasTransparency: boolean;
    isAnimated?: boolean;
    pages?: number; // Number of frames
    duration?: number; // Seconds (for video)
    fps?: number; // Frames per second
    thumbnailPath?: string; // Path to generated thumbnail (for video)
}

// ... FocusMode, FitMode ...

export interface GifOptions {
    colors: number; // 2-256
    dither: boolean;
    loop: number; // 0 = infinite
    effort?: number; // 1-10 (CPU effort / Optimization level)
}

export interface VideoOptions {
    format: 'mp4' | 'webm' | 'gif';
    bitrate: string; // e.g. "2000k"
    fps?: number;
    scale?: number; // 0.1 to 1.0
    removeAudio?: boolean;
}

export interface BatchConfig {
    id: string; // Add ID to track specific batch runs
    targetPresets: string[]; // List of active preset IDs to apply
    globalOutput: OutputConfig;
    gifOptions?: GifOptions; // NEW: Specific options for GIF module
    videoOptions?: VideoOptions; // NEW: Video specific options
    destinationFolder: string;
    concurrency?: number;
    strategy: 'overwrite' | 'append';
    customDefinitions?: Preset[]; // Dynamic presets from UI
}

export interface Preset {
    id: string;
    label: string;
    description?: string;
    width?: number;
    height?: number;
    mode: 'cover' | 'contain' | 'fill' | 'inside' | 'outside';
    format?: 'jpg' | 'png' | 'webp' | 'avif' | 'auto';
    suffix: string; // e.g. "_store_mobile"
}

// IPC Payload types
export interface IpcEvents {
    'select-files': () => Promise<string[]>; // Returns paths
    'scan-image': (path: string) => Promise<ImageMetadata>;
    'start-batch': (jobs: ImageJob[], config: BatchConfig) => Promise<void>;
}
