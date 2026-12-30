<script lang="ts">
	import { paneOut } from '$lib/ui/motion';
	import { untrack } from 'svelte';
	import mark from '$lib/aogiri-mark.svg?raw';
	import ArrowUpIcon from 'phosphor-svelte/lib/ArrowUpIcon';
	import FolderIcon from 'phosphor-svelte/lib/FolderIcon';
	import FolderPlusIcon from 'phosphor-svelte/lib/FolderPlusIcon';
	import ChatCircleIcon from 'phosphor-svelte/lib/ChatCircleIcon';
	import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
	import GitDiffIcon from 'phosphor-svelte/lib/GitDiffIcon';
	import BugIcon from 'phosphor-svelte/lib/BugIcon';
	import ListChecksIcon from 'phosphor-svelte/lib/ListChecksIcon';
	import TreeStructureIcon from 'phosphor-svelte/lib/TreeStructureIcon';
	import PopMenu from '$lib/ui/PopMenu.svelte';
	import { getLocale, t } from '$lib/i18n';
	import { pickGreeting } from '$lib/greetings';
	import { shownTitle } from '$lib/chat.svelte';
	import { listedSessions } from '$lib/session.svelte';
	import { lastActive, type Project } from '$lib/types';
	import type { AgentView } from '$lib/agents.svelte';
	import SessionMark from '$lib/SessionMark.svelte';
	import { sessionStatus } from '$lib/sessionStatus';
	import { readConfig } from '$lib/protocol';
	import { configModelList } from '$lib/configModels';
	import { modelEfforts } from '$lib/settings/providerFields';
	import { isImageModel } from '$lib/providers/monoize';
	import ModelPicker from '$lib/models/ModelPicker.svelte';
	import { itemsFromOptions } from '$lib/models/items';
	import { gatewayCatalog } from '$lib/models/catalogStore.svelte';

	let {
		projects,
		agents: _agents = [],
		agentsOn: _agentsOn = false,
		onStart,
		onOpenSession,
		onOpenProject,
		onAddProject,
		onOpenAgent: _onOpenAgent = () => {},
		modelPicker = false
	}: {
		projects: Project[];
		/** Kept optional for callers passing legacy agent props. */
		agents?: AgentView[];
		agentsOn?: boolean;
		onStart: (text: string, model?: string, project?: Project) => void;
		onOpenSession: (id: string) => void;
		onOpenProject: (p: Project) => void;
		onAddProject: () => void;
		onOpenAgent?: (agent: AgentView) => void;
		modelPicker?: boolean;
	} = $props();

	// Randomized display headline — picks a fresh line on mount and whenever locale flips.
	const locale = $derived(getLocale());
	let greeting = $state('');
	let greetingLocale = '';
	$effect(() => {
		const loc = locale;
		untrack(() => {
			if (greetingLocale !== loc) {
				greeting = pickGreeting(loc);
				greetingLocale = loc;
			}
		});
	});

	// Quick-start prompt chips in calm editorial voice.
	const quickPrompts = $derived(
		locale.startsWith('en')
			? [
					{ key: 'review', label: 'Review changes', icon: GitDiffIcon, text: 'Review the current uncommitted changes and flag any risks or improvements.' },
					{ key: 'debug', label: 'Investigate bug', icon: BugIcon, text: 'Help me trace and fix this issue: ' },
					{ key: 'plan', label: 'Plan a feature', icon: ListChecksIcon, text: 'Break down a clear implementation plan for: ' },
					{ key: 'explain', label: 'Explain architecture', icon: TreeStructureIcon, text: 'Walk me through the architecture and key data flows of this project.' }
				]
			: [
					{ key: 'review', label: '审查改动', icon: GitDiffIcon, text: '帮我审查当前未提交的改动，指出潜在风险和可以改进的地方。' },
					{ key: 'debug', label: '排查报错', icon: BugIcon, text: '帮我排查并定位这个问题：' },
					{ key: 'plan', label: '规划方案', icon: ListChecksIcon, text: '请先帮我梳理一份清晰的实施方案：' },
					{ key: 'explain', label: '解释架构', icon: TreeStructureIcon, text: '带我快速理清这个项目的目录结构、核心模块与数据流。' }
				]
	);

	// The engine's models as config.json lists them (what its model menu shows).
	type HomeModel = { name: string; label: string; window: number; efforts?: string[] };
	let models = $state<HomeModel[]>([]);
	let provider = $state('');
	let model = $state('');
	let picked = $state(false);
	$effect(() => {
		if (!modelPicker) return;
		readConfig()
			.then((cfg) => {
				models = configModelList(cfg)
					.filter((m) => !isImageModel(String(m.name)))
					.map((m) => ({
						name: String(m.name),
						label: typeof m.display_name === 'string' && m.display_name ? m.display_name : String(m.name),
						window: typeof m.context_window === 'number' ? m.context_window : 0,
						efforts: modelEfforts(m as { reasoning?: boolean; reasoning_efforts?: string[] })
					}));
				provider = typeof cfg.provider === 'string' ? cfg.provider : '';
				const current = typeof cfg.model === 'string' ? cfg.model : '';
				if (!picked || !models.some((m) => m.name === model))
					model = models.some((m) => m.name === current) ? current : (models[0]?.name ?? '');
			})
			.catch(() => {});
	});
	const shownModel = $derived(models.find((m) => m.name === model));
	const items = $derived(
		itemsFromOptions(
			models.map((m) => ({ provider, name: m.name, display_name: m.label, context_window: m.window, reasoning_efforts: m.efforts })),
			model,
			gatewayCatalog.lookup
		)
	);

	let text = $state('');
	let box = $state<HTMLTextAreaElement | null>(null);
	$effect(() => {
		box?.focus();
	});

	const NONE = '\u0000none';
	const OPEN = '\u0000open';
	let place = $state<string>(NONE);
	let placeOpen = $state(false);
	const placeProject = $derived(projects.find((p) => p.id === place && !p.chats && !p.home && !p.stale));
	const short = (path: string) => path.replace(/^(\/Users|\/home)\/[^/]+/, '~').replace(/^[A-Za-z]:\\Users\\[^\\]+/, '~');

	function pickPlace(key: string) {
		placeOpen = false;
		if (key === OPEN) return onAddProject();
		place = key;
		box?.focus();
	}
	function usePrompt(prompt: string) {
		text = prompt;
		box?.focus();
		requestAnimationFrame(() => {
			if (!box) return;
			box.setSelectionRange(prompt.length, prompt.length);
		});
	}
	function start() {
		const message = text.trim();
		if (!message) return;
		text = '';
		onStart(message, modelPicker && picked && model ? model : undefined, placeProject);
	}
	function onKey(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
			e.preventDefault();
			start();
		}
	}

	const codeProjects = $derived(projects.filter((p) => !p.chats && !p.home));
	const RECENT = 6;
	const recent = $derived(
		projects
			.filter((p) => !p.chats && !p.stale)
			.flatMap((p) => listedSessions(p).map((s) => ({ s, p })))
			.filter((x) => !x.s.draft || x.s.chat.messages.length > 0)
			.map((x, i) => ({ ...x, i, at: lastActive(x.s) }))
			.sort((a, b) => b.at - a.at || a.i - b.i)
			.slice(0, RECENT)
	);
	const metaLine = $derived.by(() => {
		const pCount = codeProjects.length;
		const rCount = recent.length;
		if (locale.startsWith('en')) {
			if (!pCount && !rCount) return 'Press Enter to start a new conversation';
			return `${pCount} ${pCount === 1 ? 'project' : 'projects'} · ${rCount} recent ${rCount === 1 ? 'chat' : 'chats'}`;
		}
		if (!pCount && !rCount) return '按 Enter 开始新对话';
		return `${pCount} 个项目 · ${rCount} 段最近对话`;
	});

	function ago(at: number): string {
		if (!at) return '';
		const minutes = Math.round((Date.now() - at) / 60_000);
		if (minutes < 1) return t('shell.home.justNow');
		if (minutes < 60) return t('shell.home.minutesAgo', { n: minutes });
		const hours = Math.round(minutes / 60);
		if (hours < 24) return t('shell.home.hoursAgo', { n: hours });
		return new Date(at).toLocaleDateString();
	}
	const count = (p: Project) => listedSessions(p).length;
