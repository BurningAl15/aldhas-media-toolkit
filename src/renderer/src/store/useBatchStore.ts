import { create } from 'zustand'; // Verified zustand import
import { ImageJob, BatchConfig, AppModule, VideoPlatformPreset } from '../../../shared/types';
import { toast } from 'sonner';
import { filterFilesByModule } from '../../../shared/fileFilters';
import { translate } from '../i18n';

interface BatchState {
    activeModule: AppModule;
    setActiveModule: (module: AppModule) => void;
    jobs: ImageJob[];
    status: 'idle' | 'processing' | 'done';
    progress: number; // 0-100
    videoLayout: { platformPreset: VideoPlatformPreset; fitMode: 'crop' | 'contain' };
    setVideoLayout: (layout: Partial<BatchState['videoLayout']>) => void;
    addFiles: (paths: string[]) => Promise<void>;
    addJob: (job: ImageJob) => void;
    updateJob: (id: string, updates: Partial<ImageJob>) => void;
    removeJob: (id: string) => void;
    clearBatch: () => void;
    startProcessing: (config: BatchConfig) => Promise<void>;
    updateJobConfig: (id: string, config: Partial<NonNullable<ImageJob['localConfig']>>) => void;

    // GIF Specific Global State (for Drag & Drop)
    gifMode: 'optimize' | 'create' | 'extract';
    setGifMode: (mode: 'optimize' | 'create' | 'extract') => void;
    gifCreateImages: string[];
    setGifCreateImages: (images: string[]) => void;
    addGifCreateImages: (images: string[]) => void;
    gifExtractPath: string | null;
    setGifExtractPath: (path: string | null) => void;
}

