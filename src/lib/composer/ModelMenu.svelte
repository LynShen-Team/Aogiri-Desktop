<script lang="ts">
	import { overBrowser } from '$lib/browser.svelte';
	import { popOut } from '$lib/ui/motion';
	import { onMount, tick } from 'svelte';
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import CaretLeftIcon from 'phosphor-svelte/lib/CaretLeftIcon';
	import IconButton from '$lib/ui/IconButton.svelte';
	import SessionSwitches, { type SessionSwitch } from '$lib/composer/SessionSwitches.svelte';
	import BackendIcon from '$lib/BackendIcon.svelte';
	import QuickSwitcher from '$lib/models/QuickSwitcher.svelte';
	import ModelBrowser from '$lib/models/ModelBrowser.svelte';
	import { itemsFromRows } from '$lib/models/items';
	import { isGateway } from '$lib/models/catalog';
	import { gatewayCatalog } from '$lib/models/catalogStore.svelte';
	import { factsOptions, onTrial, refreshCatalog } from '$lib/models/pickerState.svelte';
	import { pick } from '$lib/models/pick';
	import type { PickItem } from '$lib/models/catalog';
	import { BACKEND_LABELS, type AcpAgentRef, type BackendId } from '$lib/backends';
	import Segmented from '$lib/ui/Segmented.svelte';
	import Select from '$lib/ui/Select.svelte';
	import Switch from '$lib/ui/Switch.svelte';
	import { choiceLabel, optionLabel } from './sessionOptions';
	import { t } from '$lib/i18n';
	import type { ChatState } from '$lib/chat.svelte';
	import { stripGroupSuffix, type ModelRow } from './modelRows';
	import GroupPicker, { loadGroups, type ToolProvider } from './GroupPicker.svelte';
	import { readConfig, writeConfig, type LynShenGroup } from '$lib/protocol';
	import { toast } from '$lib/ui/toast.svelte';
	import { modelSetup } from '$lib/modelSetupState.svelte';
	import EggIcon from 'phosphor-svelte/lib/EggIcon';
	import { egg } from '$lib/cyberEgg/store.svelte';
	import { wan } from '$lib/cyberEgg/format';
	import { eggCommand, eggRoutable } from '$lib/cyberEgg/route';

	// The composer's model menu, opened from the model button: everything about
	// "who answers and how hard it thinks" in one place. On top, the quick
	// switcher (src/lib/models): the few models the user is likely to want,
	// and 全部模型… for the full browser (a dialog; typing opens it with the
	// text). Under it the session switches, the provider (gateway group or
	// this machine) and, while the session can still switch, the coding agent.
	// A model several gateway Providers serve has a route page.
	// (The plan quota is in the context ring's card.)
	let {
		chat,
		canPickModel = false,
		rows = [],
		backendLocked = true,
		toolProvider,
		effortDisabled = false,
		anchor,
		onClose,
		onSelect,
		onEffort,
		onSwitch,
		onBackend,
		onSessionOption,
		onRefreshModels,
		onContinueOnLynShen,
		gateway = null,
		eggModel = null
	}: {
		chat: ChatState;
		/** The engine has a model catalog (not ACP agents). */
		canPickModel?: boolean;
		rows?: ModelRow[];
		/** Locked sessions (restored / first user turn sent) can't change agent. */
		backendLocked?: boolean;
		/** A Claude Code / Codex session: where its model runs (`model` is the
		 *  gateway's name for it) and how to change that. */
		toolProvider?: ToolProvider & { model: string };
		effortDisabled?: boolean;
		anchor?: HTMLElement;
		onClose: () => void;
		onSelect: (command: string) => void;
		onEffort: (effort: string) => void;
		onSwitch: (name: SessionSwitch, on: boolean) => void;
		onBackend?: (b: BackendId, acpAgent?: AcpAgentRef) => void | Promise<void>;
		/** ACP: sets one of the agent's settings (`session_options`). */
		onSessionOption?: (id: string, value: string | boolean) => void;
		/** Re-request the model catalog (after an agent switch). */
		onRefreshModels: () => void;
		/** A Claude Code / Codex conversation that has started: continue it in
		 *  a new LynShen conversation (ticket #40). */
		onContinueOnLynShen?: () => void;
		/** An OpenCode session: whether it runs on the LynShen gateway (null:
		 *  no gateway switch here). */
		gateway?: boolean | null;
		/** On the 赛博鸡蛋 tokens: the round's model this conversation runs on. */
		eggModel?: string | null;
	} = $props();

	// The 「赛博鸡蛋」 group (cyberEgg/route.ts): a LynShen conversation can run on
	// the day's drawn tokens, on one of the round's models. Shown while a round
	// runs and the user keeps it in the menu (调用 page); its rows wait for
	// tokens and a daemon that can run one session on its own provider.
	const eggShown = $derived(chat.backendId === 'lynshen' && canPickModel && egg.live && egg.inPicker && egg.models.length > 0);
	const eggBlocked = $derived(
		!eggRoutable() ? t('egg.picker.needsUpdate') : !egg.me?.today ? t('egg.picker.drawFirst') : egg.remaining <= 0 ? t('egg.picker.noTokens') : ''
	);

	// Opens above the model button, right edges aligned (the button sits at the
	// right of the composer). Direction is chosen once on open and locked so
	// switching tabs or opening filters never flips the popover downward.
	let popEl = $state<HTMLDivElement>();
	let placement = $state<'above' | 'below' | null>(null);
	let popTop = $state<number | null>(null);
	let popBottom = $state<number | null>(null);
	let popLeft = $state(0);
	let popMaxHeight = $state(460);
	function position() {
		if (!anchor || !popEl) return;
		const r = anchor.getBoundingClientRect();
		const margin = 12;
		const spaceAbove = Math.max(0, r.top - margin - 8);
		const spaceBelow = Math.max(0, window.innerHeight - r.bottom - margin - 8);
		if (placement === null) {
			placement = spaceAbove >= 220 || spaceAbove >= spaceBelow ? 'above' : 'below';
		}
		const avail = placement === 'above' ? spaceAbove : spaceBelow;
		popMaxHeight = Math.min(396, Math.max(180, Math.floor(avail)));
		popLeft = Math.min(Math.max(r.right - popEl.offsetWidth, margin), window.innerWidth - popEl.offsetWidth - margin);
		if (placement === 'above') {
			popBottom = Math.round(window.innerHeight - r.top + 8);
			popTop = null;
		} else {
			popTop = Math.round(r.bottom + 8);
			popBottom = null;
		}
	}
	// Rows arrive after the catalog request; keep the menu anchored as it
	// grows. The popover is drawn anew when the browser closes for a route
	// page: the new one is observed.
	$effect(() => {
		const el = popEl;
		if (!el) return;
		tick().then(position);
		const ro = new ResizeObserver(position);
		ro.observe(el);
		window.addEventListener('resize', position);
		return () => {
			ro.disconnect();
			window.removeEventListener('resize', position);
		};
	});

	const activeRows = $derived(
		chat.backendId === 'lynshen' && chat.provider
			? rows.filter((r) => !r.provider || (isGateway(chat.provider) ? isGateway(r.provider) : r.provider === chat.provider))
			: rows
	);
	const showLynShenManage = $derived(
		chat.backendId === 'lynshen' && (activeRows.some((r) => isGateway(r.provider)) || isGateway(chat.provider))
	);
	const currentEngineLabel = $derived(
		chat.backendId === 'acp'
			? chat.acpAgentName || BACKEND_LABELS.acp
			: BACKEND_LABELS[chat.backendId]
	);

	let page = $state<'main' | 'routes'>('main');
	/** The full browser is open, with this query. */
	let browsing = $state<string | null>(null);
	// The rows as the model components list them, described by the gateway
	// catalog where it knows the model (read again when older than a minute).
	// A chat picker lists models that chat: image models are set in
	// Settings → 图片生成 (one already in use still shows).
	// On the 赛博鸡蛋 tokens the check is on its group's row, not on the account's model of the same name.
	const items = $derived(
		itemsFromRows(activeRows, gatewayCatalog.lookup)
			.filter((i) => !i.drawsImages || i.active)
			.map((i) => (eggModel && i.active ? { ...i, active: false } : i))
	);
	const facts = $derived(factsOptions());
	const trial = $derived(onTrial());
	onMount(refreshCatalog);
	const rowOf = (item: PickItem) => activeRows.find((r) => r.command === item.value);
	function pickItem(item: PickItem) {
		void pick(item, (picked) => {
			const row = rowOf(picked);
			// A row with routes picks its chosen one; its page offers the others.
			onSelect(row?.command ?? picked.value);
		});
	}
	function pickRoute(item: PickItem, command: string) {
		void pick(item, () => onSelect(command));
	}
	function routesOf(item: PickItem) {
		const row = rowOf(item);
		if (!row) return;
		browsing = null;
		openRow(row);
	}
	/** The model whose lines the route page lists. */
	let routeRow = $state<ModelRow | null>(null);
	// A LynShen model several groups serve: its groups, cheapest first, and
	// the one pinned for it (`lynshen_groups`; '' = auto).
	let modelGroups = $state<LynShenGroup[]>([]);
	let pinned = $state('');
	let groupSeq = 0;
	const rowModel = (row: ModelRow) => row.command.replace(/^\/model\s+/, '').split(/\s+/)[0];
	function openRow(row: ModelRow) {
		if (row.choices?.length || row.groupsPage) {
			routeRow = row;
			page = 'routes';
			if (row.groupsPage) {
				const name = rowModel(row);
				const seq = ++groupSeq;
				Promise.all([loadGroups(), readConfig()])
					.then(([list, cfg]) => {
						modelGroups = list
							.filter((g) => g.models?.includes(name))
							.sort((a, b) => a.rate_multiplier - b.rate_multiplier);
						if (seq === groupSeq) {
							pinned = ((cfg.lynshen_groups ?? {}) as Record<string, string>)[name] ?? '';
						}
					})
					.catch(() => {
						if (seq === groupSeq) modelGroups = [];
					});
			}
			return;
		}
		onSelect(row.command);
	}
	async function pickGroup(row: ModelRow, id: string) {
		const name = rowModel(row);
		const seq = ++groupSeq;
		const prev = pinned;
		pinned = id;
		try {
			const cfg = await readConfig();
			const map = { ...((cfg.lynshen_groups ?? {}) as Record<string, string>) };
			if (id) map[name] = id;
			else delete map[name];
			await writeConfig({ lynshen_groups: map });
		} catch (e) {
			if (seq === groupSeq) pinned = prev;
			toast.error(t('chat.groupSaveFailed', { error: String(e) }));
			return;
		}
		if (seq === groupSeq) onSelect(row.command);
	}
	const mult = (n: number) => `×${Number(n.toFixed(3))}`;
	const billing = (g: LynShenGroup) =>
		g.billing_source === 'plan_only' ? t('chat.groupPlan') : g.billing_source === 'balance_only' ? t('chat.groupBalance') : '';
	/** The route page's model, by its full name. */
	const routeName = $derived(routeRow ? (items.find((i) => i.value === routeRow?.command)?.name ?? routeRow.label) : '');
	const modelName = $derived(activeRows.find(row => row.active)?.label || stripGroupSuffix(chat.modelLabel || '') || chat.model || BACKEND_LABELS[chat.backendId]);
