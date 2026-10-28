import { create } from 'zustand';
import { SecurePackJob, PackSettings } from '../../../shared/types';

interface SecurePackState {
    // Current Job
    job: SecurePackJob | null;

    // Mode
    mode: 'pack' | 'unpack';

    // Unpack specific
    inputIpz: string | null;
    unpackDest: string | null;

    // UI State
    outputIpzPath: string | null;
    password: string;
    isProcessing: boolean;

    // Settings
    settings: PackSettings;

    // Actions
    setMode: (mode: 'pack' | 'unpack') => void;
    setSourceFolder: (path: string) => void;
    setOutputIpzPath: (path: string) => void;
    setInputIpz: (path: string) => void;
    setUnpackDest: (path: string) => void;
    setPassword: (pass: string) => void;
    updateSettings: (partial: Partial<PackSettings>) => void;
    startPack: () => Promise<void>;
    startUnpack: () => Promise<void>;
    reset: () => void;

    // Internal Sync
    setJob: (job: SecurePackJob) => void;
    updateProgress: (progress: SecurePackJob['progress']) => void;
}

const DEFAULT_SETTINGS: PackSettings = {
    keepOriginalExtension: false,
    stopOnError: false,
    optimization: {
        images: 'balanced',
        videos: 'balanced',
        resizeLargerThan: 3840 // 4K default limit
    }
};

export const useSecurePackStore = create<SecurePackState>((set, get) => ({
    mode: 'pack',
    job: null,
    outputIpzPath: null,
    inputIpz: null,
    unpackDest: null,
    password: '',
    isProcessing: false,
    settings: DEFAULT_SETTINGS,

    setMode: (mode) => set({ mode }),

    setSourceFolder: async (path) => {
        set({
            job: {
                id: crypto.randomUUID(),
                sourceRoot: path,
                status: 'scanning', // Immediate feedback
                progress: {
                    totalFiles: 0,
                    processedFiles: 0,
                    currentStage: 'Analyzing...',
                    percent: 0,
                    indeterminate: true
                },
                stats: {
                    originalSize: 0,
                    finalSize: 0,
                    savedBytes: 0
                }
            }
        });

        try {
            // @ts-ignore
            const stats = await window.electron.scanDirectory(path);

            set(state => state.job ? ({
                job: {
                    ...state.job,
                    status: 'idle', // Ready after scan
                    progress: {
                        ...state.job!.progress,
                        totalFiles: stats.totalFiles,
                        indeterminate: false,
                        currentStage: `Ready: ${stats.totalFiles} files (${stats.imageCount} imgs, ${stats.videoCount} vids)`
                    },
                    stats: {
                        ...state.job!.stats,
                        originalSize: stats.totalSize
                    }
                }
            }) : {});

        } catch (error) {
            console.error("Scan failed", error);
            // Revert or show error state?
            set(state => state.job ? ({ job: { ...state.job, status: 'idle', progress: { ...state.job.progress, indeterminate: false } } }) : {});
        }
    },

    setOutputIpzPath: (path) => set({ outputIpzPath: path }),
    setInputIpz: (path) => set({ inputIpz: path }),
    setUnpackDest: (path) => set({ unpackDest: path }),
    setPassword: (pass) => set({ password: pass }),

    updateSettings: (partial) => set(state => ({
        settings: { ...state.settings, ...partial }
    })),

    setJob: (job) => set((state) => {
        const previousJob = state.job?.id === job.id ? state.job : null;
        const mergedJob: SecurePackJob = {
            ...previousJob,
            ...job,
            progress: {
                totalFiles: job.progress?.totalFiles ?? previousJob?.progress.totalFiles ?? 0,
                processedFiles: job.progress?.processedFiles ?? previousJob?.progress.processedFiles ?? 0,
                percent: job.progress?.percent ?? previousJob?.progress.percent ?? 0,
                currentStage: job.progress?.currentStage ?? previousJob?.progress.currentStage ?? '',
                currentFile: job.progress?.currentFile ?? previousJob?.progress.currentFile,
                indeterminate: job.progress?.indeterminate ?? previousJob?.progress.indeterminate ?? false
            },
            stats: {
                originalSize: job.stats?.originalSize ?? previousJob?.stats.originalSize ?? 0,
                finalSize: job.stats?.finalSize ?? previousJob?.stats.finalSize ?? 0,
                savedBytes: job.stats?.savedBytes ?? previousJob?.stats.savedBytes ?? 0
            }
        };

        return {
            job: mergedJob,
            ...(job.status === 'done' || job.status === 'error' ? { isProcessing: false } : {})
        };
    }),

    updateProgress: (progress) => set(state => state.job ? ({
        job: { ...state.job, progress }
    }) : {}),

    reset: () => set({
        job: null,
        outputIpzPath: null,
        inputIpz: null,
        unpackDest: null,
        password: '',
        isProcessing: false
    }),

    startPack: async () => {
        const { job, outputIpzPath, password, settings } = get();
        if (!job || !outputIpzPath || !password) {
            console.error("Values missing");
            return;
        }

        set({ isProcessing: true });

        // Listeners are set up in components/Sidebar.tsx or global listener
        // @ts-ignore
        await window.electron.startSecurePack(job, outputIpzPath, password, settings);
    },

    startUnpack: async () => {
        const { inputIpz, unpackDest, password } = get();
        if (!inputIpz || !unpackDest || !password) {
            console.error("Unpack Values missing");
            return;
        }

        set({
            isProcessing: true,
            job: {
                id: 'decrypt',
                sourceRoot: inputIpz,
                status: 'scanning', // Will be updated by IPC
                progress: { totalFiles: 1, processedFiles: 0, percent: 0, currentStage: 'Initializing...' },
                stats: { originalSize: 0, finalSize: 0, savedBytes: 0 }
            }
        });

        // @ts-ignore
        await window.electron.invoke('unlock-secure-pack', inputIpz, unpackDest, password);
    }
}));
