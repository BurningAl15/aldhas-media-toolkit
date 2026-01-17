import React from 'react';
import { ImageJob } from '../../../shared/types';
import { ImageEditorModal } from './ImageEditorModal';
import { VideoPreviewModal } from './VideoPreviewModal';

interface EditorModalProps {
    job: ImageJob;
    onClose: () => void;
}

export function EditorModal({ job, onClose }: EditorModalProps) {
    if (job.type === 'video') {
        return <VideoPreviewModal job={job} onClose={onClose} />;
    }

    // Default to Image Editor for 'image' and 'gif' (reusing image editor for gifs for now as they share crop logic)
    return <ImageEditorModal job={job} onClose={onClose} />;
}
