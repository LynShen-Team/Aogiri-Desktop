// External plugin ecosystem index parsers & fast live adapters:
//   - DeepSeek Harness Format 1 (`https://dshmarket.com/index.json` / jsDelivr)
//   - Claude Code `.claude-plugin/marketplace.json` (`anthropics/claude-plugins-official`)

export type PluginSourceKind = 'claude' | 'dsh' | 'mcp' | 'local';
export type PluginCategory = 'dev' | 'collab' | 'docs' | 'data' | 'auto';
export type PluginRuntime = 'native' | 'dsh-acp';
export type PluginShelf = 'dsh' | 'dev' | 'cloud' | 'collab' | 'design' | 'auto' | 'research';
export type PluginTone = 'amber' | 'teal' | 'indigo' | 'blue' | 'rose' | 'emerald' | 'slate' | 'violet';

export type PluginIconKey =
	| 'github'
	| 'gitlab'
	| 'kanban'
	| 'bug'
	| 'book'
	| 'shield'
	| 'bolt'
	| 'db'
	| 'rocket'
	| 'cloud'
	| 'cube'
	| 'stripe'
	| 'google'
	| 'notion'
	| 'feishu'
	| 'slack'
	| 'notebook'
	| 'briefcase'
	| 'figma'
	| 'palette'
	| 'spark'
	| 'pen'
	| 'layers'
	| 'gauge'
	| 'globe'
	| 'browser'
	| 'fire'
	| 'pr'
	| 'flow'
	| 'test'
	| 'cpu'
	| 'terminal'
	| 'atom'
	| 'wrench'
	| 'flask'
	| 'network'
	| 'compass'
	| 'search'
	| 'robot'
	| 'pdf'
	| 'table'
	| 'branch'
	| 'code'
	| 'doc';

export type LocalizedText = string | { en?: string; zh?: string; [locale: string]: string | undefined };

export interface PluginItemDetail {
	name: string;
	summary: string;
}

export interface PluginVersionRecord {
	version: string;
	date: string;
	recommended?: boolean;
	prerelease?: boolean;
	compatible: boolean;
	note?: string;
}

export interface DshVersionSource {
	type: 'npm' | 'git';
	url?: string;
	commit?: string;
	path?: string;
}

export interface DshPluginVersion {
	version: string;
	publishTimestamp: number;
	source: DshVersionSource;
	engines?: { dsh?: string };
}

export interface DshPluginEntry {
	name: string;
	title?: LocalizedText;
	description?: LocalizedText;
	author?: string | { name: string; email?: string };
	icon?: string;
	homepage?: string;
	repository?: string | { url?: string };
	category?: string;
	labels?: string[];
	metadata?: {
		category?: string;
		keywords?: string[];
		labels?: string[];
		sortKeys?: {
			github_stars?: number;
			downloads_30d?: number;
		};
	};
	versions?: DshPluginVersion[];
	aogiri?: {
		runtime?: PluginRuntime;
		skills?: string[];
		mcp?: string[];
		hooks?: string[];
		envKeys?: string[];
		installRef?: string;
	};
}

export interface DshMarketIndex {
	format: 1;
	title?: LocalizedText;
	description?: LocalizedText;
	metadata?: {
		categories?: Record<string, { title: LocalizedText }>;
		labels?: Record<string, { title: LocalizedText }>;
	};
	plugins: DshPluginEntry[];
}

export interface ClaudeMarketplacePlugin {
	name: string;
	source: string | Record<string, unknown>;
	description?: string;
	version?: string;
	category?: string;
	homepage?: string;
	author?: string | { name: string; email?: string };
}

export interface ClaudeMarketplaceIndex {
	name: string;
	owner?: string | { name: string; email?: string };
	plugins: ClaudeMarketplacePlugin[];
}

