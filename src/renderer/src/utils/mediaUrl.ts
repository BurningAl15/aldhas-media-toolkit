/** Build a stable local-file URL without turning the first path component into
 * a URL hostname (which lowercases it on case-sensitive file systems).
 */
export function mediaUrl(filePath: string): string {
    const normalized = filePath.replace(/\\/g, '/');
    const encodedPath = normalized.split('/').map(part => encodeURIComponent(part)).join('/');
    return `media://local-file${encodedPath.startsWith('/') ? encodedPath : `/${encodedPath}`}`;
}
