<script lang="ts">
	// Ultra-compact tabbed engine & provider switcher anchored to the
	// composer's [Engine / Provider ▾] button. Shows ONE category at a time
	// (Native | ACP | Custom) and opens cleanly BELOW the footer bar whenever
	// space permits (>= 210px, e.g. centered empty chat), so it never covers
	// the composer input box or conversation context above.
	import { tick } from 'svelte';
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
	import BackendIcon from '$lib/BackendIcon.svelte';
	import Vendor from '$lib/Vendor.svelte';
	import { overBrowser } from '$lib/browser.svelte';
	import { popOut } from '$lib/ui/motion';
	import { BACKEND_LABELS, type BackendId } from '$lib/backends';
	import { isGateway } from '$lib/models/catalog';
	import type { AcpAgent } from '$lib/protocol';
	import type { AcpBuiltin } from '$lib/acpBuiltins.svelte';
	import { builtinNote } from '$lib/acpBuiltins.svelte';
	import type { ChatState } from '$lib/chat.svelte';
	import { t } from '$lib/i18n';

	type AgentChip =
		| { kind: 'builtin'; agent: AcpBuiltin }
		| { kind: 'registered'; agent: AcpAgent };

	type ProviderItem = { id: string; name?: string; models: { name: string }[] };
	type AgentTab = 'native' | 'acp' | 'custom';

	let {
		chat,
		backendLocked = false,
		shownNative,
		chips,
		probe,
		customProviders = [],
		gatewayProvider = null,
		switching = false,
		anchor,
		onClose,
		onPickNative,
		onPickAcp,
		onPickBuiltin,
		onPickProvider,
		onContinueOnLynShen
	}: {
		chat: ChatState;
		backendLocked?: boolean;
		shownNative: BackendId[];
		chips: { ready: AgentChip[]; unavailable: AcpBuiltin[] };
		probe: Partial<Record<BackendId, { found: boolean; usable: boolean; version: string }>>;
		customProviders?: ProviderItem[];
		gatewayProvider?: ProviderItem | null;
		switching?: boolean;
		anchor?: HTMLElement;
		onClose: () => void;
		onPickNative: (id: BackendId) => void | Promise<void>;
		onPickAcp: (agent: AcpAgent) => void | Promise<void>;
		onPickBuiltin: (agent: AcpBuiltin) => void | Promise<void>;
		onPickProvider?: (id: string) => void | Promise<void>;
		onContinueOnLynShen?: () => void;
	} = $props();

	let popEl = $state<HTMLDivElement>();
	let placement = $state<'above' | 'below' | null>(null);
	let popTop = $state<number | null>(null);
	let popBottom = $state<number | null>(null);
	let popLeft = $state(0);
	let popMaxHeight = $state(256);
	let showUnavailable = $state(false);
	let providerQuery = $state('');
	let selectedTab = $state<AgentTab | null>(null);

	const isLynShenGatewayActive = $derived(
		chat.backendId === 'lynshen' && (!chat.provider || isGateway(chat.provider))
	);
	const isCustomActive = $derived(
		chat.backendId === 'lynshen' && !!chat.provider && !isGateway(chat.provider)
	);
	const isAcpActive = $derived(chat.backendId === 'acp');
	const isNativeActive = $derived(!isCustomActive && !isAcpActive);
	const canSwitchCustomLocked = $derived(
		backendLocked && chat.backendId === 'lynshen' && customProviders.length > 0 && !!onPickProvider
	);

	const nativeList = $derived(
		canSwitchCustomLocked ? (gatewayProvider ? (['lynshen'] as BackendId[]) : []) : shownNative
	);
	const hasNative = $derived(nativeList.length > 0);
	const hasAcp = $derived(!canSwitchCustomLocked && (chips.ready.length > 0 || chips.unavailable.length > 0));
	const hasCustom = $derived(customProviders.length > 0 && !!onPickProvider);
	const tabCount = $derived((hasNative ? 1 : 0) + (hasAcp ? 1 : 0) + (hasCustom ? 1 : 0));

	const defaultTab = $derived<AgentTab>(
		isCustomActive && hasCustom ? 'custom' : isAcpActive && hasAcp ? 'acp' : hasNative ? 'native' : hasAcp ? 'acp' : 'custom'
	);
	const activeTab = $derived<AgentTab>(selectedTab ?? defaultTab);

	const showProviderSearch = $derived(customProviders.length >= 5);
	const filteredProviders = $derived.by(() => {
		const q = providerQuery.trim().toLowerCase();
		const matched = q
			? customProviders.filter((pv) => `${pv.name || ''} ${pv.id}`.toLowerCase().includes(q))
			: customProviders;
		const activeId = chat.backendId === 'lynshen' ? chat.provider : '';
		return [...matched].sort((a, b) => (a.id === activeId ? -1 : b.id === activeId ? 1 : 0));
	});

	function position() {
		if (!anchor || !popEl) return;
		const r = anchor.getBoundingClientRect();
		const margin = 12;
		const spaceAbove = Math.max(0, r.top - margin - 8);
		const spaceBelow = Math.max(0, window.innerHeight - r.bottom - margin - 6);
		if (placement === null) {
			placement = spaceBelow >= 210 ? 'below' : 'above';
		}
		const avail = placement === 'below' ? spaceBelow : spaceAbove;
		popMaxHeight = Math.min(256, Math.max(140, Math.floor(avail)));
		popLeft = Math.min(Math.max(r.left, margin), window.innerWidth - popEl.offsetWidth - margin);
		if (placement === 'below') {
			popTop = Math.round(r.bottom + 6);
			popBottom = null;
		} else {
			popBottom = Math.round(window.innerHeight - r.top + 8);
			popTop = null;
		}
	}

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

	const agentTitle = (id: BackendId) => {
		const p = probe[id];
		if (!p) return BACKEND_LABELS[id];
		if (!p.found) return `${BACKEND_LABELS[id]} · ${t('shell.backend.notFound')}`;
		return p.version ? `${BACKEND_LABELS[id]} · ${p.version}` : BACKEND_LABELS[id];
	};
	const builtinTitle = (a: AcpBuiltin) => {
		const note = builtinNote(a);
		return [a.name, a.status === 'ready' ? a.version : '', note].filter(Boolean).join(' · ');
	};
