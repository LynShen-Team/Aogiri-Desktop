<script lang="ts">
	// 插件页（覆盖画布，左侧栏保留）：布局对标 Antigravity 插件市场
	//   - 默认展示精选子集（4 分类 × 2×2 = 16 个），实时接入 DSH Market（9,424+）
	//     与 Claude Code 官方市场（316+），支持毫秒级全局搜索与分页浏览
	//   - 无「索引源管理」，用户直接使用或通过右侧菜单导入本地插件包
	import { onMount } from 'svelte';
	import ArrowLeftIcon from 'phosphor-svelte/lib/ArrowLeftIcon';
	import ArrowsClockwiseIcon from 'phosphor-svelte/lib/ArrowsClockwiseIcon';
	import AtomIcon from 'phosphor-svelte/lib/AtomIcon';
	import BookOpenIcon from 'phosphor-svelte/lib/BookOpenIcon';
	import BriefcaseIcon from 'phosphor-svelte/lib/BriefcaseIcon';
	import BrowsersIcon from 'phosphor-svelte/lib/BrowsersIcon';
	import BugIcon from 'phosphor-svelte/lib/BugIcon';
	import CaretRightIcon from 'phosphor-svelte/lib/CaretRightIcon';
	import ChatCircleTextIcon from 'phosphor-svelte/lib/ChatCircleTextIcon';
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import CircleNotchIcon from 'phosphor-svelte/lib/CircleNotchIcon';
	import CloudIcon from 'phosphor-svelte/lib/CloudIcon';
	import CodeIcon from 'phosphor-svelte/lib/CodeIcon';
	import CompassIcon from 'phosphor-svelte/lib/CompassIcon';
	import CpuIcon from 'phosphor-svelte/lib/CpuIcon';
	import CubeIcon from 'phosphor-svelte/lib/CubeIcon';
	import DatabaseIcon from 'phosphor-svelte/lib/DatabaseIcon';
	import FigmaLogoIcon from 'phosphor-svelte/lib/FigmaLogoIcon';
	import FilePdfIcon from 'phosphor-svelte/lib/FilePdfIcon';
	import FileTextIcon from 'phosphor-svelte/lib/FileTextIcon';
	import FireIcon from 'phosphor-svelte/lib/FireIcon';
	import FlaskIcon from 'phosphor-svelte/lib/FlaskIcon';
	import FlowArrowIcon from 'phosphor-svelte/lib/FlowArrowIcon';
	import FunnelSimpleIcon from 'phosphor-svelte/lib/FunnelSimpleIcon';
	import GaugeIcon from 'phosphor-svelte/lib/GaugeIcon';
	import GitBranchIcon from 'phosphor-svelte/lib/GitBranchIcon';
	import GitPullRequestIcon from 'phosphor-svelte/lib/GitPullRequestIcon';
	import GithubLogoIcon from 'phosphor-svelte/lib/GithubLogoIcon';
	import GitlabLogoIcon from 'phosphor-svelte/lib/GitlabLogoIcon';
	import GlobeIcon from 'phosphor-svelte/lib/GlobeIcon';
	import GoogleLogoIcon from 'phosphor-svelte/lib/GoogleLogoIcon';
	import InfoIcon from 'phosphor-svelte/lib/InfoIcon';
	import KanbanIcon from 'phosphor-svelte/lib/KanbanIcon';
	import LightningIcon from 'phosphor-svelte/lib/LightningIcon';
	import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
	import MagnifyingGlassPlusIcon from 'phosphor-svelte/lib/MagnifyingGlassPlusIcon';
	import NotebookIcon from 'phosphor-svelte/lib/NotebookIcon';
	import NotionLogoIcon from 'phosphor-svelte/lib/NotionLogoIcon';
	import PaletteIcon from 'phosphor-svelte/lib/PaletteIcon';
	import PenNibIcon from 'phosphor-svelte/lib/PenNibIcon';
	import PlugsConnectedIcon from 'phosphor-svelte/lib/PlugsConnectedIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import RobotIcon from 'phosphor-svelte/lib/RobotIcon';
	import RocketLaunchIcon from 'phosphor-svelte/lib/RocketLaunchIcon';
	import ShareNetworkIcon from 'phosphor-svelte/lib/ShareNetworkIcon';
	import ShieldCheckIcon from 'phosphor-svelte/lib/ShieldCheckIcon';
	import SlackLogoIcon from 'phosphor-svelte/lib/SlackLogoIcon';
	import SparkleIcon from 'phosphor-svelte/lib/SparkleIcon';
	import StackIcon from 'phosphor-svelte/lib/StackIcon';
	import StripeLogoIcon from 'phosphor-svelte/lib/StripeLogoIcon';
	import TableIcon from 'phosphor-svelte/lib/TableIcon';
	import TerminalWindowIcon from 'phosphor-svelte/lib/TerminalWindowIcon';
	import TestTubeIcon from 'phosphor-svelte/lib/TestTubeIcon';
	import UploadSimpleIcon from 'phosphor-svelte/lib/UploadSimpleIcon';
	import WrenchIcon from 'phosphor-svelte/lib/WrenchIcon';
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import { importScan } from '$lib/protocol';
	import { foreignPlugins, type ForeignPlugin } from '$lib/skills';
	import { SOURCE_LABELS as FOREIGN_SOURCE_LABELS } from '$lib/agentImport';
	import { paneOut } from '$lib/ui/motion';
	import { toast } from '$lib/ui/toast.svelte';
	import Button from '$lib/ui/Button.svelte';
	import Modal from '$lib/ui/Modal.svelte';
	import Notice from '$lib/ui/Notice.svelte';
	import Switch from '$lib/ui/Switch.svelte';
	import TextField from '$lib/ui/TextField.svelte';
	import {
		CATEGORY_LABELS,
		DSH_CATEGORY_LABELS,
		SHELF_DEFS,
		SOURCE_LABELS,
		type MarketPlugin,
		type PluginIconKey,
		type PluginShelf,
		type PluginTone,
		type PluginVersionRecord
	} from '$lib/plugins/dshMarket';
	import { pluginMarket } from '$lib/plugins/marketplace.svelte';
	import { computerUse } from '$lib/computerUse.svelte';
	import ComputerUseHud from '$lib/settings/ComputerUseHud.svelte';
	import PluginImportModal from '$lib/settings/PluginImportModal.svelte';

	let {
		onOpenImport = () => {}
	}: {
		onOpenImport?: () => void;
	} = $props();

	type TabKey = 'discover' | 'installed';
	type SortKey = 'default' | 'downloads' | 'stars' | 'updated' | 'name';
	type EcosystemKey = 'all' | 'dsh' | 'claude' | 'mcp';

	const ECOSYSTEM_DEFS: { key: EcosystemKey; label: string }[] = [
		{ key: 'all', label: '全部' },
		{ key: 'dsh', label: 'DeepSeek Harness 生态' },
		{ key: 'claude', label: 'Claude Code 生态' },
		{ key: 'mcp', label: 'MCP & Agent Skills' }
	];

	const LABEL_DEFS = [
		{ id: 'native', label: 'Aogiri 原生' },
		{ id: 'dsh-acp', label: 'DSH ACP' },
		{ id: 'mcp', label: '含 MCP' }
	] as const;

	const SORT_DEFS: { key: SortKey; label: string }[] = [
		{ key: 'default', label: '默认推荐' },
		{ key: 'downloads', label: '下载量最高' },
		{ key: 'stars', label: 'Star 最多' },
		{ key: 'updated', label: '最近更新' },
		{ key: 'name', label: '名称 A–Z' }
	];

	const HERO_SLOTS = [
		{ left: '6%', top: '18%', rot: '-4deg' },
		{ left: '22%', top: '55%', rot: '3deg' },
		{ left: '39%', top: '14%', rot: '-1.5deg' },
		{ left: '52%', top: '53%', rot: '-3deg' },
		{ left: '68%', top: '17%', rot: '3.5deg' },
		{ left: '80%', top: '48%', rot: '-2deg' }
	] as const;

	const FORMAT_LABELS: Record<MarketPlugin['installKind'], string> = {
		'claude-plugin': 'Claude Plugin',
		npm: 'DSH Format 1',
		git: 'DSH Format 1',
		'mcp-manifest': 'MCP / SKILL.md'
	};

	const ICON_MAP: Record<PluginIconKey, typeof CodeIcon> = {
		github: GithubLogoIcon,
		gitlab: GitlabLogoIcon,
		kanban: KanbanIcon,
		bug: BugIcon,
		book: BookOpenIcon,
		shield: ShieldCheckIcon,
		bolt: LightningIcon,
		db: DatabaseIcon,
		rocket: RocketLaunchIcon,
		cloud: CloudIcon,
		cube: CubeIcon,
		stripe: StripeLogoIcon,
		google: GoogleLogoIcon,
		notion: NotionLogoIcon,
		feishu: ChatCircleTextIcon,
		slack: SlackLogoIcon,
		notebook: NotebookIcon,
		briefcase: BriefcaseIcon,
		figma: FigmaLogoIcon,
		palette: PaletteIcon,
		spark: SparkleIcon,
		pen: PenNibIcon,
		layers: StackIcon,
		gauge: GaugeIcon,
		globe: GlobeIcon,
		browser: BrowsersIcon,
		fire: FireIcon,
		pr: GitPullRequestIcon,
		flow: FlowArrowIcon,
		test: TestTubeIcon,
		cpu: CpuIcon,
		terminal: TerminalWindowIcon,
		atom: AtomIcon,
		wrench: WrenchIcon,
		flask: FlaskIcon,
		network: ShareNetworkIcon,
		compass: CompassIcon,
		search: MagnifyingGlassPlusIcon,
		robot: RobotIcon,
		pdf: FilePdfIcon,
		table: TableIcon,
		branch: GitBranchIcon,
		code: CodeIcon,
		doc: FileTextIcon
	};

	const FEATURED_SHELF_KEYS: PluginShelf[] = ['dsh', 'dev', 'cloud', 'collab'];
	const SHELF_PREVIEW_LIMIT = 4;
	const PAGE_SIZE = 36;

	let tab = $state<TabKey>('discover');
	let pageScroller = $state<HTMLElement | null>(null);

	// 发现状态
	let selectedEcosystem = $state<EcosystemKey>('all');
	let selectedShelf = $state<'all' | PluginShelf>('all');
	let showAllShelves = $state(false);
	let discoverQuery = $state('');
	let selectedLabels = $state<string[]>([]);
	let sortBy = $state<SortKey>('default');
	let heroSelectedId = $state<string>('claude/figma-design');
	let displayLimit = $state(PAGE_SIZE);

	// 已安装筛选
	let installedQuery = $state('');

	// 内页详情与来源
	let detail = $state<{ id: string; from: 'discover' | 'installed' } | null>(null);
	let envDraft = $state<Record<string, string>>({});

	// 确认安装 / 导入弹窗 / 筛选菜单
	let confirmChoice = $state<{ plugin: MarketPlugin; version: string } | null>(null);
	let filterOpen = $state(false);
	let showImportModal = $state(false);
	let foreign = $state<ForeignPlugin[]>([]);

	$effect(() => {
		// 任意筛选条件变化时自动重置分页
		void discoverQuery;
		void selectedEcosystem;
		void selectedShelf;
		void selectedLabels;
		void sortBy;
		displayLimit = PAGE_SIZE;
	});

	onMount(() => {
		void pluginMarket.loadLiveCatalogs();
		void importScan()
			.then((res) => (foreign = foreignPlugins(res)))
			.catch(() => {});
		const onDocClick = (e: MouseEvent) => {
			const el = e.target as HTMLElement | null;
			if (!el?.closest('.filter-anchor')) filterOpen = false;
		};
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape' && filterOpen) {
				e.stopPropagation();
				filterOpen = false;
			}
		};
		window.addEventListener('click', onDocClick);
		window.addEventListener('keydown', onKeyDown);
		return () => {
			window.removeEventListener('click', onDocClick);
			window.removeEventListener('keydown', onKeyDown);
		};
	});

	const catalogPlugins = $derived(pluginMarket.plugins.filter((p) => p.source !== 'local'));
	const installedAll = $derived(pluginMarket.plugins.filter((p) => p.installed));

	const isFiltered = $derived(
		discoverQuery.trim().length > 0 ||
			selectedEcosystem !== 'all' ||
			selectedShelf !== 'all' ||
			selectedLabels.length > 0 ||
			sortBy !== 'default'
	);

	const activeFilterCount = $derived(
		(selectedEcosystem !== 'all' ? 1 : 0) +
			(selectedShelf !== 'all' ? 1 : 0) +
			selectedLabels.length +
			(sortBy !== 'default' ? 1 : 0)
	);

	const visibleShelves = $derived(
		showAllShelves ? SHELF_DEFS : SHELF_DEFS.filter((s) => FEATURED_SHELF_KEYS.includes(s.key))
	);
	const hiddenShelfCount = $derived(SHELF_DEFS.length - FEATURED_SHELF_KEYS.length);

	const onlyShelfSelected = $derived(
		selectedShelf !== 'all' &&
			discoverQuery.trim().length === 0 &&
			selectedEcosystem === 'all' &&
			selectedLabels.length === 0 &&
			sortBy === 'default'
	);

	const heroPlugins = $derived.by(() => {
		const preferredOrder = [
			'claude/figma-design',
			'claude/github-pr',
			'billion-context',
			'aogiri/computer-use',
			'dsh-context',
			'mcp/supabase'
		];
		const out: MarketPlugin[] = [];
		for (const id of preferredOrder) {
			const hit = catalogPlugins.find((p) => p.id === id);
			if (hit) out.push(hit);
		}
		for (const p of catalogPlugins) {
			if (out.length >= 6) break;
			if (!out.some((x) => x.id === p.id)) out.push(p);
		}
		return out.slice(0, 6);
	});

	const activeHeroPlugin = $derived.by(() => {
		return heroPlugins.find((p) => p.id === heroSelectedId) ?? heroPlugins[0] ?? null;
	});

	const discoverList = $derived.by(() => {
		const q = discoverQuery.trim().toLowerCase();
		const list = catalogPlugins.filter((p) => {
			if (selectedEcosystem !== 'all' && p.source !== selectedEcosystem) return false;
			if (selectedShelf !== 'all' && p.shelf !== selectedShelf) return false;
			if (selectedLabels.length && !selectedLabels.every((lbl) => p.labels.includes(lbl))) return false;
			if (q) {
				const hay =
					p.searchText ??
					`${p.titleZh} ${p.titleEn} ${p.id} ${p.tagline} ${p.desc} ${p.publisher} ${p.author}`.toLowerCase();
				if (!hay.includes(q)) return false;
			}
			return true;
		});
		if (sortBy === 'downloads') {
			return [...list].sort(
				(a, b) => (b.downloads30d || 0) - (a.downloads30d || 0) || (b.stars || 0) - (a.stars || 0)
			);
		}
		if (sortBy === 'stars') {
			return [...list].sort(
				(a, b) => (b.stars || 0) - (a.stars || 0) || (b.downloads30d || 0) - (a.downloads30d || 0)
			);
		}
		if (sortBy === 'updated') return [...list].sort((a, b) => b.publishDate.localeCompare(a.publishDate));
		if (sortBy === 'name') return [...list].sort((a, b) => a.titleZh.localeCompare(b.titleZh, 'zh-CN'));
		return list;
	});

	const shownDiscoverList = $derived(discoverList.slice(0, displayLimit));

	const installedList = $derived.by(() => {
		const q = installedQuery.trim().toLowerCase();
		return installedAll.filter(
			(p) => !q || `${p.titleZh} ${p.titleEn} ${p.id} ${p.publisher}`.toLowerCase().includes(q)
		);
	});

	const detailPlugin = $derived(detail ? pluginMarket.plugins.find((p) => p.id === detail!.id) ?? null : null);

	function visualFor(p: MarketPlugin): { Icon: typeof CodeIcon; tone: PluginTone } {
		return {
			Icon: ICON_MAP[p.icon] ?? CodeIcon,
			tone: p.tone ?? 'amber'
		};
	}

	function toggleLabel(id: string) {
		selectedLabels = selectedLabels.includes(id)
			? selectedLabels.filter((x) => x !== id)
			: [...selectedLabels, id];
	}

	function clearFilters() {
		selectedEcosystem = 'all';
		selectedShelf = 'all';
		discoverQuery = '';
		selectedLabels = [];
		sortBy = 'default';
	}

	function openShelfAll(key: PluginShelf) {
		selectedShelf = key;
		pageScroller?.scrollTo({ top: 0 });
	}

	function switchTab(next: TabKey) {
		detail = null;
		tab = next;
		filterOpen = false;
		pageScroller?.scrollTo({ top: 0 });
	}

	function openDetail(p: MarketPlugin, from: 'discover' | 'installed') {
		detail = { id: p.id, from };
		envDraft = { ...p.envValues };
		filterOpen = false;
		pageScroller?.scrollTo({ top: 0 });
	}

	function closeDetail() {
		if (!detail) return;
		tab = detail.from;
		detail = null;
	}

	function openInstallConfirm(p: MarketPlugin, version?: string) {
		confirmChoice = { plugin: p, version: version || p.latestVersion };
	}

	function confirmInstall() {
		if (!confirmChoice) return;
		const { plugin, version } = confirmChoice;
		pluginMarket.installVersion(plugin.id, version);
		envDraft = { ...plugin.envValues };
		confirmChoice = null;
		toast.success(`已安装 ${plugin.titleZh} v${version}${plugin.runtime === 'dsh-acp' ? '（通过 DSH ACP 运行）' : ''}`);
	}

	async function handleRefresh() {
		filterOpen = false;
		await pluginMarket.refreshCatalog();
		toast.success(
			pluginMarket.liveLoaded
				? `已同步最新插件目录（共 ${catalogPlugins.length.toLocaleString()} 个）`
				: '已刷新内置插件列表'
		);
	}

	function formatDownloads(n: number): string {
		if (n >= 10000) return `${(n / 10000).toFixed(1)} 万`;
		return n.toLocaleString();
	}

	function capMeta(p: MarketPlugin): string {
		const parts: string[] = [];
		if (p.skills.length) parts.push(`${p.skills.length} 技能`);
		if (p.mcp.length) parts.push(`${p.mcp.length} MCP`);
		if (p.hooks.length) parts.push(`${p.hooks.length} Hook`);
		return parts.join(' · ');
	}

	function labelText(id: string): string {
		return LABEL_DEFS.find((d) => d.id === id)?.label ?? id;
	}

	function isUpdateCandidate(p: MarketPlugin, v: PluginVersionRecord): boolean {
		return p.installed && v.compatible && !v.prerelease && v.version !== p.version && v.version === p.latestVersion;
	}
