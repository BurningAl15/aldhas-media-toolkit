import fs from 'fs/promises';
import path from 'path';

// Reserve the name before writing, including when concurrent jobs collide.
export async function reserveOutputPath(folder: string, filename: string): Promise<string> {
    const parsed = path.parse(filename);
    for (let suffix = 1; ; suffix++) {
        const name = `${parsed.name}${suffix === 1 ? '' : `-${suffix}`}${parsed.ext}`;
        const candidate = path.join(folder, name);
        try {
            const file = await fs.open(candidate, 'wx');
            await file.close();
            return candidate;
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        }
    }
}
