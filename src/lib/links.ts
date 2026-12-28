// Official community, support and legal links (used in Settings, About, Account and Purchase).

export const DEFAULT_WEB_URL = 'https://www.lynshen.org';
export const DISCORD_URL = 'https://discord.gg/ubmaw9WBWn';
/** QQ support group invite URL. Always label as "QQ 售后群" / "QQ Support Group" (never a raw number). */
export const QQ_GROUP_URL = 'https://qm.qq.com/q/MptONNJ1a8';
export const SUPPORT_EMAIL = 'support@lynshen.org';
export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}`;

export function webUrl(base: string | null | undefined, path: string): string {
	const root = (base || DEFAULT_WEB_URL).trim().replace(/\/+$/, '') || DEFAULT_WEB_URL;
	return `${root}${path.startsWith('/') ? path : `/${path}`}`;
}