</script>

{#snippet shelfItem(p: MarketPlugin)}
	{@const vis = visualFor(p)}
	{@const Icon = vis.Icon}
	{@const tone = vis.tone}
	<div class="shelf-item">
		<button type="button" class="shelf-hit" onclick={() => openDetail(p, 'discover')} aria-label={`查看 ${p.titleZh} 详情`}></button>
		<span class="tile-ico tone-{tone}" aria-hidden="true">
			<Icon size={21} weight="duotone" />
		</span>
		<div class="shelf-txt">
			<div class="shelf-title-row">
				<span class="shelf-title">{p.titleZh}</span>
				{#if p.runtime === 'dsh-acp'}
					<span class="meta-warn">DSH ACP</span>
				{/if}
			</div>
			<div class="shelf-desc">{p.tagline || p.desc}</div>
		</div>
		<div class="shelf-act">
			{#if p.installed && p.latestVersion !== p.version}
				<button
					type="button"
					class="mini-update"
					onclick={() => {
						pluginMarket.update(p.id);
						toast.success(`已更新 ${p.titleZh} 至 v${p.latestVersion}`);
					}}
				>
					更新
				</button>
			{:else if p.installed}
				<button
					type="button"
					class="icon-act ok"
					title="已安装 · 点击配置"
					aria-label={`配置 ${p.titleZh}`}
					onclick={() => openDetail(p, 'installed')}
				>
					<CheckIcon size={15} weight="bold" />
				</button>
			{:else}
				<button
					type="button"
					class="icon-act"
					title={`添加 ${p.titleZh}`}
					aria-label={`添加 ${p.titleZh}`}
					onclick={() => openInstallConfirm(p)}
				>
					<PlusIcon size={17} />
				</button>
			{/if}
		</div>
	</div>
{/snippet}

<div class="plugins-page" bind:this={pageScroller} out:paneOut|global>
	<div class="col">
		{#if detailPlugin}
			{@const p = detailPlugin}
			{@const vis = visualFor(p)}
			{@const Icon = vis.Icon}
			{@const tone = vis.tone}
			<button type="button" class="crumb" onclick={closeDetail}>
				<ArrowLeftIcon size={14} />
				<span>{detail?.from === 'installed' ? '已安装' : '插件市场'}</span>
			</button>

			<div class="d-head">
				<span class="tile-ico lg tone-{tone}"><Icon size={24} weight="duotone" /></span>
				<div class="d-meta">
					<h1>{p.titleZh}</h1>
					<p class="sub">{p.tagline}</p>
				</div>
				<div class="d-acts">
					{#if p.id === 'aogiri/computer-use'}
						<Button
							size="sm"
							variant="secondary"
							onclick={() => {
								if (computerUse.hudDemo.active) computerUse.stopDemo();
								else computerUse.startDemo();
							}}
						>
							{computerUse.hudDemo.active ? '关闭悬浮条' : '预览接管悬浮条'}
						</Button>
					{/if}
					{#if p.installed}
						{#if p.latestVersion !== p.version}
							<Button size="sm" variant="primary" onclick={() => { pluginMarket.update(p.id); toast.success(`已更新 ${p.titleZh} 至 v${p.latestVersion}`); }}>
								更新至 {p.latestVersion}
							</Button>
						{/if}
						<Button size="sm" variant="ghost" onclick={() => { const removedLocal = p.source === 'local'; pluginMarket.uninstall(p.id); toast.info(`已卸载 ${p.titleZh}`); if (removedLocal) closeDetail(); }}>卸载</Button>
						<Switch checked={p.enabled} label={p.titleZh} onChange={(on) => { pluginMarket.toggleEnabled(p.id, on); toast.info(`${p.titleZh} 已${on ? '启用' : '停用'}`); }} />
					{:else}
						<Button size="sm" variant="primary" onclick={() => openInstallConfirm(p)}>添加</Button>
					{/if}
				</div>
			</div>

			{#if p.runtime === 'dsh-acp'}
				<Notice tone="warn">此插件依赖 DeepSeek Harness 的 Cordis 运行时，调用时会通过 DSH ACP 托管执行。</Notice>
			{/if}

			{#if p.installed && p.envKeys.length}
				<section class="sec">
					<h3>凭证与配置</h3>
					<div class="cfg">
						{#each p.envKeys as key (key)}
							<div class="cfg-row">
								<label class="mono" for="cfg-{p.id}-{key}">{key}</label>
								<div class="cfg-field">
									<TextField bind:value={envDraft[key]} placeholder="输入 {key}" mono />
								</div>
							</div>
						{/each}
						<div class="cfg-foot">
							<Button size="sm" variant="secondary" onclick={() => { pluginMarket.saveEnv(p.id, envDraft); toast.success(`已保存 ${p.titleZh} 配置`); }}>保存配置</Button>
						</div>
					</div>
				</section>
			{/if}

			<section class="sec">
				<h3>简介</h3>
				<p class="prose">{p.desc}</p>
			</section>

			{#if p.skillDetails.length || p.mcpDetails.length}
				<section class="sec">
					<h3>包含能力</h3>
					<div class="rows">
						{#each p.skillDetails as s (s.name)}
							<div class="flat-row">
								<span class="flat-ico"><SparkleIcon size={15} /></span>
								<div class="flat-txt">
									<div class="flat-name mono">{s.name}</div>
									<div class="flat-desc">{s.summary}</div>
								</div>
								<span class="flat-kind">技能</span>
							</div>
						{/each}
						{#each p.mcpDetails as m (m.name)}
							<div class="flat-row">
								<span class="flat-ico"><PlugsConnectedIcon size={15} /></span>
								<div class="flat-txt">
									<div class="flat-name mono">{m.name}</div>
									<div class="flat-desc">{m.summary}</div>
								</div>
								<span class="flat-kind">MCP</span>
							</div>
						{/each}
					</div>
				</section>
			{/if}

			<section class="sec">
				<h3>版本</h3>
				<div class="rows">
					{#each p.versions as v (v.version)}
						<div class="flat-row">
							<div class="flat-txt">
								<div class="line">
									<span class="flat-name mono">{v.version}</span>
									{#if v.recommended}<span class="state">推荐</span>{/if}
									{#if v.prerelease}<span class="state">预发布</span>{/if}
									{#if p.installed && p.version === v.version}<span class="state ok">已安装</span>{/if}
									{#if !v.compatible}<span class="state warn">不兼容</span>{/if}
								</div>
								<div class="flat-desc">{v.date}{#if v.note} · {v.note}{/if}</div>
							</div>
							{#if isUpdateCandidate(p, v)}
								<Button size="sm" variant="secondary" onclick={() => { pluginMarket.update(p.id, v.version); toast.success(`已更新 ${p.titleZh} 至 v${v.version}`); }}>更新</Button>
							{:else if !p.installed && v.compatible}
								<Button size="sm" variant="ghost" onclick={() => openInstallConfirm(p, v.version)}>添加</Button>
							{/if}
						</div>
					{/each}
				</div>
			</section>

			<section class="sec">
				<h3>来源</h3>
				<dl class="facts">
					<div><dt>作者</dt><dd>{p.author}</dd></div>
					<div><dt>包名</dt><dd class="mono">{p.id}</dd></div>
					<div><dt>来源生态</dt><dd>{SOURCE_LABELS[p.source]}</dd></div>
					<div><dt>适配格式</dt><dd>{FORMAT_LABELS[p.installKind]}</dd></div>
					<div><dt>运行模式</dt><dd>{p.runtime === 'dsh-acp' ? 'DSH ACP 托管' : 'Aogiri 原生'}</dd></div>
					{#if p.dshCategory}
						<div><dt>DSH 分类</dt><dd>{DSH_CATEGORY_LABELS[p.dshCategory] ?? p.dshCategory}</dd></div>
					{/if}
					{#if p.stars && p.stars > 0}
						<div><dt>GitHub Stars</dt><dd class="mono">{p.stars.toLocaleString()}</dd></div>
					{/if}
					{#if p.downloads30d && p.downloads30d > 0}
						<div><dt>近 30 天下载</dt><dd>{formatDownloads(p.downloads30d)}</dd></div>
					{/if}
					<div><dt>校验标识</dt><dd class="mono">{p.installRef}</dd></div>
					<div><dt>发布日期</dt><dd>{p.publishDate}</dd></div>
					<div><dt>分类</dt><dd>{CATEGORY_LABELS[p.category]}</dd></div>
					<div><dt>标签</dt><dd>{p.labels.map(labelText).join(' · ') || '—'}</dd></div>
					{#if p.homepage && p.homepage !== p.repository}
						<div><dt>主页</dt><dd><a class="link" href={p.homepage} target="_blank" rel="noreferrer">{p.homepage}</a></dd></div>
					{/if}
					{#if p.repository}
						<div><dt>仓库</dt><dd><a class="link" href={p.repository} target="_blank" rel="noreferrer">{p.repository}</a></dd></div>
					{/if}
				</dl>
			</section>
		{:else}
			<!-- Header: Title + pill segmented switcher (exact 2 tabs) -->
			<header class="head">
				<h1>插件</h1>
				<div class="seg" role="tablist" aria-label="插件视图">
					<button
						type="button"
						class="seg-btn"
						class:on={tab === 'discover'}
						role="tab"
						aria-selected={tab === 'discover'}
						onclick={() => switchTab('discover')}
					>
						插件市场
					</button>
					<button
						type="button"
						class="seg-btn"
						class:on={tab === 'installed'}
						role="tab"
						aria-selected={tab === 'installed'}
						onclick={() => switchTab('installed')}
					>
						已安装{#if installedAll.length > 0}<span class="seg-cnt mono">{installedAll.length}</span>{/if}
					</button>
				</div>
			</header>

			{#if tab === 'discover'}
				<!-- Full-width pill search + circular filter button -->
				<div class="search-row">
					<label class="search-pill">
						<MagnifyingGlassIcon size={15} />
						<input
							type="text"
							bind:value={discoverQuery}
							placeholder={`搜索 ${catalogPlugins.length.toLocaleString()} 个插件...`}
						/>
						{#if discoverQuery}
							<button type="button" class="clear-x" aria-label="清空搜索" onclick={() => (discoverQuery = '')}>
								<XIcon size={13} />
							</button>
						{/if}
					</label>

					<div class="filter-anchor">
						<button
							type="button"
							class="filter-btn"
							class:active={activeFilterCount > 0 || filterOpen}
							aria-label="筛选与更多操作"
							aria-expanded={filterOpen}
							aria-haspopup="menu"
							onclick={(e) => {
								e.stopPropagation();
								filterOpen = !filterOpen;
							}}
						>
							<FunnelSimpleIcon size={16} />
							{#if activeFilterCount > 0}
								<span class="filter-dot" aria-hidden="true"></span>
							{/if}
						</button>

						{#if filterOpen}
							<div class="pop filter-menu" role="menu">
								<div class="pop-sec">生态来源</div>
								{#each ECOSYSTEM_DEFS as eco (eco.key)}
									<button type="button" class="pop-row" role="menuitem" onclick={() => { selectedEcosystem = eco.key; filterOpen = false; }}>
										<span class="pop-txt"><span class="pop-label">{eco.label}</span></span>
										{#if selectedEcosystem === eco.key}<span class="pop-check"><CheckIcon size={13} /></span>{/if}
									</button>
								{/each}

								<div class="pop-sep"></div>
								<div class="pop-sec">标签筛选</div>
								{#each LABEL_DEFS as lbl (lbl.id)}
									<button
										type="button"
										class="pop-row"
										role="menuitemcheckbox"
										aria-checked={selectedLabels.includes(lbl.id)}
										onclick={() => toggleLabel(lbl.id)}
									>
										<span class="pop-txt"><span class="pop-label">{lbl.label}</span></span>
										{#if selectedLabels.includes(lbl.id)}<span class="pop-check"><CheckIcon size={13} /></span>{/if}
									</button>
								{/each}

								<div class="pop-sep"></div>
								<div class="pop-sec">排序</div>
								{#each SORT_DEFS as s (s.key)}
									<button type="button" class="pop-row" role="menuitem" onclick={() => { sortBy = s.key; filterOpen = false; }}>
										<span class="pop-txt"><span class="pop-label">{s.label}</span></span>
										{#if sortBy === s.key}<span class="pop-check"><CheckIcon size={13} /></span>{/if}
									</button>
								{/each}

								<div class="pop-sep"></div>
								<button type="button" class="pop-row" role="menuitem" onclick={() => { filterOpen = false; showImportModal = true; }}>
									<span class="pop-txt"><span class="pop-label">导入本地插件…</span></span>
									<span class="pop-ico"><UploadSimpleIcon size={13} /></span>
								</button>
								<button type="button" class="pop-row" role="menuitem" onclick={() => { filterOpen = false; onOpenImport(); }}>
									<span class="pop-txt"><span class="pop-label">从本机工具同步</span></span>
								</button>
								<button type="button" class="pop-row" role="menuitem" disabled={pluginMarket.syncing} onclick={handleRefresh}>
									<span class="pop-txt"><span class="pop-label">刷新列表</span></span>
									<span class="pop-ico">
										{#if pluginMarket.syncing}<CircleNotchIcon size={13} class="spin" />{:else}<ArrowsClockwiseIcon size={13} />{/if}
									</span>
								</button>

								{#if isFiltered}
									<div class="pop-sep"></div>
									<button type="button" class="pop-row" role="menuitem" onclick={() => { clearFilters(); filterOpen = false; }}>
										<span class="pop-txt"><span class="pop-label">清空筛选</span></span>
									</button>
								{/if}
							</div>
						{/if}
					</div>
				</div>

				<!-- Quiet live sync hint -->
				<p class="sync-hint">
					{#if pluginMarket.syncing}
						<CircleNotchIcon size={13} class="spin" />
						<span>正在同步 DSH Market 与 Claude Code 官方目录…</span>
					{:else}
						<InfoIcon size={14} />
						<span>
							展示部分精选，支持搜索全部 {catalogPlugins.length.toLocaleString()} 个插件（含 DSH Market 与 Claude 官方市场），也可导入本地插件。
						</span>
					{/if}
				</p>

				{#if !isFiltered}
					<!-- Interactive Hero Featured Showcase Card -->
					{#if activeHeroPlugin}
						{@const hp = activeHeroPlugin}
						<section class="hero" aria-label="精选插件">
							<div class="hero-stage">
								{#each heroPlugins as tp, idx (tp.id)}
									{@const vis = visualFor(tp)}
									{@const TileIcon = vis.Icon}
									{@const slot = HERO_SLOTS[idx]}
									{@const selected = tp.id === hp.id}
									{@const tone = vis.tone}
									<button
										type="button"
										class="hero-tile"
										class:selected
										style={`left:${slot.left};top:${slot.top};--rot:${slot.rot};`}
										aria-label={`预览精选插件 ${tp.titleZh}`}
										aria-pressed={selected}
										onclick={() => (heroSelectedId = tp.id)}
									>
										<span class="hero-glyph tone-glyph-{tone}">
											<TileIcon size={26} weight="duotone" />
										</span>
										{#if tp.installed}
											<span class="hero-check" aria-hidden="true">
												<CheckIcon size={10} weight="bold" />
											</span>
										{/if}
									</button>
								{/each}
							</div>

							<div class="hero-info">
								<span class="hero-eyebrow">精选</span>
								<h2 class="hero-title">{hp.titleZh}</h2>
								<p class="hero-desc">{hp.desc}</p>
								<div class="hero-acts">
									{#if hp.installed && hp.latestVersion !== hp.version}
										<button
											type="button"
											class="hero-cta"
											onclick={() => {
												pluginMarket.update(hp.id);
												toast.success(`已更新 ${hp.titleZh} 至 v${hp.latestVersion}`);
											}}
										>
											更新至 {hp.latestVersion}
										</button>
									{:else if hp.installed}
										<button type="button" class="hero-cta installed" onclick={() => openDetail(hp, 'installed')}>
											<CheckIcon size={14} weight="bold" />
											<span>已安装</span>
										</button>
									{:else}
										<button type="button" class="hero-cta" onclick={() => openInstallConfirm(hp)}>
											<PlusIcon size={14} weight="bold" />
											<span>添加</span>
										</button>
									{/if}
									<button type="button" class="hero-sec" onclick={() => openDetail(hp, 'discover')}>
										详情
									</button>
								</div>
							</div>
						</section>
					{/if}

					<!-- Curated subset of shelves (4 shelves × 2×2 preview on landing; expandable) -->
					{#each visibleShelves as shelf (shelf.key)}
						{@const allItems = catalogPlugins.filter((p) => p.shelf === shelf.key)}
						{@const previewItems = allItems.slice(0, SHELF_PREVIEW_LIMIT)}
						{#if previewItems.length}
							<section class="shelf">
								<div class="shelf-head">
									<div>
										<h3>{shelf.title}</h3>
										<p class="shelf-sub">{shelf.subtitle}</p>
									</div>
									{#if allItems.length > SHELF_PREVIEW_LIMIT}
										<button
											type="button"
											class="shelf-link"
											onclick={() => openShelfAll(shelf.key)}
										>
											<span>全部 {allItems.length.toLocaleString()}</span>
											<CaretRightIcon size={12} />
										</button>
									{/if}
								</div>
								<div class="shelf-grid">
									{#each previewItems as p (p.id)}
										{@render shelfItem(p)}
									{/each}
								</div>
							</section>
						{/if}
					{/each}

					<div class="more-bar">
						{#if !showAllShelves}
							<span class="more-txt">仅展示部分精选，支持搜索全部 {catalogPlugins.length.toLocaleString()} 个插件</span>
							<button type="button" class="more-btn" onclick={() => (showAllShelves = true)}>
								展开其余 {hiddenShelfCount} 个分类
							</button>
						{:else}
							<span class="more-txt">已展示全部 {SHELF_DEFS.length} 个分类的部分精选，点各分类「全部」或直接搜索查看完整列表</span>
							<button
								type="button"
								class="more-btn"
								onclick={() => {
									showAllShelves = false;
									pageScroller?.scrollTo({ top: 0 });
								}}
							>
								收起更多分类
							</button>
						{/if}
					</div>
				{:else}
					<!-- Filtered / search / full-shelf paginated grid -->
					<div class="filter-bar">
						<span class="filter-summary">
							共 {discoverList.length.toLocaleString()} 个结果
							{#if selectedShelf !== 'all'} · {SHELF_DEFS.find((s) => s.key === selectedShelf)?.title}{/if}
							{#if selectedEcosystem !== 'all'} · {ECOSYSTEM_DEFS.find((e) => e.key === selectedEcosystem)?.label}{/if}
							{#if selectedLabels.length} · {selectedLabels.map(labelText).join('、')}{/if}
							{#if sortBy !== 'default'} · {SORT_DEFS.find((s) => s.key === sortBy)?.label}{/if}
						</span>
						<button type="button" class="shelf-link" onclick={clearFilters}>
							{onlyShelfSelected ? '返回精选' : '清空筛选'}
						</button>
					</div>

					{#if shownDiscoverList.length}
						<div class="shelf-grid">
							{#each shownDiscoverList as p (p.id)}
								{@render shelfItem(p)}
							{/each}
						</div>

						{#if discoverList.length > displayLimit}
							<div class="load-more">
								<button
									type="button"
									class="more-btn"
									onclick={() => (displayLimit += 40)}
								>
									加载更多（已显示 {shownDiscoverList.length.toLocaleString()} / {discoverList.length.toLocaleString()}）
								</button>
							</div>
						{/if}
					{:else}
						<div class="empty">
							<p>没有匹配的插件。</p>
							<Button size="sm" variant="secondary" onclick={clearFilters}>清空筛选</Button>
						</div>
					{/if}
				{/if}
			{:else}
				<div class="search-row">
					<label class="search-pill">
						<MagnifyingGlassIcon size={15} />
						<input type="text" bind:value={installedQuery} placeholder="筛选已安装插件..." />
						{#if installedQuery}
							<button type="button" class="clear-x" aria-label="清空筛选" onclick={() => (installedQuery = '')}>
								<XIcon size={13} />
							</button>
						{/if}
					</label>
					<Button size="sm" variant="secondary" onclick={() => (showImportModal = true)}>
						<UploadSimpleIcon size={14} />
						<span>导入本地插件</span>
					</Button>
				</div>

				{#if installedList.length}
					<ul class="rows">
						{#each installedList as p (p.id)}
							{@const vis = visualFor(p)}
							{@const Icon = vis.Icon}
							{@const tone = vis.tone}
							<li class="row">
								<span class="tile-ico sm tone-{tone}" class:muted={!p.enabled}><Icon size={19} weight="duotone" /></span>
								<div class="main">
									<div class="line">
										<button type="button" class="row-open" class:muted={!p.enabled} onclick={() => openDetail(p, 'installed')}>{p.titleZh}</button>
										<span class="meta-quiet mono">v{p.version}</span>
										{#if p.latestVersion !== p.version}
											<span class="meta-warn">可更新至 v{p.latestVersion}</span>
										{/if}
										{#if p.runtime === 'dsh-acp'}
											<span class="meta-warn">DSH ACP</span>
										{/if}
									</div>
									<div class="desc">{p.tagline}</div>
									<div class="meta">{p.publisher}{#if capMeta(p)} · {capMeta(p)}{/if}{#if p.publisher !== SOURCE_LABELS[p.source]} · {SOURCE_LABELS[p.source]}{/if}</div>
								</div>
								<div class="end">
									{#if p.latestVersion !== p.version}
										<Button size="sm" variant="primary" onclick={() => { pluginMarket.update(p.id); toast.success(`已更新 ${p.titleZh} 至 v${p.latestVersion}`); }}>更新</Button>
									{/if}
									<Button size="sm" variant="ghost" onclick={() => openDetail(p, 'installed')}>配置</Button>
									<Switch checked={p.enabled} label={p.titleZh} onChange={(on) => { pluginMarket.toggleEnabled(p.id, on); toast.info(`${p.titleZh} 已${on ? '启用' : '停用'}`); }} />
								</div>
							</li>
						{/each}
					</ul>
				{:else}
					<div class="empty">
						<p>没有匹配的已安装插件。</p>
						<Button size="sm" variant="secondary" onclick={() => switchTab('discover')}>浏览插件市场</Button>
					</div>
				{/if}

				{#if foreign.length}
					<section class="sec foreign">
						<div class="sec-head">
							<h3>其他工具中的插件</h3>
							<Button size="sm" variant="ghost" onclick={onOpenImport}>前往导入</Button>
						</div>
						<div class="rows">
							{#each foreign as f (`${f.source}:${f.name}`)}
								<div class="flat-row">
									<span class="flat-ico"><StackIcon size={15} /></span>
									<div class="flat-txt">
										<div class="line">
											<span class="flat-name">{f.name}</span>
											<span class="meta-quiet">{FOREIGN_SOURCE_LABELS[f.source]}</span>
										</div>
										<div class="flat-desc">{[...f.skills, ...f.mcp].join(', ')}</div>
									</div>
									<span class="flat-kind">{f.importable ? '可导入' : '已导入'}</span>
								</div>
							{/each}
						</div>
					</section>
				{/if}
			{/if}
		{/if}
	</div>
</div>

{#if confirmChoice}
	{@const p = confirmChoice.plugin}
	{@const vis = visualFor(p)}
	{@const Icon = vis.Icon}
	{@const tone = vis.tone}
	<Modal title="添加插件" width={460} solid onClose={() => (confirmChoice = null)}>
		<div class="confirm">
			<div class="confirm-head">
				<span class="tile-ico lg tone-{tone}"><Icon size={22} weight="duotone" /></span>
				<div class="flat-txt">
					<div class="flat-name">{p.titleZh}</div>
					<div class="flat-desc"><span class="mono">{p.id}@{confirmChoice.version}</span> · {p.publisher}</div>
				</div>
			</div>
			<dl class="facts">
				<div><dt>来源生态</dt><dd>{SOURCE_LABELS[p.source]}</dd></div>
				<div><dt>适配格式</dt><dd>{FORMAT_LABELS[p.installKind]}</dd></div>
				<div><dt>运行模式</dt><dd>{p.runtime === 'dsh-acp' ? 'DSH ACP 托管' : 'Aogiri 原生'}</dd></div>
				<div><dt>校验标识</dt><dd class="mono">{p.installRef}</dd></div>
			</dl>
			<Notice tone={p.runtime === 'dsh-acp' ? 'warn' : 'info'}>
				{#if p.runtime === 'dsh-acp'}
					该插件依赖 Cordis 运行时，将通过 DSH ACP 执行。请仅安装你信任的来源。
				{:else}
					请确认你信任该发布者。安装后可随时在「已安装」中停用或卸载。
				{/if}
			</Notice>
		</div>
		{#snippet footer()}
			<div class="confirm-foot">
				<Button size="sm" variant="ghost" onclick={() => (confirmChoice = null)}>取消</Button>
				<Button size="sm" variant="primary" onclick={confirmInstall}>确认添加</Button>
			</div>
		{/snippet}
	</Modal>
{/if}

{#if showImportModal}
	<PluginImportModal
		onClose={() => (showImportModal = false)}
		onOpenAgentImport={onOpenImport}
		onImported={() => {
			tab = 'installed';
			pageScroller?.scrollTo({ top: 0 });
		}}
	/>
{/if}

<ComputerUseHud />

<style>
	.plugins-page {
		position: absolute;
		inset: 0;
		overflow-y: auto;
		overflow-x: hidden;
		background: var(--bg);
		color: var(--text);

		--hero-cta-fg: #1a1410;
		--hero-stage-bg:
			radial-gradient(circle at 22% 28%, rgba(240, 164, 101, 0.16), transparent 55%),
			radial-gradient(circle at 76% 74%, rgba(124, 196, 250, 0.15), transparent 58%),
			linear-gradient(135deg, #25262e 0%, #201f1e 52%, #242129 100%);
		--hero-tile-bg: #2c2c30;
		--hero-tile-border: rgba(255, 255, 255, 0.08);
		--hero-tile-shadow: 0 8px 20px rgba(0, 0, 0, 0.34), 0 2px 6px rgba(0, 0, 0, 0.22);
		--hero-tile-shadow-on: 0 12px 26px rgba(0, 0, 0, 0.42), 0 3px 10px rgba(0, 0, 0, 0.28);
	}
	:global([data-theme='light']) .plugins-page {
		--hero-cta-fg: #ffffff;
		--hero-stage-bg:
			radial-gradient(circle at 18% 24%, rgba(188, 206, 250, 0.58), transparent 56%),
			radial-gradient(circle at 82% 72%, rgba(246, 214, 186, 0.52), transparent 58%),
			linear-gradient(135deg, #e7ecfc 0%, #e4eafc 48%, #f1ede8 100%);
		--hero-tile-bg: #ffffff;
		--hero-tile-border: rgba(26, 25, 23, 0.06);
		--hero-tile-shadow: 0 8px 18px rgba(38, 42, 68, 0.09), 0 2px 5px rgba(38, 42, 68, 0.05);
		--hero-tile-shadow-on: 0 12px 24px rgba(38, 42, 68, 0.14), 0 4px 10px rgba(194, 88, 31, 0.12);
	}

	.col {
		width: 100%;
		max-width: 820px;
		margin: 0 auto;
		padding: 32px 40px 68px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	/* ---- Header & Pill Segmented Switcher ---- */
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
	}
	h1 {
		margin: 0;
		font-size: var(--fs-xl);
		line-height: 28px;
		font-weight: 600;
		color: var(--text);
		letter-spacing: -0.01em;
	}
	.seg {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 3px;
		border-radius: var(--r-full);
		background: var(--surface2);
		border: 1px solid var(--border);
		flex-shrink: 0;
	}
	.seg-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		height: 28px;
		padding: 0 12px;
		border: none;
		border-radius: var(--r-full);
		background: transparent;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-sm);
		font-weight: 500;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-base),
			color var(--t-fast) var(--ease-base),
			box-shadow var(--t-fast) var(--ease-base);
	}
	.seg-btn:hover { color: var(--text); }
	.seg-btn.on {
		background: var(--panel);
		color: var(--text);
		box-shadow: var(--shadow-sm);
	}
	.seg-cnt {
		font-size: var(--fs-2xs);
		color: var(--dim2);
		font-weight: 400;
	}

	/* ---- Search Pill + Circular Filter Button ---- */
	.search-row {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-top: 2px;
	}
	.search-pill {
		flex: 1;
		min-width: 0;
		height: 38px;
		padding: 0 14px;
		border-radius: var(--r-full);
		border: 1px solid var(--border);
		background: var(--surface2);
		color: var(--dim2);
		display: flex;
		align-items: center;
		gap: 9px;
		transition:
			border-color var(--t-fast) var(--ease-base),
			background var(--t-fast) var(--ease-base);
	}
	.search-pill:focus-within {
		border-color: var(--border-strong);
		background: var(--panel);
		color: var(--text);
	}
	.search-pill input {
		flex: 1;
		min-width: 0;
		border: none;
		background: none;
		outline: none;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-sm);
	}
	.search-pill input::placeholder { color: var(--dim2); }
	.clear-x {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 20px;
		border: none;
		border-radius: var(--r-full);
		background: transparent;
		color: var(--dim2);
		cursor: pointer;
	}
	.clear-x:hover {
		background: var(--surface2);
		color: var(--text);
	}

	.filter-anchor {
		position: relative;
		flex-shrink: 0;
	}
	.filter-btn {
		position: relative;
		width: 38px;
		height: 38px;
		border-radius: var(--r-full);
		border: 1px solid var(--border);
		background: var(--surface2);
		color: var(--dim);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-base),
			border-color var(--t-fast) var(--ease-base),
			color var(--t-fast) var(--ease-base);
	}
	.filter-btn:hover,
	.filter-btn.active {
		background: var(--panel);
		border-color: var(--border-strong);
		color: var(--text);
	}
	.filter-dot {
		position: absolute;
		top: 7px;
		right: 7px;
		width: 6px;
		height: 6px;
		border-radius: var(--r-full);
		background: var(--logo-light);
	}
	.filter-menu {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		min-width: 232px;
		z-index: 40;
	}
	.filter-menu :global(.pop-row) {
		min-height: 28px;
		padding: 4px 10px;
	}
	.pop-sec {
		padding: 5px 10px 2px;
		font-size: var(--fs-2xs);
		font-weight: 500;
		color: var(--dim2);
	}
	.pop-sep {
		height: 1px;
		margin: 4px 6px;
		background: var(--divider);
	}

	/* ---- Quiet Live Hint ---- */
	.sync-hint {
		margin: -2px 0 4px;
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: var(--fs-xs);
		line-height: 18px;
		color: var(--dim2);
	}

	/* ---- Interactive Hero Featured Showcase Card ---- */
	.hero {
		display: grid;
		grid-template-columns: minmax(0, 1.28fr) minmax(0, 1fr);
		min-height: 228px;
		border-radius: var(--r-xl);
		border: 1px solid var(--border);
		background: var(--panel);
		overflow: hidden;
		box-shadow: var(--shadow-float);
	}
	.hero-stage {
		position: relative;
		background: var(--hero-stage-bg);
		min-height: 228px;
		overflow: hidden;
	}
	.hero-tile {
		position: absolute;
		width: 56px;
		height: 56px;
		border-radius: 15px;
		border: 1px solid var(--hero-tile-border);
		background: var(--hero-tile-bg);
		box-shadow: var(--hero-tile-shadow);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transform: rotate(var(--rot, 0deg));
		transition:
			transform var(--t-med) var(--ease-spring),
			box-shadow var(--t-med) var(--ease-base),
			border-color var(--t-fast) var(--ease-base);
	}
	.hero-tile:hover {
		transform: rotate(0deg) translateY(-2px) scale(1.04);
		box-shadow: var(--hero-tile-shadow-on);
	}
	.hero-tile.selected {
		border: 2px solid var(--logo-light);
		transform: rotate(0deg) scale(1.06);
		box-shadow: var(--hero-tile-shadow-on);
		z-index: 2;
	}
	.hero-glyph {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	.hero-check {
		position: absolute;
		top: -6px;
		right: -6px;
		width: 18px;
		height: 18px;
		border-radius: var(--r-full);
		background: var(--logo-light);
		color: var(--hero-cta-fg);
		border: 2px solid var(--hero-tile-bg);
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	.hero-info {
		padding: 26px 28px;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 6px;
		background: var(--panel);
	}
	.hero-eyebrow {
		font-size: var(--fs-xs);
		font-weight: 500;
		color: var(--dim2);
	}
	.hero-title {
		margin: 0;
		font-size: var(--fs-xl);
		line-height: 28px;
		font-weight: 600;
		color: var(--text);
		letter-spacing: -0.01em;
	}
	.hero-desc {
		margin: 2px 0 0;
		font-size: var(--fs-sm);
		line-height: 20px;
		color: var(--dim);
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.hero-acts {
		margin-top: 14px;
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.hero-cta {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		height: 32px;
		padding: 0 15px;
		border: none;
		border-radius: var(--r-full);
		background: var(--logo-light);
		color: var(--hero-cta-fg);
		font: inherit;
		font-size: var(--fs-sm);
		font-weight: 600;
		cursor: pointer;
		transition: opacity var(--t-fast) var(--ease-base), transform var(--t-fast) var(--ease-base);
	}
	.hero-cta:hover { opacity: 0.9; }
	.hero-cta:active { transform: scale(0.98); }
	.hero-cta.installed {
		background: color-mix(in oklab, var(--ok) 15%, transparent);
		color: var(--ok);
		border: 1px solid color-mix(in oklab, var(--ok) 32%, transparent);
	}
	.hero-sec {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: 32px;
		padding: 0 14px;
		border: none;
		border-radius: var(--r-full);
		background: var(--surface2);
		color: var(--text);
		font: inherit;
		font-size: var(--fs-sm);
		font-weight: 500;
		cursor: pointer;
		transition: background var(--t-fast) var(--ease-base);
	}
	.hero-sec:hover { background: var(--border); }

	/* ---- Curated 2-Column Borderless Shelves ---- */
	.shelf {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-top: 16px;
	}
	.shelf-head {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 12px;
	}
	.shelf-head h3 {
		margin: 0;
		font-size: var(--fs-md);
		line-height: 22px;
		font-weight: 600;
		color: var(--text);
	}
	.shelf-sub {
		margin: 2px 0 0;
		font-size: var(--fs-xs);
		line-height: 18px;
		color: var(--dim);
	}
	.shelf-link {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 3px 6px;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
		flex-shrink: 0;
		transition: color var(--t-fast) var(--ease-base), background var(--t-fast) var(--ease-base);
	}
	.shelf-link:hover {
		color: var(--text);
		background: var(--surface);
	}
	.shelf-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px 24px;
		margin: 0 -10px;
	}
	.shelf-item {
		position: relative;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px;
		border-radius: var(--r-lg);
		transition: background var(--t-fast) var(--ease-base);
	}
	.shelf-item:hover { background: var(--surface); }
	.shelf-hit {
		position: absolute;
		inset: 0;
		border: none;
		background: none;
		border-radius: var(--r-lg);
		cursor: pointer;
	}
	.shelf-txt {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.shelf-title-row {
		display: flex;
		align-items: baseline;
		gap: 7px;
		min-width: 0;
	}
	.shelf-title {
		font-size: var(--fs-sm);
		line-height: 19px;
		font-weight: 500;
		color: var(--text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.shelf-desc {
		font-size: var(--fs-xs);
		line-height: 17px;
		color: var(--dim);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.shelf-act {
		position: relative;
		z-index: 1;
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
	}
	.icon-act {
		width: 30px;
		height: 30px;
		border: none;
		border-radius: var(--r-full);
		background: transparent;
		color: var(--dim2);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition: background var(--t-fast) var(--ease-base), color var(--t-fast) var(--ease-base);
	}
	.icon-act:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.icon-act.ok { color: var(--ok); }
	.mini-update {
		height: 24px;
		padding: 0 9px;
		border: 1px solid color-mix(in oklab, var(--warn) 38%, transparent);
		border-radius: var(--r-full);
		background: color-mix(in oklab, var(--warn) 12%, transparent);
		color: var(--warn);
		font: inherit;
		font-size: var(--fs-2xs);
		font-weight: 500;
		cursor: pointer;
	}
	.mini-update:hover {
		background: color-mix(in oklab, var(--warn) 20%, transparent);
	}

	.filter-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding-bottom: 6px;
		border-bottom: 1px solid var(--hairline);
	}
	.filter-summary {
		font-size: var(--fs-xs);
		color: var(--dim);
	}

	.more-bar {
		margin-top: 18px;
		padding-top: 18px;
		border-top: 1px solid var(--hairline);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}
	.more-txt {
		font-size: var(--fs-xs);
		color: var(--dim2);
	}
	.more-btn {
		height: 30px;
		padding: 0 14px;
		border-radius: var(--r-full);
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: var(--fs-xs);
		font-weight: 500;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-base),
			border-color var(--t-fast) var(--ease-base);
	}
	.more-btn:hover {
		background: var(--surface2);
		border-color: var(--border-strong);
	}
	.load-more {
		margin-top: 14px;
		display: flex;
		justify-content: center;
	}

	/* ---- Muted Category Icon Tiles ---- */
	.tile-ico {
		width: 40px;
		height: 40px;
		border-radius: 11px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}
	.tile-ico.sm {
		width: 36px;
		height: 36px;
		border-radius: 10px;
	}
	.tile-ico.lg {
		width: 46px;
		height: 46px;
		border-radius: 13px;
	}
	.tile-ico.muted { opacity: 0.45; }

	.tone-amber { background: rgba(240, 164, 101, 0.14); color: #f0a465; }
	.tone-teal { background: rgba(79, 209, 181, 0.13); color: #4fd1b5; }
	.tone-indigo { background: rgba(167, 139, 250, 0.14); color: #a78bfa; }
	.tone-blue { background: rgba(124, 196, 250, 0.14); color: #7cc4fa; }
	.tone-rose { background: rgba(247, 163, 154, 0.14); color: #f38a95; }
	.tone-emerald { background: rgba(94, 212, 146, 0.13); color: #67d89c; }
	.tone-slate { background: rgba(229, 189, 92, 0.14); color: #e5bd5c; }
	.tone-violet { background: rgba(196, 167, 255, 0.14); color: #c4a7ff; }

	.tone-glyph-amber { color: #f0a465; }
	.tone-glyph-teal { color: #4fd1b5; }
	.tone-glyph-indigo { color: #a78bfa; }
	.tone-glyph-blue { color: #7cc4fa; }
	.tone-glyph-rose { color: #f38a95; }
	.tone-glyph-emerald { color: #67d89c; }
	.tone-glyph-slate { color: #e5bd5c; }
	.tone-glyph-violet { color: #c4a7ff; }

	:global([data-theme='light']) .tone-amber { background: rgba(194, 88, 31, 0.11); color: #c2581f; }
	:global([data-theme='light']) .tone-teal { background: rgba(0, 109, 90, 0.10); color: #006d5a; }
	:global([data-theme='light']) .tone-indigo { background: rgba(99, 71, 214, 0.10); color: #5b3fd1; }
	:global([data-theme='light']) .tone-blue { background: rgba(23, 84, 220, 0.10); color: #1754dc; }
	:global([data-theme='light']) .tone-rose { background: rgba(190, 18, 60, 0.09); color: #be123c; }
	:global([data-theme='light']) .tone-emerald { background: rgba(11, 123, 57, 0.10); color: #0b7b39; }
	:global([data-theme='light']) .tone-slate { background: rgba(149, 78, 0, 0.10); color: #954e00; }
	:global([data-theme='light']) .tone-violet { background: rgba(124, 58, 237, 0.10); color: #7c3aed; }

	:global([data-theme='light']) .tone-glyph-amber { color: #c2581f; }
	:global([data-theme='light']) .tone-glyph-teal { color: #006d5a; }
	:global([data-theme='light']) .tone-glyph-indigo { color: #5b3fd1; }
	:global([data-theme='light']) .tone-glyph-blue { color: #1754dc; }
	:global([data-theme='light']) .tone-glyph-rose { color: #be123c; }
	:global([data-theme='light']) .tone-glyph-emerald { color: #0b7b39; }
	:global([data-theme='light']) .tone-glyph-slate { color: #954e00; }
	:global([data-theme='light']) .tone-glyph-violet { color: #7c3aed; }

	/* ---- Installed & Detail Hairline Rows ---- */
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--hairline);
	}
	.row {
		position: relative;
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 64px;
		padding: 12px 10px;
		margin: 0 -10px;
		border-bottom: 1px solid var(--hairline);
		border-radius: var(--r-md);
		transition: background var(--t-fast) var(--ease-base);
	}
	.row:hover { background: var(--surface); }
	.main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 8px;
		min-width: 0;
	}
	.row-open {
		padding: 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-sm);
		font-weight: 500;
		line-height: 18px;
		text-align: left;
		cursor: pointer;
	}
	.row-open.muted { opacity: 0.55; }
	.row-open::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--r-md);
	}
	.desc {
		font-size: var(--fs-xs);
		line-height: 17px;
		color: var(--dim);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.meta {
		font-size: var(--fs-2xs);
		line-height: 16px;
		color: var(--dim2);
	}
	.meta-quiet {
		font-size: var(--fs-2xs);
		color: var(--dim2);
	}
	.meta-warn {
		font-size: var(--fs-2xs);
		color: var(--warn);
		font-weight: 500;
		flex-shrink: 0;
	}
	.end {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
	}

	/* ---- Flat rows ---- */
	.flat-row {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 48px;
		padding: 10px 0;
		border-bottom: 1px solid var(--hairline);
	}
	.flat-ico {
		color: var(--dim);
		display: inline-flex;
		flex-shrink: 0;
	}
	.flat-txt {
		flex: 1;
		min-width: 0;
	}
	.flat-name {
		font-size: var(--fs-sm);
		font-weight: 500;
		color: var(--text);
	}
	.flat-desc {
		margin-top: 2px;
		font-size: var(--fs-xs);
		line-height: 17px;
		color: var(--dim);
	}
	.flat-kind {
		font-size: var(--fs-2xs);
		color: var(--dim2);
		flex-shrink: 0;
	}

	.state {
		display: inline-flex;
		align-items: center;
		padding: 1px 6px;
		border-radius: var(--r-full);
		background: var(--surface2);
		color: var(--dim);
		font-size: var(--fs-2xs);
		font-weight: 500;
	}
	.state.ok { color: var(--ok); }
	.state.warn { color: var(--warn); }

	/* ---- In-Canvas Detail ---- */
	.crumb {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 2px 6px 2px 0;
		border: none;
		background: none;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-sm);
		cursor: pointer;
	}
	.crumb:hover { color: var(--text); }
	.d-head {
		display: flex;
		align-items: center;
		gap: 14px;
		padding-bottom: 16px;
		border-bottom: 1px solid var(--hairline);
		flex-wrap: wrap;
	}
	.d-meta { flex: 1; min-width: 180px; }
	.sub {
		margin: 3px 0 0;
		font-size: var(--fs-xs);
		color: var(--dim);
	}
	.d-acts {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
	}
	.sec {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding-top: 4px;
	}
	.sec.foreign { margin-top: 8px; }
	.sec-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	.sec h3 {
		margin: 0;
		font-size: var(--fs-sm);
		font-weight: 600;
		color: var(--text);
	}
	.prose {
		margin: 0;
		font-size: var(--fs-sm);
		line-height: 1.65;
		color: var(--text);
	}
	.facts {
		margin: 0;
		border-top: 1px solid var(--hairline);
	}
	.facts > div {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 16px;
		padding: 9px 0;
		border-bottom: 1px solid var(--hairline);
		font-size: var(--fs-xs);
	}
	.facts dt { color: var(--dim2); flex-shrink: 0; }
	.facts dd { margin: 0; color: var(--text); text-align: right; overflow-wrap: anywhere; }
	.link { color: var(--brand-bright); text-decoration: none; }
	.link:hover { text-decoration: underline; }

	.cfg {
		border-top: 1px solid var(--hairline);
		display: flex;
		flex-direction: column;
	}
	.cfg-row {
		display: flex;
		align-items: center;
		gap: 16px;
		min-height: 48px;
		padding: 8px 0;
		border-bottom: 1px solid var(--hairline);
	}
	.cfg-row label {
		width: 160px;
		font-size: var(--fs-xs);
		color: var(--dim);
		flex-shrink: 0;
	}
	.cfg-field { flex: 1; min-width: 0; }
	.cfg-foot {
		display: flex;
		justify-content: flex-end;
		padding-top: 10px;
	}

	.confirm {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.confirm-head {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.confirm-foot {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		width: 100%;
	}
	.empty {
		padding: 48px 16px;
		text-align: center;
		color: var(--dim2);
		font-size: var(--fs-sm);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
	}
	.mono { font-family: var(--font-mono); }

	@media (max-width: 680px) {
		.col { padding: 24px 20px 56px; }
		.hero { grid-template-columns: 1fr; }
		.hero-stage { min-height: 180px; }
		.shelf-grid { grid-template-columns: 1fr; }
	}
</style>
