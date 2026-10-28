import { AppModule } from './types';

export const ALLOWED_EXTENSIONS: Record<AppModule, string[]> = {
    'image': ['png', 'jpg', 'jpeg', 'webp', 'avif'],
    'gif': ['gif'],
    'video': ['mp4', 'webm', 'mov', 'mkv'],
    'audio': ['mp3', 'aac', 'wav', 'ogg', 'm4a'],
    'secure': ['ipz'],
    'base64': []
};

export function filterFilesByModule(paths: string[], module: AppModule): { valid: string[], skipped: number } {
    const filters = ALLOWED_EXTENSIONS[module];

    const valid = paths.filter(p => {
        const ext = p.split('.').pop()?.toLowerCase();
        return ext && filters.includes(ext);
    });

    return {
        valid,
        skipped: paths.length - valid.length
    };
}
