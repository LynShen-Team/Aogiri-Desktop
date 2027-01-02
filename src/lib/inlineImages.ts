// Bounded non-reactive LRU store for ephemeral inline-only tool images (tools
// that return `kind: 'image'` + `base64` with no disk `path` / `paths`).
// Keeps Svelte reactive `ChatState.messages` free of multi-MB base64 strings
// while still allowing recent inline image cards to render without pulling
// `chat.svelte.ts` into UI card components.

const INLINE_IMG_MAX_ENTRIES = 16;
const INLINE_IMG_MAX_BYTES = 4 * 1024 * 1024;
const INLINE_IMG_MIMES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const inlineImages = new Map<string, { url: string; bytes: number }>();
let inlineImageBytes = 0;
let inlineImageSeq = 0;

export function stashInlineImage(mime: string, b64: string): string | null {
	const cleanMime = (mime || 'image/png').toLowerCase();
	if (!INLINE_IMG_MIMES.has(cleanMime) || !b64.length || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
	const url = `data:${cleanMime};base64,${b64}`;
	const bytes = url.length * 2;
	if (bytes > INLINE_IMG_MAX_BYTES) return null;
	while (inlineImages.size >= INLINE_IMG_MAX_ENTRIES || inlineImageBytes + bytes > INLINE_IMG_MAX_BYTES) {
		const oldest = inlineImages.keys().next().value;
		if (oldest === undefined) break;
		const evicted = inlineImages.get(oldest)!;
		inlineImages.delete(oldest);
		inlineImageBytes -= evicted.bytes;
	}
	const ref = `img-${++inlineImageSeq}`;
	inlineImages.set(ref, { url, bytes });
	inlineImageBytes += bytes;
	return ref;
}

/** Look up a stashed inline image `data:` URL by ref (LRU-touched on read). */
export function getInlineImage(ref: string): string | null {
	const hit = inlineImages.get(ref);
	if (!hit) return null;
	inlineImages.delete(ref);
	inlineImages.set(ref, hit);
	return hit.url;
}
