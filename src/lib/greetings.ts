// Randomized editorial display greetings for HomePage and empty conversations.
// Kept separate from `shell.home.greeting` in i18n/messages/shell.ts so the
// subsetted display font test (displayFont.test.ts) continues to pass.

const ZH_ANYTIME = [
	'今天做点什么？',
	'从哪里开始？',
	'手头有什么想法？',
	'下一个念头是什么？',
	'想把什么落地？',
	'准备推进哪一块？',
	'今天想解决什么问题？',
	'写点代码，还是理理思路？',
	'有什么值得打磨的？',
	'慢慢来，先说第一步',
	'灵感落在这里',
	'此刻想专注哪件事？'
] as const;

const ZH_MORNING = ['早安，今天从哪开始？'] as const;
const ZH_NIGHT = ['夜深了，还在忙什么？', '安静的深夜，适合写点好东西'] as const;

const EN_ANYTIME = [
	'What shall we work on?',
	'Where would you like to begin?',
	'What’s on your mind today?',
	'Ready to build something new?',
	'What are we untangling next?',
	'Pick a thread to pull on',
	'Sketch an idea, or dive into code',
	'What’s worth refining today?',
	'Start with the first small step',
	'What deserves focus right now?',
	'Think out loud, or dive right in',
	'Let’s build something quiet and sharp'
] as const;

const EN_MORNING = ['Good morning — where shall we start?'] as const;
const EN_NIGHT = ['Quiet hours — what are we crafting?'] as const;

function poolFor(locale: string, hour: number): readonly string[] {
	const isEn = locale.startsWith('en');
	const base = isEn ? EN_ANYTIME : ZH_ANYTIME;
	if (hour >= 5 && hour < 11) {
		return [...base, ...(isEn ? EN_MORNING : ZH_MORNING)];
	}
	if (hour >= 22 || hour < 5) {
		return [...base, ...(isEn ? EN_NIGHT : ZH_NIGHT)];
	}
	return base;
}

const lastPicked = new Map<string, string>();
const sessionCache = new Map<string, string>();

/** Pick a random greeting for `locale`, avoiding `avoid` and the last pick. */
export function pickGreeting(locale: string, avoid?: string, hour = new Date().getHours()): string {
	const key = locale.startsWith('en') ? 'en' : 'zh';
	const pool = poolFor(key, hour);
	const skip = avoid ?? lastPicked.get(key);
	const choices = pool.length > 1 && skip ? pool.filter((line) => line !== skip) : pool;
	const chosen = choices[Math.floor(Math.random() * choices.length)] ?? pool[0];
	lastPicked.set(key, chosen);
	return chosen;
}

/** Stable random greeting per `(sessionId, locale)` so tab switches never flicker. */
export function sessionGreeting(sessionId: string, locale: string, hour = new Date().getHours()): string {
	const lang = locale.startsWith('en') ? 'en' : 'zh';
	const cacheKey = `${sessionId}:${lang}`;
	const existing = sessionCache.get(cacheKey);
	if (existing) return existing;
	const chosen = pickGreeting(lang, undefined, hour);
	sessionCache.set(cacheKey, chosen);
	return chosen;
}

/** Clear cached greetings (used by tests). */
export function resetGreetingCache(): void {
	lastPicked.clear();
	sessionCache.clear();
}