export interface MarketPlugin {
	id: string;
	titleZh: string;
	titleEn: string;
	author: string;
	publisher: string;
	tagline: string;
	publishDate: string;
	homepage?: string;
	repository?: string;
	labels: string[];
	featured?: boolean;
	icon: PluginIconKey;
	tone?: PluginTone;
	shelf: PluginShelf;
	source: PluginSourceKind;
	category: PluginCategory;
	verified: boolean;
	version: string;
	latestVersion: string;
	versions: PluginVersionRecord[];
	desc: string;
	skills: string[];
	mcp: string[];
	hooks: string[];
	skillDetails: PluginItemDetail[];
	mcpDetails: PluginItemDetail[];
	runtime: PluginRuntime;
	installKind: 'claude-plugin' | 'npm' | 'git' | 'mcp-manifest';
	installRef: string;
	envKeys: string[];
	installed: boolean;
	enabled: boolean;
	envValues: Record<string, string>;
	stars?: number;
	downloads30d?: number;
	dshCategory?: string;
	searchText?: string;
}

const NPM_NAME_RE = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;
const SHA40_RE = /^[0-9a-f]{40}$/;
const LOCALE_KEY_RE = /^[a-z]{2,8}(-[a-z0-9]{1,8})*$/;

const isObject = (v: unknown): v is Record<string, unknown> =>
	!!v && typeof v === 'object' && !Array.isArray(v);

export function pickText(text: LocalizedText | undefined, lang: 'zh' | 'en' = 'zh'): string {
	if (!text) return '';
	if (typeof text === 'string') return text;
	return (lang === 'zh' ? text.zh : text.en) || text.en || text.zh || Object.values(text).find(Boolean) || '';
}

function fmtUnixDate(ts?: number): string {
	if (!ts || !Number.isFinite(ts)) return '2026-12-01';
	const ms = ts > 1e12 ? ts : ts * 1000;
	try {
		return new Date(ms).toISOString().slice(0, 10);
	} catch {
		return '2026-12-01';
	}
}

export const DSH_CATEGORY_LABELS: Record<string, string> = {
	agi: 'AGI 架构探索',
	ui: 'UI 增强',
	usage: '用量与计费',
	theme: '主题与外观',
	model: '模型与账号接入',
	identity: '身份与通信',
	session: '会话与消息',
	memory: '记忆',
	tools: '工具与能力',
	wsl: 'WSL 与 Windows 互操作',
	browser: '浏览器与网页',
	vision: '视觉与多模态',
	voice: '语音与音频',
	docs: '文档与渲染',
	skill: '技能包',
	workflow: '工作流与自动化',
	git: 'Git 与代码评审',
	notify: '通知与集成',
	dev: '开发与运行时',
	security: '安全与权限',
	remote: '远程与移动端',
	market: '插件市场与管理',
	fun: '娱乐'
};

function dshIconForCategory(cat?: string): { icon: PluginIconKey; tone: PluginTone; pluginCat: PluginCategory } {
	switch (cat) {
		case 'memory': return { icon: 'atom', tone: 'violet', pluginCat: 'data' };
		case 'session': return { icon: 'layers', tone: 'indigo', pluginCat: 'collab' };
		case 'usage': return { icon: 'bolt', tone: 'amber', pluginCat: 'data' };
		case 'security': return { icon: 'shield', tone: 'emerald', pluginCat: 'dev' };
		case 'browser': return { icon: 'globe', tone: 'teal', pluginCat: 'auto' };
		case 'remote': return { icon: 'terminal', tone: 'slate', pluginCat: 'auto' };
		case 'git': return { icon: 'branch', tone: 'amber', pluginCat: 'dev' };
		case 'docs': return { icon: 'doc', tone: 'blue', pluginCat: 'docs' };
		case 'theme':
		case 'ui': return { icon: 'palette', tone: 'rose', pluginCat: 'docs' };
		case 'model': return { icon: 'robot', tone: 'indigo', pluginCat: 'dev' };
		case 'vision':
		case 'voice': return { icon: 'spark', tone: 'rose', pluginCat: 'docs' };
		case 'workflow': return { icon: 'flow', tone: 'blue', pluginCat: 'auto' };
		case 'skill': return { icon: 'wrench', tone: 'emerald', pluginCat: 'dev' };
		case 'dev': return { icon: 'code', tone: 'teal', pluginCat: 'dev' };
		case 'notify':
		case 'identity': return { icon: 'slack', tone: 'indigo', pluginCat: 'collab' };
		case 'market': return { icon: 'briefcase', tone: 'violet', pluginCat: 'collab' };
		case 'fun': return { icon: 'spark', tone: 'amber', pluginCat: 'collab' };
		case 'agi': return { icon: 'flask', tone: 'violet', pluginCat: 'auto' };
		case 'wsl': return { icon: 'cube', tone: 'blue', pluginCat: 'dev' };
		default: return { icon: 'cpu', tone: 'teal', pluginCat: 'dev' };
	}
}

