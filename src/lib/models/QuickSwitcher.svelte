<script lang="ts" module>
	/** A row that is not a model: "跟随主模型", "自动选择". */
	export interface PickExtra {
		value: string;
		label: string;
		active: boolean;
	}

	/** Optional 赛博鸡蛋 tab shown inside the unified model switcher. */
	export interface EggPickerData {
		label: string;
		remaining: string;
		desc: string;
		blocked: string;
		models: string[];
		activeModel: string | null;
		onPick: (model: string) => void;
	}
</script>

<script lang="ts">
	// Unified minimalist model selector: one compact anchored popover with
	// in-place search, a single channel filter trigger, 2-3 calm tabs
	// (常用 / 套餐内 / 全部), and ultra-clean 34px single-line rows.
	// Multi-channel rows show one quiet channel trigger (e.g. `官方直连 ▾`);
	// clicking it expands only that row's channels inline.
	import { onMount, tick } from 'svelte';
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
	import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
	import PushPinIcon from 'phosphor-svelte/lib/PushPinIcon';
	import EggIcon from 'phosphor-svelte/lib/EggIcon';
	import SquaresFourIcon from 'phosphor-svelte/lib/SquaresFourIcon';
	import CaretRightIcon from 'phosphor-svelte/lib/CaretRightIcon';
	import Vendor from '$lib/Vendor.svelte';
	import { getLocale, t } from '$lib/i18n';
	import { nextRow, scrollToShow } from '$lib/ui/menuFit';
	import { vendorLabel, type PickItem } from './catalog';
	import { factsOf, outsidePlan, shortFactsOf, tipOf, type FactsOptions } from './facts';
	import ModelLine from './ModelLine.svelte';
	import { listKey, ownsKey } from './keys';
	import { modelPicks } from './picks.svelte';
	import { browseLines, browseSections, quickList, searchSections, type BrowseLine, type QuickSection } from './rank';

	type TabId = 'common' | 'plan' | 'all' | 'egg';

	let {
		items,
		extras = [],
		trial = false,
		facts,
		limit = 8,
		autofocus = true,
		unified = false,
		egg,
		onPick,
		onPickRoute,
		onExtra,
		onBrowse,
		onRoutes,
		manage
	}: {
		items: PickItem[];
		extras?: PickExtra[];
		trial?: boolean;
		facts: FactsOptions;
		limit?: number;
		autofocus?: boolean;
		/** Single-popover mode (used by ModelMenu): search, tabs, and channel switching stay inline. */
		unified?: boolean;
		/** Optional 赛博鸡蛋 tab kept inline with the model tabs instead of pinning above the list. */
		egg?: EggPickerData;
		onPick: (item: PickItem) => void;
		onPickRoute?: (item: PickItem, command: string) => void;
		onExtra?: (value: string) => void;
		/** Opens the full browser (used by ModelPicker in Settings). */
		onBrowse?: (query: string) => void;
		onRoutes?: (item: PickItem) => void;
		manage?: { label: string; onClick: () => void };
	} = $props();

	const uid = `qs-${Math.random().toString(36).slice(2, 8)}`;
	const locale = $derived(getLocale());

	// --- Source (channel / provider) filter & inline row expand (unified mode) ---
	type SourceFilter = { kind: 'channel' | 'provider'; label: string };
	let selectedSource = $state<SourceFilter | null>(null);
	let sourceMenuOpen = $state(false);
	let sourceWrapEl = $state<HTMLDivElement>();
	let expandedKey = $state<string | null>(null);

	function onDocClick(e: MouseEvent) {
		if (!sourceMenuOpen || !sourceWrapEl) return;
		if (!sourceWrapEl.contains(e.target as Node)) sourceMenuOpen = false;
	}
	function onSourceKey(e: KeyboardEvent) {
		if (sourceMenuOpen && e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			sourceMenuOpen = false;
		}
	}
	$effect(() => {
		if (!sourceMenuOpen) return;
		document.addEventListener('mousedown', onDocClick);
		window.addEventListener('keydown', onSourceKey, true);
		return () => {
			document.removeEventListener('mousedown', onDocClick);
			window.removeEventListener('keydown', onSourceKey, true);
		};
	});
	let tab = $state<TabId>('common');
	let eggSynced = false;
	$effect(() => {
		if (!egg && tab === 'egg') {
			tab = 'common';
			return;
		}
		if (!eggSynced && egg) {
			eggSynced = true;
			if (egg.activeModel) tab = 'egg';
		}
	});
	let openFamilies = $state<Set<string>>(new Set());

	const hasPlanTab = $derived(facts.bucket !== 'balance' && items.some((i) => i.inPlan));
	const channelList = $derived.by(() => {
		const map = new Map<string, number>();
		for (const item of items) {
			if (!item.routeChoices?.length) continue;
			const seen = new Set<string>();
			for (const c of item.routeChoices) {
				if (seen.has(c.label)) continue;
				seen.add(c.label);
				map.set(c.label, (map.get(c.label) ?? 0) + 1);
			}
		}
		return [...map.entries()]
			.map(([label, count]) => ({ label, count }))
			.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
	});
	const providerList = $derived.by(() => {
		const map = new Map<string, number>();
		for (const item of items) {
			if (!item.providerName) continue;
			map.set(item.providerName, (map.get(item.providerName) ?? 0) + 1);
		}
		return [...map.entries()]
			.map(([label, count]) => ({ label, count }))
			.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
	});
	const hasProviders = $derived(providerList.length > 1);
	const hasSources = $derived(channelList.length > 0 || hasProviders);
	const showSearch = $derived(!unified || items.length > 6 || hasSources);

	const sourceFiltered = $derived.by(() => {
		if (!selectedSource) return items;
		if (selectedSource.kind === 'channel') {
			return items.filter((i) => i.routeChoices?.some((c) => c.label === selectedSource!.label));
		}
		return items.filter((i) => i.providerName === selectedSource!.label);
	});
	const allSourceLabel = $derived(hasProviders ? t('models.allSources') : t('models.allChannels'));

	// --- Search & keyboard ---
	let input = $state<HTMLInputElement>();
	let typed = $state('');
	let composing = false;
	let leaving = false;
	let query = $state('');
	const showTabs = $derived(unified && !query.trim() && (items.length > 8 || hasPlanTab || !!egg));

	// Legacy compact QuickSwitcher mode (for Settings ModelPicker).
	const rows = $derived(
		quickList(items, {
			favorites: modelPicks.favorites,
			recent: modelPicks.recent,
			trial,
			balance: facts.bucket === 'balance',
			limit
		})
	);

	// Unified mode lines.
	const tabPool = $derived.by(() => {
		const q = query.trim();
		if (q) return searchSections(sourceFiltered, q);
		if (!showTabs) {
			return [
				{
					vendor: 'flat',
					families: sourceFiltered.map((item) => ({ key: item.key, shown: [item], more: [] }))
				}
			];
		}
		if (tab === 'plan') {
			return browseSections(sourceFiltered.filter((i) => i.inPlan && !i.drawsImages), { trial });
		}
		if (tab === 'all') {
			return browseSections(sourceFiltered, { trial });
		}
		const commonRows = quickList(sourceFiltered, {
			favorites: modelPicks.favorites,
			recent: modelPicks.recent,
			trial,
			balance: facts.bucket === 'balance',
			limit: selectedSource ? 20 : 8
		});
		return [
			{
				vendor: 'common',
				families: commonRows.map((r) => ({ key: r.item.key, shown: [r.item], more: [] }))
			}
		];
	});

	const showVendorHeads = $derived(unified && !query.trim() && showTabs && (tab === 'all' || tab === 'plan'));
	const unifiedLines = $derived(browseLines(tabPool, openFamilies));

	type Stop =
		| { kind: 'extra'; extra: PickExtra }
		| { kind: 'model'; item: PickItem; section?: QuickSection; folded?: boolean }
		| { kind: 'more'; family: Extract<BrowseLine, { kind: 'more' }>['family']; open: boolean }
		| { kind: 'all' };

	const stops = $derived<Stop[]>(
		unified
			? [
					...extras.map((extra) => ({ kind: 'extra' as const, extra })),
					...unifiedLines
						.filter((l): l is BrowseLine & { kind: 'model' | 'more' } => l.kind !== 'vendor')
						.map((l) =>
							l.kind === 'model'
								? { kind: 'model' as const, item: l.item, folded: l.folded }
								: { kind: 'more' as const, family: l.family, open: l.open }
						)
				]
			: [
					...extras.map((extra) => ({ kind: 'extra' as const, extra })),
					...rows.map((r) => ({ kind: 'model' as const, item: r.item, section: r.section })),
					{ kind: 'all' as const }
				]
	);

	let sel = $state(0);
	let moved = false;
	$effect(() => {
		const at = stops.findIndex((s) => (s.kind === 'extra' ? s.extra.active : s.kind === 'model' && s.item.active));
		if (!moved) sel = at >= 0 ? at : 0;
	});
	function select(i: number) {
		moved = true;
		sel = i;
	}
	function pin(key: string) {
		modelPicks.toggleFavorite(key);
		moved = true;
		tick().then(() => {
			const at = stops.findIndex((s) => s.kind === 'model' && s.item.key === key);
			if (at >= 0) sel = at;
		});
	}
	function toggleFamily(key: string) {
		const next = new Set(openFamilies);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		openFamilies = next;
	}
	const idOf = (i: number) => `${uid}-${i}`;
	let listEl = $state<HTMLDivElement>();
	$effect(() => {
		const el = document.getElementById(idOf(sel));
		if (!el || !listEl) return;
		const top = el.getBoundingClientRect().top - listEl.getBoundingClientRect().top + listEl.scrollTop;
		listEl.scrollTop = scrollToShow(listEl.scrollTop, listEl.clientHeight, top, el.offsetHeight, 4);
	});

	onMount(() => {
		if (autofocus) tick().then(() => input?.focus({ preventScroll: true }));
	});
	function browse(q = '') {
		if (!onBrowse || leaving) return;
		leaving = true;
		onBrowse(q);
	}
	function onInput(e: Event) {
		if (composing || (e as InputEvent).isComposing) return;
		if (unified) {
			query = typed;
			moved = false;
			sel = 0;
			return;
		}
		if (typed.trim()) browse(typed);
	}
	function pickModel(item: PickItem) {
		if (selectedSource?.kind === 'channel' && onPickRoute && item.routeChoices) {
			const choice = item.routeChoices.find((c) => c.label === selectedSource!.label);
			if (choice) {
				onPickRoute(item, choice.command);
				return;
			}
		}
		onPick(item);
	}
	function act(stop: Stop | undefined) {
		if (!stop) return;
		if (stop.kind === 'extra') onExtra?.(stop.extra.value);
		else if (stop.kind === 'model') pickModel(stop.item);
		else if (stop.kind === 'more') toggleFamily(stop.family.key);
		else browse();
	}
	function onKey(e: KeyboardEvent) {
		if (ownsKey(e)) e.stopPropagation();
		const key = listKey(e);
		if (!key) return;
		if (key === 'pin') {
			const stop = stops[sel];
			if (stop?.kind === 'model') {
				e.preventDefault();
				pin(stop.item.key);
			}
			return;
		}
		if (key === 'pick') {
			e.preventDefault();
			act(stops[sel]);
			return;
		}
		if (!unified && key === 'open' && stops[sel]?.kind === 'all' && !typed) {
			e.preventDefault();
			browse();
			return;
		}
		const move = key === 'up' ? 'ArrowUp' : key === 'down' ? 'ArrowDown' : key === 'pageUp' ? 'Home' : key === 'pageDown' ? 'End' : '';
		const next = move ? nextRow(move, sel, stops.length) : null;
		if (next !== null) {
			e.preventDefault();
			select(next);
		}
	}
	function rowTip(item: PickItem): string {
		const extra = factsOf(item, facts).join(' · ');
		return [item.name, extra, tipOf(item)].filter(Boolean).join('\n');
	}
	function rightFact(item: PickItem): string {
		return shortFactsOf(item, facts)[0] ?? '';
	}
	const head = (i: number) => {
		const stop = stops[i];
		if (stop?.kind !== 'model' || !stop.section) return '';
		const prev = stops[i - 1];
		return prev?.kind === 'model' && prev.section === stop.section ? '' : t(`models.section.${stop.section}`);
	};
	const count = $derived(items.length);
	const repeated = $derived.by(() => {
		const seen = new Set<string>();
		const twice = new Set<string>();
		for (const r of rows) (seen.has(r.item.name) ? twice : seen).add(r.item.name);
		return twice;
	});
	const activeItem = $derived(items.find((i) => i.active));
	const showFooter = $derived(
		unified &&
			((!!activeItem?.routeChoices && activeItem.routeChoices.length > 1 && !!onPickRoute) ||
				!!manage ||
				items.length > 8)
	);
	const stopIdxByKey = $derived(
		new Map(
			stops.map((s, i) => [s.kind === 'model' ? s.item.key : s.kind === 'more' ? `m:${s.family.key}` : s.kind === 'extra' ? `x:${s.extra.value}` : 'all', i])
		)
	);