</script>

{#if browsing !== null}
	<ModelBrowser
		{items}
		{trial}
		{facts}
		query={browsing}
		onPick={pickItem}
		onRoutes={routesOf}
		onPickRoute={pickRoute}
		{onClose}
		manage={showLynShenManage
			? {
					label: t('chat.manageModels'),
					onClick: () => {
						modelSetup.open = true;
						onClose();
					}
				}
			: undefined}
	/>
{:else}
<button class="mm-backdrop" aria-label={t('common.close')} tabindex="-1" onclick={onClose}></button>
<div
	use:overBrowser
	class="pop mm"
	class:below={placement === 'below'}
	role="dialog"
	out:popOut|global
	aria-label={t('chat.switchModel')}
	bind:this={popEl}
	style:left="{popLeft}px"
	style:top={popTop !== null ? `${popTop}px` : undefined}
	style:bottom={popBottom !== null ? `${popBottom}px` : undefined}
	style:max-height="{popMaxHeight}px"
>
	{#if page === 'main'}
		{#if eggShown}
			<section class="egg" role="group" aria-label={t('egg.picker.group')}>
				<div class="egg-head">
					<span>{t('egg.picker.group')}</span>
					<span class="egg-left">{t('egg.picker.left', { n: wan(egg.remaining) })}</span>
				</div>
				{#each egg.models as m (m)}
					<button class="pop-row two" class:sel={eggModel === m} disabled={!!eggBlocked && eggModel !== m} onclick={() => onSelect(eggCommand(m))}>
						<span class="pop-ico"><EggIcon size={16} /></span>
						<span class="pop-txt">
							<span class="pop-label">{m}</span>
							<span class="pop-desc">{eggBlocked && eggModel !== m ? eggBlocked : t('egg.picker.desc')}</span>
						</span>
						<span class="pop-check" class:off={eggModel !== m}><CheckIcon size={16} /></span>
					</button>
				{/each}
			</section>
		{/if}
		<section class="current">
			{#if eggShown}<div class="egg-head">LynShen</div>{/if}
			{#if canPickModel && (chat.backendId !== 'acp' || items.length > 0)}
				<QuickSwitcher
					{items}
					{trial}
					{facts}
					unified
					onPick={pickItem}
					onPickRoute={pickRoute}
					onRoutes={routesOf}
					manage={showLynShenManage
						? {
								label: t('chat.manageModels'),
								onClick: () => {
									modelSetup.open = true;
									onClose();
								}
							}
						: undefined}
				/>
			{:else}
				<div class="acp-card">
					<span class="acp-ico"><BackendIcon backend={chat.backendId} agent={chat.acpAgentId} size={16} /></span>
					<span class="acp-txt">
						<span class="acp-name">{currentEngineLabel}</span>
						<span class="acp-sub">{modelName && modelName !== currentEngineLabel ? modelName : t('models.acpNoCatalog')}</span>
					</span>
				</div>
			{/if}
		</section>


		<SessionSwitches {chat} {onSwitch} thinking={false} {gateway} />

		{#if chat.backendId === 'acp' && chat.sessionOptions.length}
			<!-- The agent's own settings (its mode, say), as it names them. -->
			<section class="options" aria-label={t('chat.agentSettings')}>
				{#each chat.sessionOptions as o (o.id)}
					<div class="opt" title={o.description ?? undefined}>
						<span class="olabel">{optionLabel(o)}</span>
						{#if o.type === 'boolean'}
							<Switch checked={o.value} label={optionLabel(o)} onChange={(v) => onSessionOption?.(o.id, v)} />
						{:else if o.choices.length <= 4}
							<Segmented
								value={o.value}
								options={o.choices.map((c) => ({ value: c.value, label: choiceLabel(o, c) }))}
								onChange={(v) => onSessionOption?.(o.id, v)}
							/>
						{:else}
							<div class="osel">
								<Select
									value={o.value}
									options={o.choices.map((c) => ({ value: c.value, label: choiceLabel(o, c) }))}
									onChange={(v) => onSessionOption?.(o.id, v)}
								/>
							</div>
						{/if}
					</div>
				{/each}
			</section>
		{/if}

		{#if chat.backendId === 'lynshen' && chat.provider === 'lynshen' && chat.model}
			{#key chat.model}<GroupPicker model={chat.model} />{/key}
		{:else if toolProvider}
			{#key toolProvider.model}<GroupPicker model={toolProvider.model} tool={toolProvider} />{/key}
		{/if}
	{:else if routeRow}
		<section class="models routes">
			<div class="mhead">
				<IconButton size="sm" label={t('shell.remote.back')} title={t('shell.remote.back')} onclick={() => (page = 'main')}>
					<CaretLeftIcon size={14} />
				</IconButton>
				<span class="mtitle">{t('chat.routeTitle', { model: routeName })}</span>
			</div>
			<div class="list" role="listbox" aria-label={t('chat.routeTitle', { model: routeName })}>
				{#if routeRow.groupsPage}
					{@const row = routeRow}
					<button class="pop-row" role="option" aria-selected={!pinned} onclick={() => pickGroup(row, '')}>
						<span class="pop-txt">
							<span class="pop-label">{t('chat.groupAuto')}</span>
							<span class="pop-desc">{t('chat.groupAutoDesc')}</span>
						</span>
						<span class="pop-check" class:off={!!pinned}><CheckIcon size={16} /></span>
					</button>
					{#each modelGroups as g (g.id)}
						{@const desc = [billing(g), g.description].filter(Boolean).join(' · ')}
						<button class="pop-row" role="option" aria-selected={pinned === g.id} onclick={() => pickGroup(row, g.id)}>
							<span class="pop-txt">
								<span class="pop-label">{g.name}</span>
								{#if desc}<span class="pop-desc" title={desc}>{desc}</span>{/if}
							</span>
							<span class="routes-n">{mult(g.rate_multiplier)}</span>
							<span class="pop-check" class:off={pinned !== g.id}><CheckIcon size={16} /></span>
						</button>
					{/each}
				{/if}
				{#each routeRow.choices ?? [] as c (c.id)}
					<button class="pop-row" role="option" aria-selected={c.active} onclick={() => onSelect(c.command)}>
						<span class="pop-txt">
							<span class="pop-label">{c.label}</span>
							{#if c.detail}<span class="pop-desc" title={c.detail}>{c.detail}</span>{/if}
						</span>
						<span class="pop-check" class:off={!c.active}><CheckIcon size={16} /></span>
					</button>
				{/each}
			</div>
			<p class="routes-note">{routeRow.groupsPage ? t('chat.groupRouteNote') : t('chat.routeNote')}</p>
		</section>
	{/if}
</div>
{/if}

<style>
	.mm-backdrop {
		position: fixed;
		inset: 0;
		z-index: 20;
		border: none;
		background: none;
		cursor: default;
	}
	/* Fixed to the viewport: tiles clip their content, so an anchored child
	   would be cut at split boundaries. */
	.mm {
		position: fixed;
		z-index: 21;
		display: flex;
		flex-direction: column;
		/* Single unified minimalist popover; no second modal jump. */
		width: min(412px, calc(100vw - 24px));
		max-height: min(74vh, 520px);
		/* Inner .list scrolls cleanly while the footer stays pinned and visible. */
		overflow: hidden;
		overscroll-behavior: contain;
		/* It sits in the composer's bar, which keeps its own row on one line. */
		white-space: normal;
		gap: 0;
		padding: 6px;
		transform-origin: bottom right;
		animation: pop-in var(--t-pop) var(--ease-enter);
	}
	.mm.below {
		transform-origin: top right;
	}
	.current {
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		min-height: 0;
	}
	/* GroupPicker renders its own section, hence :global. */
	.mm > :global(section + section) {
		margin-top: 4px;
		padding-top: 5px;
		border-top: 1px solid var(--hairline);
	}
	.routes-n {
		flex-shrink: 0;
		color: var(--dim2);
		font-size: var(--fs-xs);
	}
	.routes .pop-label {
		font-weight: 600;
	}
	.routes-note {
		margin: 4px 8px 2px;
		color: var(--dim2);
		font-size: var(--fs-xs);
		line-height: 1.5;
	}
	.egg-head {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		padding: 4px 8px 4px;
		font-size: var(--fs-xs);
		color: var(--dim);
	}
	.egg-left {
		font-family: var(--font-mono);
		font-variant-numeric: tabular-nums;
	}
	.egg .pop-row.sel {
		background: var(--surface2);
	}
	.egg .pop-row:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.mhead {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0 2px 6px;
	}
	.mtitle {
		color: var(--dim);
		font-size: var(--fs-sm);
		font-weight: 500;
	}
	.acp-card {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		border-radius: var(--r-md);
		background: var(--surface);
		border: 1px solid var(--hairline);
	}
	.acp-ico {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		border-radius: var(--r-sm);
		background: var(--surface2);
	}
	.acp-txt {
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-width: 0;
	}
	.acp-name {
		color: var(--text);
		font-size: var(--fs-sm);
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.acp-sub {
		color: var(--dim2);
		font-size: var(--fs-2xs);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.options {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 2px 8px;
	}
	.opt {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 32px;
	}
	.olabel {
		min-width: 0;
		overflow: hidden;
		color: var(--dim);
		font-size: var(--fs-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.osel {
		width: 180px;
	}
	.models {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.list {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-height: 0;
		overflow-y: auto;
	}
	/* Keep the check's column so names and context line up on every row. */
	.pop-check.off {
		visibility: hidden;
	}
	/* The check lands on a newly picked model. */
	.pop-check:not(.off) :global(svg) {
		animation: pop-in var(--t-pop) var(--ease-enter);
	}
</style>