</script>

<button class="am-backdrop" aria-label={t('common.close')} tabindex="-1" onclick={onClose}></button>
<div
	use:overBrowser
	class="pop am"
	class:below={placement === 'below'}
	role="menu"
	out:popOut|global
	aria-label={t('chat.switchBackend')}
	bind:this={popEl}
	style:left="{popLeft}px"
	style:top={popTop !== null ? `${popTop}px` : undefined}
	style:bottom={popBottom !== null ? `${popBottom}px` : undefined}
	style:max-height="{popMaxHeight}px"
>
	{#if backendLocked && !canSwitchCustomLocked}
		{#if onContinueOnLynShen}
			<button
				type="button"
				class="am-row"
				role="menuitem"
				onclick={() => {
					onClose();
					onContinueOnLynShen();
				}}
				title={t('chat.continueOnLynShenHint')}
			>
				<span class="am-ico"><BackendIcon backend="lynshen" size={15} /></span>
				<span class="am-name">{t('chat.continueOnLynShen')}</span>
			</button>
		{/if}
	{:else}
		{#if tabCount > 1}
			<div class="am-tabs" role="tablist" aria-label={t('chat.switchBackend')}>
				{#if hasNative}
					<button
						type="button"
						role="tab"
						class="am-tab"
						class:on={activeTab === 'native'}
						aria-selected={activeTab === 'native'}
						onclick={() => (selectedTab = 'native')}
					>
						<span>{t('models.tabNative')}</span>
						{#if isNativeActive && activeTab !== 'native'}<span class="am-dot" aria-hidden="true"></span>{/if}
					</button>
				{/if}
				{#if hasAcp}
					<button
						type="button"
						role="tab"
						class="am-tab"
						class:on={activeTab === 'acp'}
						aria-selected={activeTab === 'acp'}
						onclick={() => (selectedTab = 'acp')}
					>
						<span>{t('models.tabAcp')}</span>
						{#if isAcpActive && activeTab !== 'acp'}<span class="am-dot" aria-hidden="true"></span>{/if}
					</button>
				{/if}
				{#if hasCustom}
					<button
						type="button"
						role="tab"
						class="am-tab"
						class:on={activeTab === 'custom'}
						aria-selected={activeTab === 'custom'}
						onclick={() => (selectedTab = 'custom')}
					>
						<span>{t('models.tabCustom')}</span>
						<span class="am-tcnt">{customProviders.length}</span>
						{#if isCustomActive && activeTab !== 'custom'}<span class="am-dot" aria-hidden="true"></span>{/if}
					</button>
				{/if}
			</div>
		{/if}

		{#if activeTab === 'native' && hasNative}
			<section class="am-group" role="group" aria-label={t('models.sectionNative')}>
				{#each nativeList as id (id)}
					{@const on = id === 'lynshen' ? isLynShenGatewayActive : chat.backendId === id}
					<button
						type="button"
						class="am-row"
						class:on
						role="menuitemradio"
						aria-checked={on}
						disabled={switching}
						title={agentTitle(id)}
						onclick={() => void onPickNative(id)}
					>
						<span class="am-ico"><BackendIcon backend={id} size={15} /></span>
						<span class="am-name">{BACKEND_LABELS[id]}</span>
						{#if probe[id]?.version}<span class="am-ver">{probe[id].version}</span>{/if}
						<span class="am-chk" class:off={!on}><CheckIcon size={14} /></span>
					</button>
				{/each}
			</section>
		{:else if activeTab === 'acp' && hasAcp}
			<section class="am-group" role="group" aria-label={t('models.sectionAcp')}>
				{#each chips.ready as c (`${c.kind}:${c.agent.id}`)}
					{#if c.kind === 'builtin'}
						{@const agent = c.agent}
						{@const on = chat.backendId === 'acp' && chat.acpAgentId === agent.id}
						<button
							type="button"
							class="am-row"
							class:on
							role="menuitemradio"
							aria-checked={on}
							disabled={switching}
							title={builtinTitle(agent)}
							data-builtin={agent.id}
							onclick={() => void onPickBuiltin(agent)}
						>
							<span class="am-ico"><BackendIcon backend="acp" agent={agent.id} size={15} /></span>
							<span class="am-name">{agent.name}</span>
							{#if agent.version}<span class="am-ver">{agent.version}</span>{/if}
							<span class="am-chk" class:off={!on}><CheckIcon size={14} /></span>
						</button>
					{:else}
						{@const agent = c.agent}
						{@const on = chat.backendId === 'acp' && chat.acpAgentId === agent.id}
						<button
							type="button"
							class="am-row"
							class:on
							role="menuitemradio"
							aria-checked={on}
							disabled={switching}
							title={agent.name}
							onclick={() => void onPickAcp(agent)}
						>
							<span class="am-ico"><BackendIcon backend="acp" agent={agent.id} size={15} /></span>
							<span class="am-name">{agent.name}</span>
							<span class="am-chk" class:off={!on}><CheckIcon size={14} /></span>
						</button>
					{/if}
				{/each}
				{#if chips.unavailable.length}
					<button
						type="button"
						class="am-toggle"
						aria-expanded={showUnavailable}
						onclick={() => (showUnavailable = !showUnavailable)}
					>
						+{t('models.unavailableAgents', { n: chips.unavailable.length })}
					</button>
					{#if showUnavailable}
						{#each chips.unavailable as agent (agent.id)}
							<button type="button" class="am-row miss" disabled title={builtinTitle(agent)} data-builtin={agent.id}>
								<span class="am-ico"><BackendIcon backend="acp" agent={agent.id} size={15} /></span>
								<span class="am-name">{agent.name}</span>
							</button>
						{/each}
					{/if}
				{/if}
			</section>
		{:else if activeTab === 'custom' && hasCustom}
			<section class="am-group am-pv" role="group" aria-label={t('models.sectionCustomProviders')}>
				{#if showProviderSearch}
					<label class="am-search">
						<MagnifyingGlassIcon size={12} />
						<input
							bind:value={providerQuery}
							placeholder={t('models.searchProviders')}
							aria-label={t('models.searchProviders')}
							spellcheck="false"
							autocomplete="off"
						/>
					</label>
				{/if}
				<div class="am-pv-list">
					{#each filteredProviders as pv (pv.id)}
						{@const on = chat.backendId === 'lynshen' && chat.provider === pv.id}
						<button
							type="button"
							class="am-row"
							class:on
							role="menuitemradio"
							aria-checked={on}
							disabled={switching}
							title={pv.name || pv.id}
							onclick={() => void onPickProvider?.(pv.id)}
						>
							<span class="am-ico"><Vendor model={pv.models[0]?.name || pv.id} size={15} /></span>
							<span class="am-name">{pv.name || pv.id}</span>
							<span class="am-ver">{pv.models.length}</span>
							<span class="am-chk" class:off={!on}><CheckIcon size={14} /></span>
						</button>
					{:else}
						<div class="am-empty">{t('models.noMatchingProvider')}</div>
					{/each}
				</div>
			</section>
		{/if}
	{/if}
</div>

<style>
	.am-backdrop {
		position: fixed;
		inset: 0;
		z-index: 20;
		border: none;
		background: none;
		cursor: default;
	}
	.am {
		position: fixed;
		z-index: 21;
		display: flex;
		flex-direction: column;
		width: min(256px, calc(100vw - 24px));
		overflow: hidden;
		white-space: normal;
		padding: 6px;
		gap: 0;
		transform-origin: bottom left;
		animation: pop-in var(--t-pop) var(--ease-enter);
	}
	.am.below {
		transform-origin: top left;
	}
	.am-tabs {
		display: flex;
		flex-shrink: 0;
		align-items: center;
		gap: 2px;
		padding: 2px;
		margin-bottom: 5px;
		border-radius: var(--r-sm);
		background: var(--surface2);
		border: 1px solid var(--hairline);
	}
	.am-tab {
		flex: 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		height: 24px;
		padding: 0 6px;
		border: none;
		border-radius: calc(var(--r-sm) - 2px);
		background: transparent;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-2xs);
		cursor: pointer;
		white-space: nowrap;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.am-tab:hover {
		color: var(--text);
	}
	.am-tab.on {
		background: var(--bg);
		color: var(--text);
		font-weight: 500;
	}
	.am-tcnt {
		color: var(--dim2);
		font-size: 10px;
		font-variant-numeric: tabular-nums;
	}
	.am-dot {
		width: 4px;
		height: 4px;
		border-radius: var(--r-full);
		background: var(--ok);
		flex-shrink: 0;
	}
	.am-group {
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.am-pv {
		overflow: hidden;
	}
	.am-search {
		flex-shrink: 0;
		display: flex;
		align-items: center;
		gap: 6px;
		height: 28px;
		margin: 0 2px 4px;
		padding: 0 8px;
		border-radius: var(--r-sm);
		background: var(--surface2);
		color: var(--dim2);
	}
	.am-search input {
		flex: 1;
		min-width: 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-xs);
		outline: none;
	}
	.am-search input::placeholder {
		color: var(--dim2);
	}
	.am-pv-list {
		display: flex;
		flex-direction: column;
		gap: 1px;
		max-height: 140px;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.am-empty {
		padding: 10px;
		color: var(--dim2);
		font-size: var(--fs-xs);
		text-align: center;
	}
	.am-row {
		display: flex;
		flex-shrink: 0;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 34px;
		padding: 0 9px 0 10px;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-sm);
		text-align: left;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.am-row:hover:not(:disabled) {
		background: var(--surface2);
	}
	.am-row.on {
		background: var(--surface2);
		font-weight: 500;
	}
	.am-row:disabled {
		cursor: default;
	}
	.am-row.miss {
		color: var(--dim2);
		opacity: 0.65;
	}
	.am-ico {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
	}
	.am-name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.am-ver {
		flex-shrink: 0;
		color: var(--dim2);
		font-size: var(--fs-2xs);
		font-variant-numeric: tabular-nums;
	}
	.am-chk {
		display: inline-flex;
		flex-shrink: 0;
		width: 14px;
		color: var(--text);
	}
	.am-chk.off {
		visibility: hidden;
	}
	.am-toggle {
		width: fit-content;
		margin: 2px 0 1px 10px;
		padding: 3px 6px;
		border: none;
		border-radius: var(--r-xs);
		background: none;
		color: var(--dim2);
		font: inherit;
		font-size: var(--fs-2xs);
		cursor: pointer;
	}
	.am-toggle:hover {
		background: var(--surface2);
		color: var(--dim);
	}
</style>