</script>

<div class="qs" class:unified>
	{#if showSearch}
		<div class="search-bar">
			<label class="search">
				<MagnifyingGlassIcon size={14} />
				<input
					bind:this={input}
					bind:value={typed}
					placeholder={t('models.searchAll')}
					aria-label={t('models.searchAll')}
					role="combobox"
					aria-expanded="true"
					aria-controls={`${uid}-list`}
					aria-activedescendant={sel >= 0 ? idOf(sel) : undefined}
					autocomplete="off"
					spellcheck="false"
					oninput={onInput}
					oncompositionstart={() => (composing = true)}
					oncompositionend={() => {
						composing = false;
						if (unified) {
							query = typed;
							moved = false;
							sel = 0;
						} else if (typed.trim()) browse(typed);
					}}
					onkeydown={onKey}
				/>
			</label>
			{#if unified && hasSources}
				<div class="source-wrap" bind:this={sourceWrapEl}>
					<button
						type="button"
						class="ch-trigger"
						class:on={!!selectedSource || sourceMenuOpen}
						aria-haspopup="menu"
						aria-expanded={sourceMenuOpen}
						onclick={() => (sourceMenuOpen = !sourceMenuOpen)}
					>
						<span class="ch-lbl">{selectedSource?.label ?? allSourceLabel}</span>
						<CaretDownIcon size={11} />
					</button>
					{#if sourceMenuOpen}
						<div class="ch-popover" role="menu" aria-label={allSourceLabel}>
							<button
								type="button"
								class="ch-item"
								class:on={selectedSource === null}
								role="menuitemradio"
								aria-checked={selectedSource === null}
								onclick={() => {
									selectedSource = null;
									sourceMenuOpen = false;
									moved = false;
									sel = 0;
								}}
							>
								<span class="ch-item-lbl">{allSourceLabel}</span>
								<span class="ch-item-cnt">{items.length}</span>
								<span class="ch-chk" class:off={selectedSource !== null}><CheckIcon size={13} /></span>
							</button>
							{#if hasProviders}
								<div class="ch-sep"></div>
								<div class="ch-group-lbl">{t('models.sectionProviders')}</div>
								{#each providerList as pv (pv.label)}
									{@const on = selectedSource?.kind === 'provider' && selectedSource.label === pv.label}
									<button
										type="button"
										class="ch-item"
										class:on
										role="menuitemradio"
										aria-checked={on}
										onclick={() => {
											selectedSource = { kind: 'provider', label: pv.label };
											sourceMenuOpen = false;
											expandedKey = null;
											moved = false;
											sel = 0;
										}}
									>
										<span class="ch-item-lbl">{pv.label}</span>
										<span class="ch-item-cnt">{pv.count}</span>
										<span class="ch-chk" class:off={!on}><CheckIcon size={13} /></span>
									</button>
								{/each}
							{/if}
							{#if channelList.length > 0}
								<div class="ch-sep"></div>
								<div class="ch-group-lbl">{t('models.sectionChannels')}</div>
								{#each channelList as ch (ch.label)}
									{@const on = selectedSource?.kind === 'channel' && selectedSource.label === ch.label}
									<button
										type="button"
										class="ch-item"
										class:on
										role="menuitemradio"
										aria-checked={on}
										onclick={() => {
											selectedSource = { kind: 'channel', label: ch.label };
											sourceMenuOpen = false;
											expandedKey = null;
											moved = false;
											sel = 0;
										}}
									>
										<span class="ch-item-lbl">{ch.label}</span>
										<span class="ch-item-cnt">{ch.count}</span>
										<span class="ch-chk" class:off={!on}><CheckIcon size={13} /></span>
									</button>
								{/each}
							{/if}
						</div>
					{/if}
				</div>
			{/if}
		</div>
	{/if}

	{#if showTabs}
		<div class="tabs" role="tablist" aria-label={t('models.choose')}>
			<button type="button" role="tab" class="tab" class:on={tab === 'common'} aria-selected={tab === 'common'} onclick={() => { tab = 'common'; moved = false; sel = 0; }}>
				{t('models.tabCommon')}
			</button>
			{#if hasPlanTab}
				<button type="button" role="tab" class="tab" class:on={tab === 'plan'} aria-selected={tab === 'plan'} onclick={() => { tab = 'plan'; moved = false; sel = 0; }}>
					{t('models.tabPlan')}
				</button>
			{/if}
			<button type="button" role="tab" class="tab" class:on={tab === 'all'} aria-selected={tab === 'all'} onclick={() => { tab = 'all'; moved = false; sel = 0; }}>
				{t('models.tabAll')}
			</button>
			{#if egg}
				<button
					type="button"
					role="tab"
					class="tab tab-egg"
					class:on={tab === 'egg'}
					class:active-egg={!!egg.activeModel}
					aria-selected={tab === 'egg'}
					onclick={() => {
						tab = 'egg';
						moved = false;
						sel = 0;
					}}
				>
					<EggIcon size={12} />
					<span>{egg.label}</span>
					{#if egg.activeModel}<span class="egg-dot" aria-hidden="true"></span>{/if}
				</button>
			{/if}
		</div>
	{/if}

	<div class="lb" role="listbox" id={`${uid}-list`} aria-label={t('models.choose')}>
		<div class="list" bind:this={listEl}>
			{#if unified && !query.trim() && tab === 'egg' && egg}
				<div class="egg-bar">
					<span class="egg-desc">{egg.blocked || egg.desc}</span>
					<span class="egg-left">{egg.remaining}</span>
				</div>
				{#each egg.models as m (m)}
					{@const active = egg.activeModel === m}
					{@const disabled = !!egg.blocked && !active}
					<button
						type="button"
						class="egg-row"
						class:sel={active}
						role="option"
						aria-selected={active}
						{disabled}
						onclick={() => egg.onPick(m)}
					>
						<span class="uico"><EggIcon size={15} /></span>
						<span class="uname">{m}</span>
						{#if disabled}<span class="ufacet muted">{egg.blocked}</span>{/if}
						<span class="uchk" class:off={!active}><CheckIcon size={15} /></span>
					</button>
				{/each}
			{:else if unified}
				{#each unifiedLines as line (line.key)}
					{#if line.kind === 'vendor'}
						{#if showVendorHeads}
							<div class="vhead" role="presentation">
								{line.section.vendor === 'other' ? t('models.vendorOther') : vendorLabel({ vendor: line.section.vendor, vendorName: line.section.vendorName }, locale)}
							</div>
						{/if}
					{:else if line.kind === 'more'}
						{@const i = stopIdxByKey.get(`m:${line.family.key}`) ?? -1}
						<!-- svelte-ignore a11y_click_events_have_key_events -->
						<div class="urow more" class:sel={i === sel} role="option" tabindex="-1" id={idOf(i)} aria-selected="false" onclick={() => toggleFamily(line.family.key)} onmousemove={() => i !== sel && select(i)}>
							<span class="uname muted">{line.open ? t('models.less') : t('models.more', { n: line.family.more.length })}</span>
							<CaretDownIcon size={12} class={line.open ? 'up' : ''} />
						</div>
					{:else}
						{@const item = line.item}
						{@const i = stopIdxByKey.get(item.key) ?? -1}
						{@const multiRoute = !!item.routeChoices && item.routeChoices.length > 1 && selectedSource?.kind !== 'channel' && !!onPickRoute}
						{@const expanded = expandedKey === item.key && multiRoute}
						{@const isDown = item.health === 'down'}
						{@const isDeg = item.health === 'degraded'}
						{@const showProviderTag = hasProviders && !selectedSource && !!item.providerName}
						{@const showNote = !item.routeChoices?.length && !!item.note}
						{@const fact = rightFact(item)}
						<!-- svelte-ignore a11y_click_events_have_key_events -->
						<div
							class="urow"
							class:sel={i === sel}
							class:folded={line.folded}
							class:outside={outsidePlan(item, facts)}
							class:down={isDown}
							role="option"
							tabindex="-1"
							id={idOf(i)}
							aria-selected={item.active}
							title={rowTip(item)}
							onclick={() => pickModel(item)}
							onmousemove={() => i !== sel && select(i)}
						>
							<span class="uico"><Vendor model={item.id} size={15} /></span>
							{#if isDown || isDeg}<span class="dot" class:err={isDown} aria-hidden="true"></span>{/if}
							<span class="uname">{item.name}</span>

							{#if multiRoute}
								<button
									type="button"
									tabindex="-1"
									class="rbtn"
									class:open={expanded}
									title={t('models.sectionChannels')}
									onclick={(e) => {
										e.stopPropagation();
										expandedKey = expanded ? null : item.key;
									}}
								>
									<span>{item.activeRouteLabel}</span>
									<CaretDownIcon size={10} />
								</button>
							{:else if showProviderTag}
								<span class="ufacet muted">{item.providerName}</span>
							{:else if showNote}
								<span class="ufacet muted">{item.note}</span>
							{:else if fact}
								<span class="ufacet" class:err={isDown} class:warn={isDeg}>{fact}</span>
							{/if}

							<button
								type="button"
								tabindex="-1"
								class="upin"
								class:on={modelPicks.isFavorite(item.key)}
								title={modelPicks.isFavorite(item.key) ? t('models.unpin') : t('models.pin')}
								aria-label={modelPicks.isFavorite(item.key) ? t('models.unpin') : t('models.pin')}
								onclick={(e) => {
									e.stopPropagation();
									pin(item.key);
								}}
							>
								<PushPinIcon size={12} weight={modelPicks.isFavorite(item.key) ? 'fill' : 'regular'} />
							</button>
							<span class="uchk" class:off={!item.active}><CheckIcon size={14} /></span>
						</div>
						{#if expanded && item.routeChoices}
							<div class="inline-ch" role="group" aria-label={t('models.sectionChannels')}>
								{#each item.routeChoices as c (c.id)}
									{@const on = c.id === item.activeRouteId}
									<button
										type="button"
										class="ic-pill"
										class:on
										aria-pressed={on}
										title={c.detail ? `${c.label} · ${c.detail}` : c.label}
										onclick={(e) => {
											e.stopPropagation();
											expandedKey = null;
											onPickRoute?.(item, c.command);
										}}
									>
										{#if on}<span class="ic-dot" aria-hidden="true"></span>{/if}{c.label}
									</button>
								{/each}
							</div>
						{/if}
					{/if}
				{/each}
				{#if !stops.length}
					<div class="empty">{query.trim() || selectedSource ? t('models.noMatch') : t('models.empty')}</div>
				{/if}
			{:else}
				{#each stops as stop, i (stop.kind === 'model' ? stop.item.key : stop.kind === 'extra' ? `x:${stop.extra.value}` : 'all')}
					{#if stop.kind === 'extra'}
						<!-- svelte-ignore a11y_click_events_have_key_events -->
						<div class="pop-row" class:sel={i === sel} role="option" tabindex="-1" id={idOf(i)} aria-selected={stop.extra.active} onclick={() => act(stop)} onmousemove={() => i !== sel && select(i)}>
							<span class="pop-txt"><span class="pop-label">{stop.extra.label}</span></span>
							<span class="pop-check" class:off={!stop.extra.active}><CheckIcon size={16} /></span>
						</div>
					{:else if stop.kind === 'model'}
						{@const label = head(i)}
						{#if label}<div class="head" role="presentation">{label}</div>{/if}
						<ModelLine
							item={stop.item}
							id={idOf(i)}
							selected={i === sel}
							pinned={modelPicks.isFavorite(stop.item.key)}
							compact
							withProvider={repeated.has(stop.item.name)}
							{facts}
							onPick={() => act(stop)}
							onPin={(item) => pin(item.key)}
							{onRoutes}
							onHover={() => i !== sel && select(i)}
						/>
					{/if}
				{/each}
				{#if !items.length}<div class="empty" role="presentation">{t('models.empty')}</div>{/if}
			{/if}
		</div>

		{#if unified}
			{#if showFooter}
				<div class="sep" role="presentation"></div>
				<div class="ufoot">
					{#if activeItem?.routeChoices && activeItem.routeChoices.length > 1 && onPickRoute}
						<div class="foot-ch" role="group" aria-label={t('models.currentChannel')}>
							{#each activeItem.routeChoices as c (c.id)}
								<button
									type="button"
									class="fc-btn"
									class:on={c.id === activeItem.activeRouteId}
									aria-pressed={c.id === activeItem.activeRouteId}
									title={c.detail ? `${c.label} · ${c.detail}` : c.label}
									onclick={() => onPickRoute(activeItem, c.command)}
								>
									{c.label}
								</button>
							{/each}
						</div>
					{:else}
						<span class="fcount">{t('models.allCount', { n: count })}</span>
					{/if}
					{#if manage}
						<button type="button" class="fmanage" onclick={manage.onClick}>{manage.label}</button>
					{/if}
				</div>
			{/if}
		{:else}
			<div class="sep" role="presentation"></div>
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<div class="pop-row all" class:sel={sel === stops.length - 1} role="option" tabindex="-1" id={idOf(stops.length - 1)} aria-selected="false" onclick={() => browse()} onmousemove={() => sel !== stops.length - 1 && select(stops.length - 1)}>
				<span class="pop-ico"><SquaresFourIcon size={16} /></span>
				<span class="pop-txt"><span class="pop-label">{t('models.all')}</span></span>
				<span class="pop-hint">{t('models.allCount', { n: count })}</span>
				<span class="pop-ico caret"><CaretRightIcon size={14} /></span>
			</div>
		{/if}
	</div>
</div>

<style>
	.qs {
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		min-height: 0;
	}
	.search-bar {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-shrink: 0;
		margin: 0 0 4px;
	}
	.search {
		display: flex;
		flex: 1;
		min-width: 0;
		align-items: center;
		gap: 7px;
		height: 32px;
		padding: 0 10px;
		border-radius: var(--r-md);
		background: var(--surface2);
		color: var(--dim2);
	}
	.search input {
		flex: 1;
		min-width: 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-sm);
		outline: none;
	}
	.search input::placeholder {
		color: var(--dim2);
	}
	.ch-trigger {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 4px;
		height: 32px;
		max-width: 112px;
		padding: 0 9px;
		border: 1px solid var(--hairline);
		border-radius: var(--r-md);
		background: transparent;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
		white-space: nowrap;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.ch-trigger:hover,
	.ch-trigger.on {
		background: var(--surface2);
		color: var(--text);
	}
	.ch-lbl {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.source-wrap {
		position: relative;
		flex-shrink: 0;
	}
	.ch-popover {
		position: absolute;
		top: calc(100% + 4px);
		right: 0;
		z-index: 10;
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-width: 176px;
		max-width: 240px;
		max-height: 240px;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 5px;
		border: 1px solid var(--border);
		border-radius: var(--r-md);
		background: var(--panel);
		box-shadow: var(--shadow-pop, 0 8px 24px rgba(0, 0, 0, 0.28));
	}
	.ch-sep {
		height: 1px;
		margin: 4px 5px;
		background: var(--hairline);
	}
	.ch-group-lbl {
		padding: 3px 8px 2px;
		color: var(--dim2);
		font-size: var(--fs-2xs);
		font-weight: 600;
	}
	.ch-item {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 28px;
		padding: 0 8px;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-xs);
		text-align: left;
		cursor: pointer;
		transition: background var(--t-fast) var(--ease-out);
	}
	.ch-item:hover {
		background: var(--surface2);
	}
	.ch-item.on {
		background: var(--surface2);
		font-weight: 500;
	}
	.ch-item-lbl {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.ch-item-cnt {
		flex-shrink: 0;
		color: var(--dim2);
		font-size: var(--fs-2xs);
		font-variant-numeric: tabular-nums;
	}
	.ch-chk {
		display: inline-flex;
		flex-shrink: 0;
		width: 13px;
		color: var(--text);
	}
	.ch-chk.off {
		visibility: hidden;
	}
	.tabs {
		display: flex;
		align-items: center;
		gap: 2px;
		flex-shrink: 0;
		padding: 0 2px 4px;
		border-bottom: 1px solid var(--hairline);
		margin-bottom: 3px;
	}
	.tab {
		height: 26px;
		padding: 0 10px;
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
	.tab:hover {
		color: var(--text);
	}
	.tab.on {
		background: var(--surface2);
		color: var(--text);
		font-weight: 500;
	}
	.tab-egg {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-left: auto;
	}
	.tab-egg.active-egg {
		color: var(--text);
	}
	.egg-dot {
		width: 5px;
		height: 5px;
		border-radius: var(--r-full);
		background: var(--accent);
		flex-shrink: 0;
	}
	.egg-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 10px 4px;
		font-size: var(--fs-xs);
		color: var(--dim2);
	}
	.egg-desc {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.egg-left {
		flex-shrink: 0;
		font-family: var(--font-mono);
		font-variant-numeric: tabular-nums;
		color: var(--dim);
	}
	.egg-row {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 36px;
		padding: 0 8px 0 10px;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.egg-row:hover:not(:disabled),
	.egg-row.sel {
		background: var(--surface2);
	}
	.egg-row:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.lb {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
	.list {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		gap: 1px;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.qs:not(.unified) .list {
		max-height: 292px;
	}
	.list > :global(*) {
		flex-shrink: 0;
	}
	.vhead {
		padding: 8px 10px 2px;
		color: var(--dim2);
		font-size: var(--fs-2xs, 11px);
		font-weight: 600;
	}
	.vhead:first-child {
		padding-top: 4px;
	}
	.urow {
		display: flex;
		align-items: center;
		gap: 7px;
		min-height: 34px;
		padding: 0 8px 0 10px;
		border-radius: var(--r-sm);
		cursor: pointer;
		user-select: none;
	}
	.urow.sel,
	.urow:hover {
		background: var(--surface2);
	}
	.urow.folded {
		padding-left: 30px;
	}
	.urow.outside .uname,
	.urow.down .uname {
		color: var(--dim);
	}
	.uico {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
	}
	.dot {
		width: 5px;
		height: 5px;
		border-radius: var(--r-full);
		background: var(--warn);
		flex-shrink: 0;
	}
	.dot.err {
		background: var(--err);
	}
	.uname {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		color: var(--text);
		font-size: var(--fs-sm);
		font-weight: 450;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.uname.muted {
		color: var(--dim);
		font-size: var(--fs-xs);
		font-weight: 400;
	}
	.rbtn {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 3px;
		height: 22px;
		padding: 0 7px;
		border: none;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--dim2);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
		white-space: nowrap;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.rbtn:hover,
	.rbtn.open {
		background: color-mix(in srgb, var(--text) 8%, transparent);
		color: var(--text);
	}
	.ufacet {
		flex-shrink: 0;
		max-width: 112px;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--dim2);
		font-size: var(--fs-xs);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.ufacet.muted {
		color: var(--dim2);
		font-size: var(--fs-2xs);
	}
	.ufacet.warn {
		color: var(--warn);
	}
	.ufacet.err {
		color: var(--err);
	}
	.upin {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 20px;
		border: none;
		border-radius: var(--r-xs);
		background: none;
		color: var(--dim2);
		cursor: pointer;
		visibility: hidden;
	}
	.urow:hover .upin,
	.urow.sel .upin,
	.upin.on {
		visibility: visible;
	}
	.upin:hover {
		color: var(--text);
	}
	.uchk {
		display: inline-flex;
		flex-shrink: 0;
		width: 14px;
		color: var(--text);
	}
	.uchk.off {
		visibility: hidden;
	}
	.inline-ch {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		padding: 2px 10px 6px 33px;
	}
	.ic-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		height: 22px;
		padding: 0 8px;
		border: 1px solid var(--hairline);
		border-radius: var(--r-full);
		background: transparent;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-2xs, 11px);
		cursor: pointer;
		white-space: nowrap;
	}
	.ic-pill:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.ic-pill.on {
		background: color-mix(in srgb, var(--text) 10%, transparent);
		border-color: color-mix(in srgb, var(--text) 32%, transparent);
		color: var(--text);
		font-weight: 500;
	}
	.ic-dot {
		width: 4px;
		height: 4px;
		border-radius: var(--r-full);
		background: var(--text);
	}
	.more {
		min-height: 28px;
		padding-left: 33px;
		color: var(--dim);
	}
	.ufoot {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 26px;
		padding: 2px 4px 0;
	}
	.foot-ch {
		display: flex;
		flex: 1;
		min-width: 0;
		align-items: center;
		gap: 2px;
		overflow-x: auto;
	}
	.fc-btn {
		flex-shrink: 0;
		height: 22px;
		padding: 0 7px;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--dim2);
		font: inherit;
		font-size: var(--fs-2xs, 11px);
		cursor: pointer;
		white-space: nowrap;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.fc-btn:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.fc-btn.on {
		background: var(--surface2);
		color: var(--text);
		font-weight: 500;
	}
	.fcount {
		color: var(--dim2);
		font-size: var(--fs-xs);
		padding-left: 6px;
	}
	.fmanage {
		margin-left: auto;
		flex-shrink: 0;
		padding: 2px 6px;
		border: none;
		border-radius: var(--r-xs);
		background: none;
		color: var(--dim2);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
		white-space: nowrap;
	}
	.fmanage:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.head {
		padding: 6px 10px 2px;
		color: var(--dim2);
		font-size: var(--fs-xs);
		font-weight: 600;
	}
	.sep {
		flex-shrink: 0;
		height: 1px;
		margin: 4px 4px;
		background: var(--hairline);
	}
	.pop-row {
		flex-shrink: 0;
	}
	.all .caret {
		width: auto;
		color: var(--dim2);
	}
	.pop-check.off {
		visibility: hidden;
	}
	.empty {
		padding: 20px 12px;
		color: var(--dim);
		font-size: var(--fs-sm);
		text-align: center;
	}
</style>
