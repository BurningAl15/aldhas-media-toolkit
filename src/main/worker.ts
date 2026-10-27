import { parentPort } from 'worker_threads';
import path from 'path';
import { processImageJob, estimateImageSize } from './processors/imageProcessor';
import { processVideoJob, createGif, extractGifFrames, processAudioJob } from './processors/ffmpegProcessor';

console.log('Worker Thread Started');

if (!parentPort) throw new Error('Must be run as a worker');

parentPort.on('message', async (message: any) => {
    // Helper to send messages back to parent
    const sendMessage = (msg: any) => parentPort?.postMessage(msg);

    if (message.type === 'process-job' && message.job && message.config) {
        const job = message.job;
        const config = message.config;

        try {
            if (job.jobType === 'create' && job.sourcePaths && config.gifCreation) {
                const outputPath = await createGif(job.sourcePaths, config.destinationFolder, config.gifCreation);
                // Send job-complete for the wrapping job so the store updates
                sendMessage({ type: 'job-complete', jobId: job.id, result: { outputPath } });

            } else if (job.jobType === 'extract' && config.globalOutput.format) {
                // Mapping format from globalOutput.format might be tricky if it's 'auto'.
                // For extraction, we likely want 'png' or 'jpg'.
                // Let's assume the config logic handled this or default to png.
                const fmt = (config.globalOutput.format === 'jpg' || config.globalOutput.format === 'png')
                    ? config.globalOutput.format
                    : 'png';

                const count = await extractGifFrames(job.sourcePath, config.destinationFolder, fmt);
                sendMessage({ type: 'job-complete', jobId: job.id, result: { outputPath: 'batch', count } });

            } else if (job.type === 'video' || (config.videoOptions && ['.mp4', '.webm', '.mov'].includes(path.extname(job.sourcePath).toLowerCase()))) {
                await processVideoJob(job, config, sendMessage);
            } else if (job.type === 'audio') {
                await processAudioJob(job, config, sendMessage);
            } else {
                await processImageJob(job, config, sendMessage);
            }
        } catch (error) {
            sendMessage({
                type: 'job-error',
                jobId: job.id,
                error: error instanceof Error ? error.message : String(error)
            });
        }
    } else if (message.type === 'estimate' && message.job && message.config) {
        await estimateImageSize(message.job, message.config, sendMessage);
    }
    // Legacy handlers removed as per plan
});
