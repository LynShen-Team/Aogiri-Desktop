// Reactive store for Aogiri Desktop's plugin marketplace:
//   - Built-in curated baseline (real top DSH Market + Claude + MCP + Computer Use)
//   - Live sync from DSH Market (dshmarket.com / jsDelivr fallback, ~9,424 plugins)
//   - Live sync from Claude Code Official Marketplace (~316 plugins)
//   - Local imported plugin packages (persisted in localStorage)
// Uses `$state.raw` so holding ~9,760+ plugins has zero Svelte deep-proxy overhead.
import {
	adaptClaudeEntry,
	adaptDshEntry,
	type ClaudeMarketplacePlugin,
	type DshPluginEntry,
	type MarketPlugin
} from './dshMarket';
import { SEED_PLUGINS } from './catalog';

const STORE_KEY = 'aogiri-plugin-market-v7';
const DSH_FEED_URLS = [
	'https://dshmarket.com/index.json',
	'https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json'
];
const CLAUDE_FEED_URL =
	'https://raw.githubusercontent.com/anthropics/claude-plugins-official/main/.claude-plugin/marketplace.json';

export interface LocalImportSpec {
	format: 'claude-plugin' | 'dsh' | 'mcp-skill';
	fileName: string;
	titleZh?: string;
	pkgId?: string;
	desc?: string;
	runtime?: 'native' | 'dsh-acp';
	skills?: string[];
	mcp?: string[];
	envKeys?: string[];
}

interface PersistedState {
	installed: Record<string, { enabled: boolean; version: string; envValues: Record<string, string> }>;
	localPlugins: MarketPlugin[];
}

function readPersisted(): PersistedState {
	try {
		const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') as Partial<PersistedState>;
		return {
			installed: raw.installed ?? {},
			localPlugins: Array.isArray(raw.localPlugins) ? raw.localPlugins : []
		};
	} catch {
		return { installed: {}, localPlugins: [] };
	}
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 12000): Promise<unknown> {
	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), timeoutMs);
	try {
		const res = await fetch(url, { signal: ctrl.signal });
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		return await res.json();
	} finally {
		clearTimeout(timer);
	}
}

class PluginMarketStore {
	plugins = $state.raw<MarketPlugin[]>([]);
	syncing = $state(false);
	liveLoaded = $state(false);
	dshLiveCount = $state(0);
	claudeLiveCount = $state(0);

	private loadPromise: Promise<void> | null = null;

	constructor() {
		this.hydrate();
	}

	private hydrate() {
		const saved = readPersisted();
		const merged = [...SEED_PLUGINS, ...saved.localPlugins];
		this.plugins = merged.map((p) => {
			const inst = saved.installed[p.id];
			if (!inst) return p;
			return {
				...p,
				installed: true,
				enabled: inst.enabled,
				version: inst.version || p.version,
				envValues: inst.envValues ?? p.envValues
			};
		});
	}

	private persist() {
		try {
			const installed: PersistedState['installed'] = {};
			const localPlugins: MarketPlugin[] = [];
			for (const p of this.plugins) {
				if (p.source === 'local') localPlugins.push(p);
				if (p.installed) {
					installed[p.id] = { enabled: p.enabled, version: p.version, envValues: { ...p.envValues } };
				}
			}
			// Never persist the ~9,700 live remote catalog entries into localStorage.
			localStorage.setItem(STORE_KEY, JSON.stringify({ installed, localPlugins }));
		} catch {
			/* ignore quota/private mode */
		}
	}