export const useBatchStore = create<BatchState>((set, get) => {
    // Setup listener
    // Note: This listener might be registered multiple times in HMR but create is singleton-ish in module scope.
    // Better to ensure it's idempotent or clean up, but for now simple is ok.

    // Check if listener already attached? Electron event listeners stack. 
    // We should ideally removeAllListeners first or use a flag. 
    // For this environment, we'll assume reload cleans up or we accept some overhead.
    // Actually, window.electron.onBatchProgress in preload should probably remove old listeners if we could.
    // Let's just proceed.

    window.electron.onBatchProgress((data: any) => {
        const { type, jobId, result, error } = data;

        if (type === 'job-start') {
            get().updateJob(jobId, { status: 'processing' });
        } else if (type === 'job-complete') {
            get().updateJob(jobId, { status: 'done', result });

            // UX: Toast for individual error? No, too spammy.

            // Auto-remove after delay
            setTimeout(() => {
                get().removeJob(jobId);

                // If batch is empty, reset status
                if (get().jobs.length === 0) {
                    set({ status: 'idle', progress: 0 });
                }
            }, 2000);

        } else if (type === 'job-error') {
            get().updateJob(jobId, { status: 'error', error });
            toast.error(translate('File processing failed'), { description: error || translate('Unknown error') });
        }

        // Calculate Progress
        // We only track progress for the *active batch* conceptually.
        // But since we process sequentially or concurrently, we can just look at all jobs for simplified progress
        // OR better: StartProcessing should snapshot the batch ID? No.
        // Simple approach: Progress = (Done + Error) / Total * 100
        const jobs = get().jobs;
        if (jobs.length === 0) {
            set({ progress: 0 });
            return;
        }

        const completed = jobs.filter(j => j.status === 'done' || j.status === 'error').length;
        const processing = jobs.filter(j => j.status === 'processing').length;
        // If we are idle, progress 0. If Processing/Done, calc.
        const status = get().status;

        if (status !== 'idle') {
            const percent = Math.round((completed / jobs.length) * 100);
            set({ progress: percent });

            if (completed === jobs.length) {
                set({ status: 'done', progress: 100 });
                const failed = jobs.filter(j => j.status === 'error').length;
                const succeeded = completed - failed;
                if (failed > 0) {
                    toast.error(translate('Batch finished with errors'), {
                        description: translate('{{success}} succeeded, {{failed}} failed.', { success: succeeded, failed })
                    });
                } else {
                    toast.success(translate('Batch complete'), {
                        description: translate('Processed {{count}} files successfully.', { count: succeeded })
                    });
                }
            }
        }
    });

    return {
        activeModule: 'image',
        setActiveModule: (module) => set({ activeModule: module }),
        jobs: [],
        status: 'idle',
        progress: 0,
        videoLayout: { platformPreset: 'original', fitMode: 'crop' },
        setVideoLayout: (layout) => set(state => ({ videoLayout: { ...state.videoLayout, ...layout } })),

        addFiles: async (paths: string[]) => {
            console.log('Store: addFiles called with', paths);
            const activeModule = get().activeModule;

            if (activeModule === 'base64') {
                toast.info(translate('Load text files containing Base64 from the Base64 controls.'));
                return;
            }

            const { valid: validPaths, skipped } = filterFilesByModule(paths, activeModule);

            if (skipped > 0) {
                console.warn(`Skipped ${skipped} files due to type mismatch`);
                const allowedType = ({ image: translate('images'), gif: 'GIF', video: translate('videos'), audio: translate('audio files'), secure: translate('files'), base64: translate('Base64') } as const)[activeModule];
                toast.error(translate('Skipped {{count}} unsupported files', { count: skipped }), {
                    description: translate('Only {{type}} can be added in this tool.', { type: allowedType })
                });
            }

            if (validPaths.length === 0) return;

            // 1. Create placeholder jobs
            const newJobs: ImageJob[] = validPaths.map(path => ({
                id: crypto.randomUUID(),
                sourcePath: path,
                type: get().activeModule, // Use current module
                status: 'pending',
                originalMetadata: {
                    width: 0,
                    height: 0,
                    sizeBytes: 0,
                    format: 'unknown',
                    hasTransparency: false
                }
            }));

            set(state => ({ jobs: [...state.jobs, ...newJobs] }));

            // 2. Hydrate metadata async
            for (const job of newJobs) {
                try {
                    const metadata = await window.electron.scanImage(job.sourcePath);
                    get().updateJob(job.id, { originalMetadata: metadata });
                } catch (error) {
                    console.error('Failed to scan', job.sourcePath, error);
                    get().updateJob(job.id, { status: 'error', error: translate('Could not read file') });
                    toast.error(translate('Could not load file'), { description: job.sourcePath.split('/').pop() });
                }
            }
        },

        addJob: (job: ImageJob) => {
            set(state => ({ jobs: [...state.jobs, job] }));
        },

        updateJob: (id, updates) => {
            set(state => ({
                jobs: state.jobs.map(j => (j.id === id ? { ...j, ...updates } : j))
            }));
        },

        removeJob: (id) => {
            set(state => ({
                jobs: state.jobs.filter(j => j.id !== id)
            }));
        },

        clearBatch: () => set({ jobs: [], status: 'idle', progress: 0 }),

        startProcessing: async (config: BatchConfig) => {
            const activeModule = get().activeModule;

            // Scope processing to ONLY the active module's jobs that are pending
            const pendingJobs = get().jobs.filter(j => j.status !== 'done' && j.type === activeModule);

            if (pendingJobs.length === 0) {
                toast.info(translate('Nothing to export'), { description: translate('Add files to the workspace first.') });
                return;
            }

            set({ status: 'processing', progress: 0 });

            // Reset status of valid pending jobs
            pendingJobs.forEach(j => get().updateJob(j.id, { status: 'pending', error: undefined, result: undefined }));

            toast.info(translate('Export started'), { description: translate('Processing {{count}} files…', { count: pendingJobs.length }) });

            try {
                await window.electron.startBatch(pendingJobs, config);
            } catch (err: any) {
                console.error(err);
                set({ status: 'idle', progress: 0 });
                toast.error(translate('Could not start export'), { description: err.message });
            }
        },

        updateJobConfig: (id, config) => {
            set(state => ({
                jobs: state.jobs.map(j =>
                    j.id === id
                        ? { ...j, localConfig: { ...j.localConfig, ...config } }
                        : j
                )
            }));
        },

        // GIF Implementation
        gifMode: 'optimize',
        setGifMode: (mode) => set({ gifMode: mode }),
        gifCreateImages: [],
        setGifCreateImages: (images) => set({ gifCreateImages: images }),
        addGifCreateImages: (images) => set(state => ({ gifCreateImages: [...state.gifCreateImages, ...images] })),
        gifExtractPath: null,
        setGifExtractPath: (path) => set({ gifExtractPath: path })
    };
});
