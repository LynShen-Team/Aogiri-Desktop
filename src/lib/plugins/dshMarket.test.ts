import { describe, expect, it } from 'vitest';
import {
	adaptClaudeEntry,
	adaptDshEntry,
	parseClaudeMarketplace,
	parseGitRepoAddress,
	parseMarketIndex,
	pickText,
	type DshPluginEntry
} from './dshMarket';

const validDshDoc = {
	format: 1,
	metadata: {
		categories: {
			context: { en: 'Context', zh: '上下文' },
			safety: { en: 'Safety', zh: '安全' }
		},
		labels: {
			featured: { en: 'Featured', zh: '精选' }
		}
	},
	plugins: [
		{
			name: '@acme/context-boost',
			title: { zh: '上下文增强', en: 'Context Boost' },
			description: { zh: '智能压缩长会话上下文', en: 'Compress long conversation contexts' },
			author: { name: 'Acme' },
			repository: 'https://github.com/acme/context-boost',
			category: 'context',
			labels: ['featured'],
			metadata: {
				keywords: ['context', 'memory'],
				sortKeys: { github_stars: 1234, downloads_30d: 56789 }
			},
			versions: [
				{
					version: '1.2.0',
					publishTimestamp: 1735689600,
					source: { type: 'npm' },
					engines: { dsh: '>=0.5.0' }
				},
				{
					version: '1.1.0',
					publishTimestamp: 1733097600,
					source: {
						type: 'git',
						url: 'https://github.com/acme/context-boost.git',
						commit: '0123456789abcdef0123456789abcdef01234567'
					}
				}
			]
		}
	]
};

describe('dshMarket parsers & adapters', () => {
	it('picks localized text with fallback', () => {
		expect(pickText({ zh: '中文', en: 'English' }, 'zh')).toBe('中文');
		expect(pickText({ zh: '中文', en: 'English' }, 'en')).toBe('English');
		expect(pickText({ en: 'English only' }, 'zh')).toBe('English only');
		expect(pickText('plain', 'zh')).toBe('plain');
		expect(pickText(undefined, 'zh')).toBe('');
	});

	it('validates a Format 1 DSH market index and rejects invalid docs', () => {
		const ok = parseMarketIndex(validDshDoc);
		expect(ok.ok).toBe(true);
		if (ok.ok) expect(ok.index.plugins).toHaveLength(1);

		const badFormat = parseMarketIndex({ ...validDshDoc, format: 2 });
		expect(badFormat.ok).toBe(false);

		const badCategory = parseMarketIndex({
			...validDshDoc,
			plugins: [{ ...validDshDoc.plugins[0], category: 'nonexistent' }]
		});
		expect(badCategory.ok).toBe(false);

		const dupName = parseMarketIndex({
			...validDshDoc,
			plugins: [validDshDoc.plugins[0], validDshDoc.plugins[0]]
		});
		expect(dupName.ok).toBe(false);

		const badSha = parseMarketIndex({
			...validDshDoc,
			plugins: [
				{
					...validDshDoc.plugins[0],
					versions: [
						{
							version: '1.0.0',
							publishTimestamp: 1735689600,
							source: {
								type: 'git',
								url: 'https://github.com/acme/x.git',
								commit: 'not-a-sha'
							}
						}
					]
				}
			]
		});
		expect(badSha.ok).toBe(false);
	});

	it('adapts a DSH Format 1 entry into a MarketPlugin with stats & searchText', () => {
		const plugin = adaptDshEntry(validDshDoc.plugins[0] as DshPluginEntry);
		expect(plugin).not.toBeNull();
		expect(plugin!.id).toBe('@acme/context-boost');
		expect(plugin!.source).toBe('dsh');
		expect(plugin!.titleZh).toBe('上下文增强');
		expect(plugin!.latestVersion).toBe('1.2.0');
		expect(plugin!.stars).toBe(1234);
		expect(plugin!.downloads30d).toBe(56789);
		expect(plugin!.versions).toHaveLength(2);
		expect(plugin!.searchText).toContain('context boost');
		expect(plugin!.searchText).toContain('上下文增强');
	});

	it('parses and adapts a Claude Code marketplace document', () => {
		const doc = {
			name: 'claude-plugins-official',
			owner: { name: 'Anthropic' },
			plugins: [
				{
					name: 'github-pr',
					description: 'Review GitHub pull requests and run CI checks',
					source: './plugins/github-pr',
					category: 'development',
					homepage: 'https://github.com/anthropics/claude-plugins-official'
				},
				{
					name: 'figma-design',
					description: 'Inspect Figma frames and design tokens',
					source: './plugins/figma-design',
					category: 'design',
					version: '0.4.2'
				}
			]
		};
		const parsed = parseClaudeMarketplace(doc);
		expect(parsed.ok).toBe(true);

		const bad = parseClaudeMarketplace({ name: '', plugins: [] });
		expect(bad.ok).toBe(false);

		const adapted = adaptClaudeEntry(doc.plugins[0]);
		expect(adapted).not.toBeNull();
		expect(adapted!.source).toBe('claude');
		expect(adapted!.id).toContain('github-pr');
		expect(adapted!.desc.length).toBeGreaterThan(0);
	});

	it('parses GitHub repository slugs cleanly', () => {
		expect(parseGitRepoAddress('https://github.com/owner/repo.git')).toEqual({
			isGit: true,
			githubSlug: 'owner/repo'
		});
		expect(parseGitRepoAddress('git@github.com:owner/repo.git')).toEqual({
			isGit: true,
			githubSlug: 'owner/repo'
		});
		expect(parseGitRepoAddress('https://example.com/plugin')).toEqual({
			isGit: false
		});
	});
});
