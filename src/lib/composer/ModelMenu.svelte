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
	import { gatewayCatalog } from '$lib/models/catalogStore.svelte';
	import { factsOptions, onTrial, refreshCatalog } from '$lib/models/pickerState.svelte';
	import { pick } from '$lib/models/pick';
	import type { PickItem } from '$lib/models/catalog';
	import { acpAgentsList, checkBackend, type AcpAgent } from '$lib/protocol';
	import { loadBackendSettings, versionLabel } from '$lib/backends/settings';
	import { isOpencodeAgent } from '$lib/backends/acp-agents';
	import { CAPS, NATIVE_BACKEND_IDS, BACKEND_LABELS, type AcpAgentRef, type BackendId } from '$lib/backends';
	import { builtinAgents, builtinNote, builtinRef, confirmNoApprovals, loadBuiltinAgents, type AcpBuiltin } from '$lib/acpBuiltins.svelte';
	import { agentChips } from './agentChips';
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
	// right of the composer); below it when there is no room above.
	let popEl = $state<HTMLDivElement>();
	let popTop = $state(0);
	let popLeft = $state(0);
	function position() {
		if (!anchor || !popEl) return;
		const r = anchor.getBoundingClientRect();
		const margin = 12;
		const top = r.top - popEl.offsetHeight - 8;
		popLeft = Math.min(Math.max(r.right - popEl.offsetWidth, margin), window.innerWidth - popEl.offsetWidth - margin);
		popTop = top >= margin ? top : Math.min(r.bottom + 8, window.innerHeight - popEl.offsetHeight - margin);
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
		return () => ro.disconnect();
	});

	// Agent availability (best-effort) and the registered ACP agents.
	let probe = $state<Partial<Record<BackendId, { found: boolean; usable: boolean; version: string }>>>({});
	let acpAgents = $state<AcpAgent[]>([]);
	onMount(() => {
		if (backendLocked) return;
		const settings = loadBackendSettings();
		for (const id of NATIVE_BACKEND_IDS) {
			checkBackend(id, settings.paths[id])
				.then((s) => (probe[id] = { found: s.found, usable: s.found && s.signed_in !== false, version: versionLabel(s) }))
				.catch(() => {});
		}
		acpAgentsList()
			.then((a) => (acpAgents = a))
			.catch(() => {});
		void loadBuiltinAgents();
	});
	// The daemon's built-in agents (a daemon with `acp_presets`): each one,
	// shown also when it cannot start here (not installed, wrong version) so
	// the user learns it exists; a registered agent running the same program
	// (OpenCode) is then the user's own copy and stays listed.
	const builtins = $derived(builtinAgents.list);
	const builtinTitle = (a: AcpBuiltin) => {
		const note = builtinNote(a);
		return [a.name, a.status === 'ready' ? a.version : '', note].filter(Boolean).join(' · ');
	};
	// Only agents that can run here: Claude Code / Codex show once installed
	// and signed in to an account of their own (the session's own always
	// shows). One agent alone is nothing to switch between, so the section goes.
	const shownNative = $derived(NATIVE_BACKEND_IDS.filter((id) => id === 'lynshen' || id === chat.backendId || probe[id]?.usable));
	// Built-in and registered agents: the ones that start, then the muted
	// rest; one program listed once (agentChips).
	const chips = $derived(agentChips(builtins, acpAgents, chat.backendId === 'acp' ? chat.acpAgentId : undefined));
	const canSwitchAgent = $derived(shownNative.length + chips.ready.length + chips.unavailable.length > 1);
	const allMissing = $derived(chips.unavailable.every((a) => a.status === 'missing'));
	const agentTitle = (id: BackendId) => {
		const p = probe[id];
		if (!p) return BACKEND_LABELS[id];
		if (!p.found) return `${BACKEND_LABELS[id]} · ${t('shell.backend.notFound')}`;
		return p.version ? `${BACKEND_LABELS[id]} · ${p.version}` : BACKEND_LABELS[id];
	};

	// An agent switch tears down and respawns the session's engine — a second
	// click while one is in flight would race it.
	let switching = $state(false);
	async function pickNative(id: BackendId) {
		if (switching || id === chat.backendId) return;
		switching = true;
		try {
			await onBackend?.(id);
			if (CAPS[id].modelPicker) onRefreshModels();
		} finally {
			switching = false;
		}
	}
	async function pickAcp(agent: AcpAgent) {
		if (switching || (chat.backendId === 'acp' && chat.acpAgentId === agent.id)) return;
		switching = true;
		try {
			await onBackend?.('acp', { id: agent.id, name: agent.name, ...(isOpencodeAgent(agent) ? { opencode: true } : {}) });
		} finally {
			switching = false;
		}
	}
	async function pickBuiltin(agent: AcpBuiltin) {
		if (switching || agent.status !== 'ready' || (chat.backendId === 'acp' && chat.acpAgentId === agent.id)) return;
		// An agent that never asks runs in 全自动 only: said, and agreed to.
		if (!agent.approvals && !(await confirmNoApprovals(agent.name))) return;
		switching = true;
		try {
			await onBackend?.('acp', builtinRef(agent));
		} finally {
			switching = false;
		}
	}

	let page = $state<'main' | 'routes'>('main');
	/** The full browser is open, with this query. */
	let browsing = $state<string | null>(null);
	// The rows as the model components list them, described by the gateway
	// catalog where it knows the model (read again when older than a minute).
	// A chat picker lists models that chat: image models are set in
	// Settings → 图片生成 (one already in use still shows).
	// On the 赛博鸡蛋 tokens the check is on its group's row, not on the account's model of the same name.
	const items = $derived(
		itemsFromRows(rows, gatewayCatalog.lookup)
			.filter((i) => !i.drawsImages || i.active)
			.map((i) => (eggModel && i.active ? { ...i, active: false } : i))
	);
	const facts = $derived(factsOptions());
	const trial = $derived(onTrial());
	onMount(refreshCatalog);
	const rowOf = (item: PickItem) => rows.find((r) => r.command === item.value);
	function pickItem(item: PickItem) {
		void pick(item, (picked) => {
			const row = rowOf(picked);
			// A row with routes picks its chosen one; its page offers the others.
			onSelect(row?.command ?? picked.value);
		});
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
	const modelName = $derived(rows.find(row => row.active)?.label || stripGroupSuffix(chat.modelLabel || '') || chat.model || BACKEND_LABELS[chat.backendId]);
</script>

{#if browsing !== null}
	<ModelBrowser
		{items}
		{trial}
		{facts}
		query={browsing}
		onPick={pickItem}
		onRoutes={routesOf}
		{onClose}
		manage={chat.backendId === 'lynshen'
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
<div use:overBrowser class="pop mm" role="dialog" out:popOut|global aria-label={t('chat.switchModel')} bind:this={popEl} style:left="{popLeft}px" style:top="{popTop}px">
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
			{#if canPickModel}
				<QuickSwitcher {items} {trial} {facts} onPick={pickItem} onBrowse={(q) => (browsing = q)} onRoutes={routesOf} />
			{:else}
				<div class="pop-row static">
					<span class="pop-ico"><BackendIcon backend={chat.backendId} agent={chat.acpAgentId} size={15} /></span>
					<span class="pop-txt"><span class="pop-label">{modelName}</span></span>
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

		{#if backendLocked && onContinueOnLynShen}
			<section class="carry" role="group" aria-label={t('chat.continueOnLynShen')}>
				<button class="agent" onclick={() => (onClose(), onContinueOnLynShen())} title={t('chat.continueOnLynShenHint')}>
					<BackendIcon backend="lynshen" size={15} /><span>{t('chat.continueOnLynShen')}</span>
				</button>
			</section>
		{/if}
		{#if !backendLocked && canSwitchAgent}
			<section class="agents" role="group" aria-label={t('chat.switchBackend')}>
				{#each shownNative as id (id)}
					<button
						class="agent"
						class:on={chat.backendId === id}
						disabled={switching}
						title={agentTitle(id)}
						onclick={() => pickNative(id)}
					>
						<BackendIcon backend={id} size={15} /><span class="aname">{BACKEND_LABELS[id]}</span>
					</button>
				{/each}
				{#each chips.ready as c (`${c.kind}:${c.agent.id}`)}
					{#if c.kind === 'builtin'}
						{@const agent = c.agent}
						<button
							class="agent"
							class:on={chat.backendId === 'acp' && chat.acpAgentId === agent.id}
							disabled={switching}
							title={builtinTitle(agent)}
							data-builtin={agent.id}
							onclick={() => pickBuiltin(agent)}
						>
							<BackendIcon backend="acp" agent={agent.id} size={15} /><span class="aname">{agent.name}</span>
						</button>
					{:else}
						{@const agent = c.agent}
						<button
							class="agent"
							class:on={chat.backendId === 'acp' && chat.acpAgentId === agent.id}
							disabled={switching}
							title={agent.name}
							onclick={() => pickAcp(agent)}
						>
							<BackendIcon backend="acp" size={15} /><span class="aname">{agent.name}</span>
						</button>
					{/if}
				{/each}
				{#if chips.unavailable.length}
					<div class="agroup">{allMissing ? t('settings.acp.notInstalled') : t('chat.agentsUnavailable')}</div>
					{#each chips.unavailable as agent (agent.id)}
						<button class="agent miss" disabled title={builtinTitle(agent)} data-builtin={agent.id}>
							<BackendIcon backend="acp" agent={agent.id} size={15} /><span class="aname">{agent.name}</span>
						</button>
					{/each}
				{/if}
			</section>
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
		/* Wide enough for most names on one line; a longer one wraps. */
		width: min(380px, calc(100vw - 24px));
		max-height: min(72vh, 620px);
		/* Taller than that (switches, providers): the menu scrolls rather than
		   running over the composer. */
		overflow-y: auto;
		overscroll-behavior: contain;
		/* It sits in the composer's bar, which keeps its own row on one line. */
		white-space: normal;
		gap: 0;
		padding: 6px;
		transform-origin: bottom right;
		animation: pop-in var(--t-pop) var(--ease-enter);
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
	.current .pop-row {
		font-weight: 500;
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
	.pop-row.static {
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
	.carry {
		display: flex;
		padding: 2px;
		border-top: 1px solid var(--hairline);
	}
	/* One grid of same-width chips: the agents that start, then the ones
	   that cannot under a quiet label. */
	.agents {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
		gap: 4px;
		padding: 2px;
	}
	.agent {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		min-height: 32px;
		padding: 0 8px;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		white-space: nowrap;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.agent :global(svg) {
		flex-shrink: 0;
	}
	.aname {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.agent:hover:not(:disabled) {
		background: var(--surface2);
		color: var(--text);
	}
	.agent.on {
		background: var(--surface2);
		color: var(--text);
		font-weight: 500;
	}
	.agent:disabled {
		cursor: default;
	}
	.agent.miss {
		color: var(--dim2);
		opacity: 0.7;
	}
	.agroup {
		grid-column: 1 / -1;
		padding: 6px 8px 0;
		color: var(--dim2);
		font-size: var(--fs-2xs);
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