function claudeMetaForCategory(cat?: string): { shelf: PluginShelf; icon: PluginIconKey; tone: PluginTone; pluginCat: PluginCategory } {
	switch ((cat || '').toLowerCase()) {
		case 'database': return { shelf: 'cloud', icon: 'db', tone: 'teal', pluginCat: 'data' };
		case 'deployment': return { shelf: 'cloud', icon: 'rocket', tone: 'slate', pluginCat: 'dev' };
		case 'security': return { shelf: 'dev', icon: 'shield', tone: 'emerald', pluginCat: 'dev' };
		case 'monitoring': return { shelf: 'dev', icon: 'gauge', tone: 'amber', pluginCat: 'dev' };
		case 'testing': return { shelf: 'auto', icon: 'test', tone: 'teal', pluginCat: 'auto' };
		case 'design': return { shelf: 'design', icon: 'palette', tone: 'rose', pluginCat: 'docs' };
		case 'automation': return { shelf: 'auto', icon: 'flow', tone: 'indigo', pluginCat: 'auto' };
		case 'productivity': return { shelf: 'collab', icon: 'briefcase', tone: 'blue', pluginCat: 'collab' };
		case 'location': return { shelf: 'collab', icon: 'compass', tone: 'emerald', pluginCat: 'collab' };
		case 'learning':
		case 'math': return { shelf: 'research', icon: 'book', tone: 'violet', pluginCat: 'data' };
		case 'migration': return { shelf: 'cloud', icon: 'wrench', tone: 'amber', pluginCat: 'dev' };
		default: return { shelf: 'dev', icon: 'code', tone: 'indigo', pluginCat: 'dev' };
	}
}