	/** Loads live DSH Market (~9,424 plugins) & Claude Code Official (~316 plugins). */
	loadLiveCatalogs(force = false): Promise<void> {
		if (this.liveLoaded && !force) return Promise.resolve();
		if (this.loadPromise && !force) return this.loadPromise;

		this.loadPromise = (async () => {
			this.syncing = true;
			try {
				const dshTask = (async (): Promise<MarketPlugin[]> => {
					for (const url of DSH_FEED_URLS) {
						try {
							const raw = (await fetchJsonWithTimeout(url, 12000)) as { plugins?: DshPluginEntry[] };
							if (!Array.isArray(raw?.plugins) || !raw.plugins.length) continue;
							const out: MarketPlugin[] = [];
							for (const entry of raw.plugins) {
								const adapted = adaptDshEntry(entry);
								if (adapted) out.push(adapted);
							}
							out.sort(
								(a, b) =>
									(b.downloads30d || 0) - (a.downloads30d || 0) ||
									(b.stars || 0) - (a.stars || 0)
							);
							return out;
						} catch {
							/* try fallback URL */
						}
					}
					return [];
				})();

				const claudeTask = (async (): Promise<MarketPlugin[]> => {
					try {
						const raw = (await fetchJsonWithTimeout(CLAUDE_FEED_URL, 10000)) as {
							plugins?: ClaudeMarketplacePlugin[];
						};
						if (!Array.isArray(raw?.plugins)) return [];
						const out: MarketPlugin[] = [];
						for (const entry of raw.plugins) {
							const adapted = adaptClaudeEntry(entry);
							if (adapted) out.push(adapted);
						}
						return out;
					} catch {
						return [];
					}
				})();

				const [dshList, claudeList] = await Promise.all([dshTask, claudeTask]);
				if (!dshList.length && !claudeList.length) return;

				this.dshLiveCount = dshList.length;
				this.claudeLiveCount = claudeList.length;

				const saved = readPersisted();
				const liveById = new Map<string, MarketPlugin>();
				for (const item of dshList) liveById.set(item.id, item);
				for (const item of claudeList) liveById.set(item.id, item);

				const currentLocal = this.plugins.filter((p) => p.source === 'local');
				const currentInstalled = new Map<string, MarketPlugin>();
				for (const p of this.plugins) {
					if (p.installed) currentInstalled.set(p.id, p);
				}

				const seenIds = new Set<string>();
				const merged: MarketPlugin[] = [];

				// 1. Keep curated seeds first, enriched with live stars/downloads/URLs.
				for (const seed of SEED_PLUGINS) {
					seenIds.add(seed.id);
					const live = liveById.get(seed.id);
					const inst = currentInstalled.get(seed.id);
					const savedInst = saved.installed[seed.id];
					merged.push({
						...seed,
						stars: live?.stars ?? seed.stars,
						downloads30d: live?.downloads30d ?? seed.downloads30d,
						homepage: seed.homepage || live?.homepage,
						repository: seed.repository || live?.repository,
						dshCategory: seed.dshCategory || live?.dshCategory,
						latestVersion: live?.latestVersion && seed.source === 'dsh' ? live.latestVersion : seed.latestVersion,
						installed: inst ? inst.installed : savedInst ? true : seed.installed,
						enabled: inst ? inst.enabled : savedInst ? savedInst.enabled : seed.enabled,
						version: inst ? inst.version : savedInst?.version || seed.version,
						envValues: inst ? inst.envValues : savedInst?.envValues ?? seed.envValues
					});
				}

				// 2. Keep locally imported plugins near the top.
				for (const lp of currentLocal) {
					if (seenIds.has(lp.id)) continue;
					seenIds.add(lp.id);
					merged.push(lp);
				}

				// 3. Append all remaining live DSH Market plugins (ranked by 30d downloads / stars).
				for (const item of dshList) {
					if (seenIds.has(item.id)) continue;
					seenIds.add(item.id);
					const inst = currentInstalled.get(item.id);
					const savedInst = saved.installed[item.id];
					merged.push(
						inst || savedInst
							? {
									...item,
									installed: true,
									enabled: inst ? inst.enabled : !!savedInst?.enabled,
									version: inst ? inst.version : savedInst?.version || item.version,
									envValues: inst ? inst.envValues : savedInst?.envValues ?? {}
								}
							: item
					);
				}

				// 4. Append all remaining live Claude Code Official plugins.
				for (const item of claudeList) {
					if (seenIds.has(item.id)) continue;
					seenIds.add(item.id);
					const inst = currentInstalled.get(item.id);
					const savedInst = saved.installed[item.id];
					merged.push(
						inst || savedInst
							? {
									...item,
									installed: true,
									enabled: inst ? inst.enabled : !!savedInst?.enabled,
									version: inst ? inst.version : savedInst?.version || item.version,
									envValues: inst ? inst.envValues : savedInst?.envValues ?? {}
								}
							: item
					);
				}

				this.plugins = merged;
				this.liveLoaded = true;
			} finally {
				this.syncing = false;
				this.loadPromise = null;
			}
		})();

		return this.loadPromise;
	}

	async refreshCatalog() {
		await this.loadLiveCatalogs(true);
	}

