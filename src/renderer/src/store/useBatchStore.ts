import { create } from 'zustand';
import { ImageJob, BatchConfig, AppModule } from '../../../shared/types';

interface BatchState {
    activeModule: AppModule;
    setActiveModule: (module: AppModule) => void;
    jobs: ImageJob[];
    status: 'idle' | 'processing' | 'done';
    addFiles: (paths: string[]) => Promise<void>;
    updateJob: (id: string, updates: Partial<ImageJob>) => void;
    removeJob: (id: string) => void;
    clearBatch: () => void;
    startProcessing: (config: BatchConfig) => Promise<void>;
    updateJobConfig: (id: string, config: Partial<NonNullable<ImageJob['localConfig']>>) => void;
}

export const useBatchStore = create<BatchState>((set, get) => {
    // Setup listener
    // ... existing listener code is fine as it uses get().updateJob

    window.electron.onBatchProgress((data: any) => {
        const { type, jobId, result, error } = data;
        if (type === 'job-start') {
            get().updateJob(jobId, { status: 'processing' });
        } else if (type === 'job-complete') {
            get().updateJob(jobId, { status: 'done', result });

            // Auto-remove after 2 seconds (UX improvement: show success briefly then clear)
            setTimeout(() => {
                get().removeJob(jobId);

                // If batch is empty, reset status to idle
                if (get().jobs.length === 0) {
                    set({ status: 'idle' });
                }
            }, 2000);
        } else if (type === 'job-error') {
            get().updateJob(jobId, { status: 'error', error });
        }

        // Check if all done
        const jobs = get().jobs;
        const allDone = jobs.every(j => j.status === 'done' || j.status === 'error');
        if (allDone && get().status === 'processing') {
            set({ status: 'done' });
        }
    });

    return {
        activeModule: 'image',
        setActiveModule: (module) => set({ activeModule: module }),
        jobs: [],
        status: 'idle',

        addFiles: async (paths: string[]) => {
            console.log('Store: addFiles called with', paths);
            // 1. Create placeholder jobs
            const newJobs: ImageJob[] = paths.map(path => ({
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
                    get().updateJob(job.id, { status: 'error', error: 'Failed to read file' });
                }
            }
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

        clearBatch: () => set({ jobs: [], status: 'idle' }),

        startProcessing: async (config: BatchConfig) => {
            set({ status: 'processing' });
            const pendingJobs = get().jobs.filter(j => j.status !== 'done');
            // Reset status of pending jobs
            pendingJobs.forEach(j => get().updateJob(j.id, { status: 'pending', error: undefined, result: undefined }));

            try {
                await window.electron.startBatch(pendingJobs, config);
            } catch (err) {
                console.error(err);
                set({ status: 'idle' });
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
        }
    };
});