</script>

<div class="home-page" out:paneOut|global>
	<div class="home-inner">
		<header class="hero">
			<div class="emblem" aria-hidden="true">
				<span class="emblem-mark">{@html mark}</span>
			</div>
			<h1>{greeting || t('shell.home.greeting')}</h1>
			<p class="hero-sub">{metaLine}</p>
		</header>

		<div class="composer-wrap">
			<div class="start">
				<textarea
					bind:this={box}
					bind:value={text}
					rows="3"
					placeholder={t('chat.composerPlaceholder')}
					onkeydown={onKey}
				></textarea>
				<div class="bar">
					<div class="bar-left">
						<div class="place-anchor">
							<button
								class="place"
								class:on={placeOpen}
								onclick={() => (placeOpen = !placeOpen)}
								aria-haspopup="menu"
								aria-expanded={placeOpen}
								aria-label={t('shell.home.place')}
								title={placeProject?.path ?? t('shell.projectPick.noneHint')}
							>
								{#if placeProject}<FolderIcon size={14} color={placeProject.color} />{:else}<ChatCircleIcon size={14} />{/if}
								<span class="pname">{placeProject?.name ?? t('shell.projectPick.none')}</span>
								<CaretDownIcon size={10} />
							</button>
							{#if placeOpen}
								<PopMenu
									placement="down-left"
									items={[
										{ key: NONE, label: t('shell.projectPick.none'), desc: t('shell.projectPick.noneHint'), icon: ChatCircleIcon, checked: !placeProject },
										...codeProjects.filter((p) => !p.stale).map((p) => ({ key: p.id, label: p.name, desc: short(p.path), icon: FolderIcon, checked: p.id === placeProject?.id })),
										{ key: OPEN, label: t('shell.startPicker.openFolder'), icon: FolderPlusIcon }
									]}
									onSelect={pickPlace}
									onClose={() => (placeOpen = false)}
								/>
							{/if}
						</div>
						{#if modelPicker && shownModel}
							<div class="model-anchor">
								<ModelPicker
									variant="inline"
									{items}
									value={model}
									label={t('shell.home.model')}
									onChange={(v) => {
										model = v;
										picked = true;
										box?.focus();
									}}
								/>
							</div>
						{/if}
					</div>
					<button
						class="send"
						disabled={!text.trim()}
						onclick={start}
						aria-label={t('chat.sendTitle')}
						title={t('chat.sendTitle')}
					>
						<ArrowUpIcon size={15} weight="bold" />
					</button>
				</div>
			</div>

			<div class="chips" role="group" aria-label={locale.startsWith('en') ? 'Quick prompts' : '快速开始'}>
				{#each quickPrompts as chip (chip.key)}
					{@const Icon = chip.icon}
					<button type="button" class="chip" onclick={() => usePrompt(chip.text)}>
						<Icon size={13} />
						<span>{chip.label}</span>
					</button>
				{/each}
			</div>
		</div>

		<div class="overview">
			<section class="group">
				<div class="head">
					<h2>{t('shell.home.projects')}</h2>
					<button class="act" onclick={onAddProject}>
						<FolderPlusIcon size={13} />
						<span>{t('shell.home.openProject')}</span>
					</button>
				</div>
				{#if codeProjects.length}
					<div class="card-list">
						{#each codeProjects as p (p.id)}
							<button class="row" class:stale={p.stale} onclick={() => onOpenProject(p)} title={p.path}>
								<span class="row-ico"><FolderIcon size={16} color={p.color} /></span>
								<span class="row-txt">
									<span class="row-title">{p.name}</span>
									<span class="row-sub">{short(p.path)}</span>
								</span>
								<span class="row-pill">{count(p)}</span>
							</button>
						{/each}
					</div>
				{:else}
					<p class="empty">{t('shell.home.empty')}</p>
				{/if}
			</section>

			<section class="group">
				<div class="head">
					<h2>{t('shell.home.recent')}</h2>
				</div>
				{#if recent.length}
					<div class="card-list">
						{#each recent as x (x.s.id)}
							<button class="row" onclick={() => onOpenSession(x.s.id)}>
								<span class="row-mark">
									<SessionMark status={sessionStatus(x.s.chat)} />
								</span>
								<span class="row-txt">
									<span class="row-title">{shownTitle(x.s.chat.title)}</span>
									<span class="row-sub">{x.p.home ? t('shell.home.standalone') : x.p.name}</span>
								</span>
								<span class="row-at">{ago(x.at)}</span>
							</button>
						{/each}
					</div>
				{:else}
					<p class="empty">{t('shell.home.noChats')}</p>
				{/if}
			</section>
		</div>
	</div>
</div>

<style>
	.home-page {
		position: absolute;
		inset: 0;
		z-index: 10;
		overflow-y: auto;
		background: var(--bg);
		animation: pane-in var(--t-med) var(--ease-out);
	}
	.home-inner {
		max-width: 860px;
		margin: 0 auto;
		padding: 64px 32px 80px;
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	/* Calm editorial hero moment */
	.hero {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		margin-bottom: 28px;
	}
	.emblem {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		margin-bottom: 16px;
		border-radius: 13px;
		background: var(--surface);
		border: 1px solid var(--hairline);
		box-shadow: 0 0 28px -8px color-mix(in oklab, var(--logo-light) 42%, transparent);
	}
	.emblem-mark {
		display: inline-flex;
		width: 22px;
		height: 22px;
		color: var(--text);
	}
	.emblem-mark :global(svg) {
		width: 100%;
		height: 100%;
	}
	h1 {
		margin: 0;
		font-family: var(--font-display);
		font-size: clamp(26px, 3vw, 34px);
		font-weight: 500;
		line-height: 1.24;
		letter-spacing: -0.02em;
		color: var(--text);
	}
	.hero-sub {
		margin: 10px 0 0;
		font-size: var(--fs-xs);
		color: var(--dim2);
		letter-spacing: 0.01em;
	}

	/* Elevated composer start card */
	.composer-wrap {
		width: 100%;
		max-width: 680px;
	}
	.start {
		display: flex;
		flex-direction: column;
		border: 1px solid var(--border);
		border-radius: var(--r-2xl);
		background: var(--panel);
		box-shadow: var(--shadow-float);
		transition:
			border-color var(--t-fast) var(--ease-base),
			box-shadow var(--t-fast) var(--ease-base);
	}
	.start:focus-within {
		border-color: var(--border-strong);
		box-shadow:
			var(--shadow-float),
			0 0 0 3px color-mix(in oklab, var(--accent) 6%, transparent);
	}
	textarea {
		display: block;
		width: 100%;
		min-height: 76px;
		padding: 16px 18px 8px;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-md);
		line-height: 24px;
		resize: none;
		outline: none;
	}
	textarea::placeholder {
		color: var(--dim2);
	}
	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 10px 10px 12px;
	}
	.bar-left {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px;
		min-width: 0;
	}
	.place-anchor {
		position: relative;
		display: inline-flex;
	}
	.model-anchor {
		display: inline-flex;
		align-items: center;
	}
	.place {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		max-width: 220px;
		height: 28px;
		padding: 0 9px;
		border: none;
		border-radius: var(--r-full);
		background: var(--surface);
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.place:hover,
	.place.on {
		background: var(--surface2);
		color: var(--text);
	}
	.place:focus-visible {
		outline: 2px solid var(--brand);
		outline-offset: 1px;
	}
	.pname {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.send {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 30px;
		height: 30px;
		flex-shrink: 0;
		padding: 0;
		border: none;
		border-radius: var(--r-full);
		background: var(--accent);
		color: var(--on-accent);
		cursor: pointer;
		transition:
			opacity var(--t-fast) var(--ease-out),
			transform var(--t-fast) var(--ease-out);
	}
	.send:hover:not(:disabled) {
		transform: translateY(-1px);
	}
	.send:disabled {
		opacity: 0.28;
		cursor: default;
	}

	/* Quick-start starter chips */
	.chips {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 14px;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		height: 30px;
		padding: 0 12px;
		border: 1px solid var(--hairline);
		border-radius: var(--r-full);
		background: var(--surface);
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		white-space: nowrap;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.chip :global(svg) {
		transition: transform 240ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.chip:hover {
		background: var(--surface2);
		border-color: var(--border);
		color: var(--text);
	}
	.chip:hover :global(svg) {
		transform: rotate(-10deg) scale(1.12);
	}

	/* Balanced two-column workspace overview */
	.overview {
		width: 100%;
		margin-top: 38px;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px;
		align-items: start;
	}
	@media (max-width: 720px) {
		.overview {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.group {
		border: 1px solid var(--hairline);
		border-radius: 14px;
		background: var(--surface);
		overflow: hidden;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 40px;
		padding: 0 12px 0 16px;
		border-bottom: 1px solid var(--hairline);
	}
	h2 {
		margin: 0;
		font-size: var(--fs-xs);
		font-weight: 600;
		color: var(--dim);
	}
	.act {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		height: 26px;
		padding: 0 8px;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.act:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.card-list {
		display: flex;
		flex-direction: column;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 11px;
		width: 100%;
		min-width: 0;
		padding: 11px 16px;
		border: none;
		border-top: 1px solid var(--hairline);
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background var(--t-fast) var(--ease-out);
	}
	.row:first-child {
		border-top: none;
	}
	.row:hover {
		background: var(--surface2);
	}
	.row.stale {
		opacity: 0.52;
	}
	.row-ico,
	.row-mark {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		flex-shrink: 0;
		border-radius: var(--r-sm);
		background: color-mix(in oklab, var(--text) 4%, transparent);
		color: var(--dim);
	}
	.row-ico :global(svg) {
		transition: transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.row:hover .row-ico :global(svg) {
		transform: translateY(-1px) scale(1.08);
	}
	.row-mark:empty {
		background: none;
		position: relative;
	}
	.row-mark:empty::before {
		content: '';
		width: 5px;
		height: 5px;
		border-radius: var(--r-full);
		background: var(--border-strong);
	}
	.row-txt {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
		gap: 2px;
	}
	.row-title,
	.row-sub {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.row-title {
		font-size: var(--fs-sm);
		font-weight: 500;
		color: var(--text);
		line-height: 1.3;
	}
	.row-sub {
		font-size: var(--fs-2xs);
		color: var(--dim2);
		line-height: 1.3;
	}
	.row-pill {
		flex-shrink: 0;
		min-width: 22px;
		height: 20px;
		padding: 0 7px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--r-full);
		background: color-mix(in oklab, var(--text) 5%, transparent);
		color: var(--dim2);
		font-size: var(--fs-2xs);
		font-variant-numeric: tabular-nums;
	}
	.row-at {
		flex-shrink: 0;
		font-size: var(--fs-2xs);
		color: var(--dim2);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.empty {
		margin: 0;
		padding: 24px 16px;
		color: var(--dim2);
		font-size: var(--fs-xs);
		text-align: center;
	}
</style>