	installVersion(id: string, version?: string) {
		this.plugins = this.plugins.map((p) =>
			p.id === id ? { ...p, installed: true, enabled: true, version: version || p.latestVersion } : p
		);
		this.persist();
	}

	install(id: string) {
		this.installVersion(id);
	}

	uninstall(id: string) {
		const target = this.plugins.find((p) => p.id === id);
		if (target?.source === 'local') {
			this.plugins = this.plugins.filter((p) => p.id !== id);
		} else {
			this.plugins = this.plugins.map((p) => (p.id === id ? { ...p, installed: false, enabled: false } : p));
		}
		this.persist();
	}

	toggleEnabled(id: string, enabled?: boolean) {
		this.plugins = this.plugins.map((p) => (p.id === id ? { ...p, enabled: enabled ?? !p.enabled } : p));
		this.persist();
	}

	update(id: string, version?: string) {
		this.installVersion(id, version || undefined);
	}

	saveEnv(id: string, values: Record<string, string>) {
		this.plugins = this.plugins.map((p) => (p.id === id ? { ...p, envValues: { ...values } } : p));
		this.persist();
	}

	/** Imports a user-downloaded local plugin package directly into Installed plugins. */
	importLocalPlugin(spec: LocalImportSpec): { ok: true; plugin: MarketPlugin } | { ok: false; error: string } {
		const name = spec.fileName.trim();
		if (!name || /bad|invalid/i.test(name)) {
			return {
				ok: false,
				error: '无法识别插件清单：缺少有效的 manifest（.claude-plugin / plugin.json / SKILL.md）'
			};
		}

		const slug =
			name
				.replace(/\.(zip|tgz|tar\.gz|json|md)$/i, '')
				.toLowerCase()
				.replace(/[^a-z0-9-_]+/g, '-')
				.replace(/^-|-$/g, '') || 'custom-plugin';

		const runtime = spec.runtime ?? 'native';
		const skills = spec.skills ?? ['custom-skill'];
		const mcp = spec.mcp ?? [];
		const id = spec.pkgId || `local/${slug}`;
		const titleZh = spec.titleZh || slug;
		const desc =
			spec.desc ||
			`从本地文件 ${name} 导入的${spec.format === 'claude-plugin' ? ' Claude Code 插件包' : spec.format === 'dsh' ? ' DeepSeek Harness 插件包' : ' MCP / SKILL.md 扩展'}。`;

		const labels: string[] = [runtime === 'dsh-acp' ? 'dsh-acp' : 'native'];
		if (spec.format === 'claude-plugin') labels.push('claude-code');
		if (mcp.length) labels.push('mcp');

		const plugin: MarketPlugin = {
			id,
			titleZh,
			titleEn: slug,
			author: '本地导入',
			publisher: '本地导入',
			tagline: desc,
			publishDate: '2026-12-30',
			labels,
			icon: spec.format === 'claude-plugin' ? 'bolt' : spec.format === 'dsh' ? 'cpu' : 'doc',
			tone: 'amber',
			shelf: 'dev',
			source: 'local',
			category: 'dev',
			verified: false,
			version: '1.0.0',
			latestVersion: '1.0.0',
			versions: [{ version: '1.0.0', date: '2026-12-30', recommended: true, compatible: true, note: `导入自 ${name}` }],
			desc,
			skills,
			mcp,
			hooks: [],
			skillDetails: skills.map((s) => ({ name: s, summary: `由本地包 ${name} 提供的技能` })),
			mcpDetails: mcp.map((m) => ({ name: m, summary: `由本地包 ${name} 提供的 MCP 工具` })),
			runtime,
			installKind:
				spec.format === 'claude-plugin' ? 'claude-plugin' : spec.format === 'dsh' ? 'npm' : 'mcp-manifest',
			installRef: `local:${name}`,
			envKeys: spec.envKeys ?? [],
			installed: true,
			enabled: true,
			envValues: {},
			searchText: `${id} ${titleZh} ${slug} ${desc} 本地导入`.toLowerCase()
		};

		const exists = this.plugins.some((p) => p.id === plugin.id);
		this.plugins = exists
			? this.plugins.map((p) => (p.id === plugin.id ? plugin : p))
			: [plugin, ...this.plugins];
		this.persist();
		return { ok: true, plugin };
	}
}

export const pluginMarket = new PluginMarketStore();