function cleanDshTitle(name: string, rawTitle?: LocalizedText): string {
	const t = pickText(rawTitle, 'zh').trim();
	// Many dshmarket entries put "owner/repo" in `title`; prefer the readable package name.
	if (!t || t.includes('/')) {
		return name.replace(/^@[^/]+\//, '');
	}
	return t;
}

/** Fast fault-tolerant adapter for live `dshmarket.com/index.json` Format 1 entries. */
export function adaptDshEntry(entry: DshPluginEntry): MarketPlugin | null {
	if (!entry || typeof entry.name !== 'string' || !entry.name.trim()) return null;
	const name = entry.name.trim();
	const rawCat = entry.metadata?.category ?? entry.category;
	const { icon, tone, pluginCat } = dshIconForCategory(rawCat);
	const descZh = pickText(entry.description, 'zh').trim();
	const descEn = pickText(entry.description, 'en').trim();
	const desc = descZh || descEn || `DeepSeek Harness 生态插件 ${name}`;
	const repoRaw = entry.repository;
	const repository = typeof repoRaw === 'string' ? repoRaw : repoRaw?.url;
	const homepage = typeof entry.homepage === 'string' ? entry.homepage : repository;
	const authorFromTitle =
		typeof entry.title === 'string' && entry.title.includes('/') ? entry.title.split('/')[0] : '';
	const author =
		(typeof entry.author === 'string' ? entry.author : entry.author?.name) ||
		authorFromTitle ||
		'dsh-community';

	const vers = Array.isArray(entry.versions) && entry.versions.length
		? [...entry.versions].sort((a, b) => (b.publishTimestamp || 0) - (a.publishTimestamp || 0))
		: [];
	const latest = vers[0]?.version || '1.0.0';
	const latestDate = fmtUnixDate(vers[0]?.publishTimestamp);
	const srcType = vers[0]?.source?.type === 'git' ? 'git' : 'npm';
	const stars = Number(entry.metadata?.sortKeys?.github_stars || 0) || 0;
	const downloads30d = Number(entry.metadata?.sortKeys?.downloads_30d || 0) || 0;
	const runtime: PluginRuntime = rawCat === 'skill' ? 'native' : 'dsh-acp';
	const titleZh = cleanDshTitle(name, entry.title);
	const titleEn = name;
	const labels: string[] = [runtime === 'dsh-acp' ? 'dsh-acp' : 'native'];
	if (rawCat === 'tools' || name.includes('mcp')) labels.push('mcp');

	const versions: PluginVersionRecord[] = vers.length
		? vers.slice(0, 6).map((v, idx) => ({
				version: v.version,
				date: fmtUnixDate(v.publishTimestamp),
				recommended: idx === 0,
				prerelease: v.version.includes('-'),
				compatible: true
			}))
		: [{ version: latest, date: latestDate, recommended: true, compatible: true }];

	const catLabel = rawCat ? DSH_CATEGORY_LABELS[rawCat] || rawCat : '';
	const rawTitleEn = pickText(entry.title, 'en').trim();
	const searchText = `${name} ${titleZh} ${rawTitleEn} ${descZh} ${descEn} ${author} ${catLabel} dsh deepseek harness`.toLowerCase();

	return {
		id: name,
		titleZh,
		titleEn,
		author,
		publisher: 'DSH Market',
		tagline: desc,
		publishDate: latestDate,
		homepage,
		repository,
		labels,
		icon,
		tone,
		shelf: 'dsh',
		source: 'dsh',
		category: pluginCat,
		verified: stars >= 200 || downloads30d >= 10000,
		version: latest,
		latestVersion: latest,
		versions,
		desc,
		skills: rawCat === 'skill' ? [name.replace(/^@[^/]+\//, '')] : [],
		mcp: [],
		hooks: [],
		skillDetails: rawCat === 'skill' ? [{ name, summary: desc }] : [],
		mcpDetails: [],
		runtime,
		installKind: srcType,
		installRef: `${srcType}:${name}@${latest}`,
		envKeys: [],
		installed: false,
		enabled: false,
		envValues: {},
		stars,
		downloads30d,
		dshCategory: rawCat,
		searchText
	};
}

/** Fast fault-tolerant adapter for live `anthropics/claude-plugins-official` entries. */
export function adaptClaudeEntry(entry: ClaudeMarketplacePlugin): MarketPlugin | null {
	if (!entry || typeof entry.name !== 'string' || !entry.name.trim()) return null;
	const name = entry.name.trim();
	const meta = claudeMetaForCategory(entry.category);
	const desc = (entry.description || `Claude Code 官方插件 ${name}`).trim();
	const author =
		(typeof entry.author === 'string' ? entry.author : entry.author?.name) || 'Anthropic';
	const srcUrl =
		typeof entry.source === 'string'
			? entry.source.startsWith('http')
				? entry.source
				: undefined
			: typeof entry.source?.url === 'string'
				? entry.source.url
				: undefined;
	const version = entry.version || '1.0.0';
	const id = `claude/${name}`;
	const title = name
		.split('-')
		.map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
		.join(' ');
	const searchText = `${id} ${name} ${title} ${desc} ${author} ${entry.category || ''} claude code`.toLowerCase();

	return {
		id,
		titleZh: title,
		titleEn: title,
		author,
		publisher: 'Claude Code',
		tagline: desc,
		publishDate: '2026-12-20',
		homepage: entry.homepage || srcUrl,
		repository: srcUrl,
		labels: ['verified', 'native', 'claude-code'],
		icon: meta.icon,
		tone: meta.tone,
		shelf: meta.shelf,
		source: 'claude',
		category: meta.pluginCat,
		verified: true,
		version,
		latestVersion: version,
		versions: [{ version, date: '2026-12-20', recommended: true, compatible: true }],
		desc,
		skills: [name],
		mcp: [],
		hooks: [],
		skillDetails: [{ name, summary: desc }],
		mcpDetails: [],
		runtime: 'native',
		installKind: 'claude-plugin',
		installRef: `claude-plugin:${name}@${version}`,
		envKeys: [],
		installed: false,
		enabled: false,
		envValues: {},
		searchText
	};
}

/** Recognizes Git repository index addresses (https://github.com/owner/repo, git@..., git+https://...). */
export function parseGitRepoAddress(raw: string): { isGit: boolean; githubSlug?: string } {
	const s = raw.trim();
	const ghHttps = s.match(/^(?:git\+)?https:\/\/github\.com\/([^/\s]+)\/([^/\s#?]+?)(?:\.git)?\/?$/i);
	if (ghHttps) return { isGit: true, githubSlug: `${ghHttps[1]}/${ghHttps[2]}` };
	const ghSsh = s.match(/^git@github\.com:([^/\s]+)\/([^/\s]+?)(?:\.git)?$/i);
	if (ghSsh) return { isGit: true, githubSlug: `${ghSsh[1]}/${ghSsh[2]}` };
	if (/^git\+https:\/\/|^git@|\.git$/i.test(s)) return { isGit: true };
	return { isGit: false };
}

function checkLocalized(v: unknown, path: string, errors: string[]): boolean {
	if (typeof v === 'string') return v.trim().length > 0;
	if (!isObject(v)) {
		errors.push(`${path}: expected string or localized object`);
		return false;
	}
	if (typeof v.en !== 'string' || !v.en.trim()) {
		errors.push(`${path}.en: missing required "en" key`);
		return false;
	}
	for (const [k, val] of Object.entries(v)) {
		if (!LOCALE_KEY_RE.test(k)) errors.push(`${path}.${k}: invalid locale key`);
		if (typeof val !== 'string') errors.push(`${path}.${k}: expected string`);
	}
	return true;
}

/** Strictly validates a DSH Format 1 plugin market index document. */
export function parseMarketIndex(
	doc: unknown
): { ok: true; index: DshMarketIndex } | { ok: false; errors: string[] } {
	const errors: string[] = [];
	if (!isObject(doc)) return { ok: false, errors: ['$: expected JSON object'] };
	if (doc.format !== 1) errors.push(`$.format: expected 1 (received ${JSON.stringify(doc.format)})`);

	const meta = isObject(doc.metadata) ? doc.metadata : undefined;
	const declaredCats = meta && isObject(meta.categories) ? new Set(Object.keys(meta.categories)) : null;
	const declaredLabels = meta && isObject(meta.labels) ? new Set(Object.keys(meta.labels)) : null;

	if (!Array.isArray(doc.plugins) || doc.plugins.length === 0) {
		errors.push('$.plugins: expected non-empty array');
	} else {
		const seen = new Set<string>();
		doc.plugins.forEach((entry, i) => {
			const p = `$.plugins[${i}]`;
			if (!isObject(entry)) {
				errors.push(`${p}: expected object`);
				return;
			}
			if (typeof entry.name !== 'string' || entry.name.length > 214 || !NPM_NAME_RE.test(entry.name)) {
				errors.push(`${p}.name: invalid npm package name`);
			} else if (seen.has(entry.name)) {
				errors.push(`${p}.name: duplicate plugin "${entry.name}"`);
			} else {
				seen.add(entry.name);
			}
			if (entry.title === undefined) errors.push(`${p}.title: required`);
			else checkLocalized(entry.title, `${p}.title`, errors);

			if (entry.description !== undefined) checkLocalized(entry.description, `${p}.description`, errors);

			if (typeof entry.category === 'string' && declaredCats && !declaredCats.has(entry.category)) {
				errors.push(`${p}.category: undeclared category "${entry.category}"`);
			}
			if (Array.isArray(entry.labels) && declaredLabels) {
				entry.labels.forEach((lbl, li) => {
					if (typeof lbl !== 'string' || !declaredLabels.has(lbl)) {
						errors.push(`${p}.labels[${li}]: undeclared label "${String(lbl)}"`);
					}
				});
			}

			if (!Array.isArray(entry.versions) || entry.versions.length === 0) {
				errors.push(`${p}.versions: expected non-empty array`);
			} else {
				entry.versions.forEach((ver, vi) => {
					const vp = `${p}.versions[${vi}]`;
					if (!isObject(ver)) {
						errors.push(`${vp}: expected object`);
						return;
					}
					if (typeof ver.version !== 'string' || !SEMVER_RE.test(ver.version)) {
						errors.push(`${vp}.version: expected exact SemVer`);
					}
					if (typeof ver.publishTimestamp !== 'number' || !Number.isInteger(ver.publishTimestamp)) {
						errors.push(`${vp}.publishTimestamp: expected integer unix timestamp`);
					}
					if (!isObject(ver.source) || (ver.source.type !== 'npm' && ver.source.type !== 'git')) {
						errors.push(`${vp}.source: expected type "npm" or "git"`);
					} else if (ver.source.type === 'git') {
						if (typeof ver.source.url !== 'string' || !/^https:\/\/.+/.test(ver.source.url)) {
							errors.push(`${vp}.source.url: expected https URL`);
						}
						if (typeof ver.source.commit !== 'string' || !SHA40_RE.test(ver.source.commit)) {
							errors.push(`${vp}.source.commit: expected 40-char lowercase hex SHA`);
						}
					}
				});
			}
		});
	}

	if (errors.length > 0) return { ok: false, errors };
	return { ok: true, index: doc as unknown as DshMarketIndex };
}

/** Validates a Claude Code `.claude-plugin/marketplace.json` document. */
export function parseClaudeMarketplace(
	doc: unknown
): { ok: true; index: ClaudeMarketplaceIndex } | { ok: false; errors: string[] } {
	const errors: string[] = [];
	if (!isObject(doc)) return { ok: false, errors: ['$: expected JSON object'] };
	if (typeof doc.name !== 'string' || !doc.name.trim()) {
		errors.push('$.name: required marketplace name');
	}
	if (doc.owner !== undefined && typeof doc.owner !== 'string' && !isObject(doc.owner)) {
		errors.push('$.owner: expected string or owner object');
	}
	if (!Array.isArray(doc.plugins) || doc.plugins.length === 0) {
		errors.push('$.plugins: expected non-empty array');
	} else {
		const seen = new Set<string>();
		doc.plugins.forEach((entry, i) => {
			const p = `$.plugins[${i}]`;
			if (!isObject(entry)) {
				errors.push(`${p}: expected object`);
				return;
			}
			if (typeof entry.name !== 'string' || !entry.name.trim()) {
				errors.push(`${p}.name: required plugin name`);
			} else if (seen.has(entry.name)) {
				errors.push(`${p}.name: duplicate plugin "${entry.name}"`);
			} else {
				seen.add(entry.name);
			}
			const validSource =
				(typeof entry.source === 'string' && entry.source.trim().length > 0) || isObject(entry.source);
			if (!validSource) {
				errors.push(`${p}.source: expected source path/URL string or object`);
			}
			if (entry.description !== undefined && typeof entry.description !== 'string') {
				errors.push(`${p}.description: expected string`);
			}
		});
	}
	if (errors.length > 0) return { ok: false, errors };
	return { ok: true, index: doc as unknown as ClaudeMarketplaceIndex };
}

export const SHELF_DEFS: { key: PluginShelf; title: string; subtitle: string }[] = [
	{
		key: 'dsh',
		title: 'DeepSeek Harness 生态',
		subtitle: '直接适配 DSH Market 官方索引，覆盖记忆、上下文、安全、远程与工作流插件。'
	},
	{ key: 'dev', title: '开发与代码协作', subtitle: '代码审查、Issue 跟踪、线上报错定位与实时技术文档。' },
	{ key: 'cloud', title: '数据库与云部署', subtitle: '连接数据库、云函数、容器编排与支付基础设施。' },
	{ key: 'collab', title: '办公与知识协作', subtitle: '打通文档、知识库、团队沟通与项目管理工作区。' },
	{ key: 'design', title: '设计与前端工程', subtitle: '设计稿还原、视觉规范审校、组件与前端性能诊断。' },
	{ key: 'auto', title: '浏览器与自动化', subtitle: '无头浏览器巡检、DevTools 调试、网页抓取与工作流编排。' },
	{ key: 'research', title: '搜索、文档与科研', subtitle: '语义联网检索、模型库、PDF/表格解析与架构图生成。' }
];

export const CATEGORY_LABELS: Record<'all' | PluginCategory, string> = {
	all: '全部',
	dev: '开发',
	collab: '效率',
	docs: '设计',
	data: '数据',
	auto: '自动化'
};

export const SOURCE_LABELS: Record<PluginSourceKind, string> = {
	claude: 'Claude Code 生态',
	dsh: 'DeepSeek Harness 生态',
	mcp: 'MCP & Agent Skills',
	local: '本地导入'
};
