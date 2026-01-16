export type FileFormat = 'png' | 'jpg' | 'webp' | 'avif';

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
}

export type FocusMode = 'center' | 'top' | 'right' | 'bottom' | 'left' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'entropy' | 'attention';

// ...
export type FitMode = 'cover' | 'contain-blur';

export interface ImageJob {
    id: string;
    sourcePath: string; // Absolute path
    status: 'pending' | 'processing' | 'done' | 'error';
    originalMetadata: ImageMetadata;
    // Per-job overrides (optional), otherwise use BatchConfig
    localConfig?: {
        focus?: FocusMode;
        fit?: FitMode;
        crop?: CropConfig;
    };
    // ...
    result?: {
        outputPath: string;
        finalSizeBytes: number;
        finalWidth: number;
        finalHeight: number;
    };
    error?: string;
}

export interface BatchConfig {
    id: string; // Add ID to track specific batch runs
    targetPresets: string[]; // List of active preset IDs to apply
    globalOutput: OutputConfig;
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
