export type FileFormat = 'png' | 'jpg' | 'webp' | 'avif' | 'gif';

export type AppModule = 'image' | 'gif' | 'video' | 'audio' | 'secure' | 'base64';

export interface Base64MediaInfo {
    kind: 'image' | 'video';
    mime: string;
    extension: string;
    sizeBytes: number;
    width?: number;
    height?: number;
    format: string;
}

export interface Base64ExportItem {
    input: string;
    name: string;
}

export interface Base64SourceFile {
    path: string;
    name: string;
    sizeBytes: number;
}

export interface CropPosition {
    /** Normalized crop-window position from the left edge (0–1). */
    x: number;
    /** Normalized crop-window position from the top edge (0–1). */
    y: number;
}

export type FocusMode = 'center' | 'top' | 'top-left' | 'top-right' | 'left' | 'right' | 'bottom' | 'bottom-left' | 'bottom-right' | 'entropy' | 'attention';

export interface ImageJob {
    id: string;
    sourcePath: string; // Primary input (or first image)
    sourcePaths?: string[]; // For multi-file jobs (GIF creation)
    type: AppModule;
    jobType?: 'optimize' | 'create' | 'extract'; // Specific action
    status: 'pending' | 'processing' | 'done' | 'error';
    /** Current per-file progress when the processing library exposes a reliable percentage. */
    progress?: number;
    /** Localizable processing stage; missing progress means the active work is indeterminate. */
    progressLabel?: string;
    originalMetadata: ImageMetadata;
    localConfig?: {
        fit?: 'cover' | 'contain' | 'contain-blur';
        focus?: FocusMode;
        cropPosition?: CropPosition;
    };
    result?: {
        outputPath: string;
        finalSizeBytes: number;
        finalWidth?: number;
        finalHeight?: number;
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
    filenamePattern: string; // e.g. "{name}_{width}x{height}"
    removeBackground?: boolean;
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
    platformPreset?: VideoPlatformPreset;
    fitMode?: 'crop' | 'contain';
}

export type VideoPlatformPreset = 'original' | 'vertical' | 'instagram-square' | 'instagram-portrait' | 'landscape';

export interface AudioOptions {
    format: 'mp3' | 'aac' | 'wav' | 'ogg' | 'm4a';
    bitrate: string; // e.g. "128k", "320k"
    channels: 'mono' | 'stereo';
    normalize: boolean;
}

export interface BatchConfig {
    id: string; // Add ID to track specific batch runs
    targetPresets: string[]; // List of active preset IDs to apply
    globalOutput: OutputConfig;
    gifOptions?: GifOptions; // NEW: Specific options for GIF module
    gifCreation?: GifCreationConfig; // NEW: Creation settings
    videoOptions?: VideoOptions; // NEW: Video specific options
    audioOptions?: AudioOptions; // NEW: Audio specific options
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
export interface GifCreationConfig {
    fps: number;
    width?: number; // Optional, if not set use first image size
    height?: number;
    repeat: number; // -1 = no loop, 0 = infinite
    quality: number;
}

export interface IpcEvents {
    'select-files': () => Promise<string[]>; // Returns paths
    'scan-image': (path: string) => Promise<ImageMetadata>;
    'start-batch': (jobs: ImageJob[], config: BatchConfig) => Promise<void>;
    'create-gif': (imagePaths: string[], outputDir: string, config: GifCreationConfig) => Promise<{ success: boolean; path?: string; error?: string }>;
    'extract-gif-frames': (gifPath: string, outputDir: string, format: 'png' | 'jpg') => Promise<{ success: boolean; count?: number; error?: string }>;
    'base64:inspect': (input: string) => Promise<Base64MediaInfo>;
    'base64:save': (input: string, suggestedName: string) => Promise<string | null>;
    'base64:export-batch': (items: Base64ExportItem[], destination: string) => Promise<string[]>;
    'base64:encode-files': (paths: string[], destination: string, useDataUrl: boolean) => Promise<string[]>;
}

// SecurePack Module Types
export interface SecurePackJob {
    id: string;
    sourceRoot: string; // The selected folder
    status: 'idle' | 'scanning' | 'optimizing' | 'zipping' | 'encrypting' | 'done' | 'error';
    progress: {
        totalFiles: number;
        processedFiles: number;
        currentFile?: string;
        currentStage: string;
        percent: number;
        indeterminate?: boolean;
    };
    stats: {
        originalSize: number;
        finalSize: number;
        savedBytes: number;
    };
    error?: string;
}

export interface PackSettings {
    password?: string;
    optimization: {
        images: 'lossless' | 'balanced' | 'aggressive';
        videos: 'copy' | 'balanced' | 'small';
        resizeLargerThan?: number; // e.g. 1920
    };
    keepOriginalExtension: boolean; // false = convert to webp/mp4
    stopOnError: boolean;
}
