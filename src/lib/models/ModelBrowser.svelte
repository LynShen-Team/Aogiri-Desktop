<script lang="ts">
	// The full model browser: two-column master-detail layout with a search
	// field and concise filter pills on top, a left rail of quick buckets
	// (推荐 / 收藏 / 全部模型) plus dynamic vendors with counts, and a calm
	// scrollable model list on the right (family-folded under 更多版本).
	// The search field keeps focus: ArrowUp/ArrowDown move, Enter picks (or
	// toggles a family), → / ← open and close a family's versions, ⌘D pins.
	import { onMount, tick, untrack } from 'svelte';
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
	import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
	import SparkleIcon from 'phosphor-svelte/lib/SparkleIcon';
	import PushPinIcon from 'phosphor-svelte/lib/PushPinIcon';
	import SquaresFourIcon from 'phosphor-svelte/lib/SquaresFourIcon';
	import GitBranchIcon from 'phosphor-svelte/lib/GitBranchIcon';
	import Modal from '$lib/ui/Modal.svelte';
	import Vendor from '$lib/Vendor.svelte';
	import { getLocale, t } from '$lib/i18n';
	import { nextRow, scrollToShow } from '$lib/ui/menuFit';
	import { vendorLabel, type PickItem } from './catalog';
	import { VENDOR_ORDER } from './derive';
	import type { FactsOptions } from './facts';
	import ModelLine from './ModelLine.svelte';
	import { listKey, ownsKey } from './keys';
	import { modelPicks } from './picks.svelte';
	import { browseLines, browseSections, openAtFirst, searchSections, type BrowseLine } from './rank';
	import type { PickExtra } from './QuickSwitcher.svelte';

	type FilterId = 'all' | 'plan' | 'reasoning' | 'vision' | 'domestic';
	type BucketId = 'recommended' | 'favorite' | 'all' | `vendor:${string}` | `channel:${string}`;

	let {
		items,
		extras = [],
		trial = false,
		facts,
		query: initial = '',
		title,
		onPick,
		onExtra,
		onRoutes,
		onPickRoute,
		onClose,
		manage
	}: {
		items: PickItem[];
		extras?: PickExtra[];
		trial?: boolean;
		facts: FactsOptions;
		/** What was typed before the browser opened. */
		query?: string;
		title?: string;
		onPick: (item: PickItem) => void;
		onExtra?: (value: string) => void;
		onRoutes?: (item: PickItem) => void;
		onPickRoute?: (item: PickItem, command: string) => void;
		onClose: () => void;
		/** A link in the footer (管理模型: which gateway models the engine lists). */
		manage?: { label: string; onClick: () => void };
	} = $props();

	const uid = `mb-${Math.random().toString(36).slice(2, 8)}`;
	// What was typed before the browser opened: its start, not followed after.
	let typed = $state(untrack(() => initial));
	/** The query in effect: what is typed, once an input method has finished. */
	let query = $state(untrack(() => initial));
	let composing = false;

	let filter = $state<FilterId>('all');
	// Start on 推荐 when recommendations exist and there is no initial search query.
	const hasAnyRecommended = $derived(items.some((i) => i.recommended !== undefined));
	const hasAnyPlan = $derived(facts.bucket !== 'balance' && (facts.bucket === 'plan' || items.some((i) => i.inPlan)));
	let bucket = $state<BucketId>(
		untrack(() => (initial.trim() ? 'all' : items.some((i) => i.recommended !== undefined) ? 'recommended' : 'all'))
	);

	const filterPills = $derived<{ id: FilterId; label: string }[]>([
		{ id: 'all', label: t('models.filterAll') },
		...(hasAnyPlan ? [{ id: 'plan' as const, label: t('models.filterPlan') }] : []),
		{ id: 'reasoning', label: t('models.filterReasoning') },
		{ id: 'vision', label: t('models.filterVision') },
		{ id: 'domestic', label: t('models.filterDomestic') }
	]);

	function matchesFilter(item: PickItem, f: FilterId): boolean {
		if (f === 'plan') return !!item.inPlan;
		if (f === 'reasoning') return !!item.reasoning;
		if (f === 'vision') return !!item.vision;
		if (f === 'domestic') return !!item.domestic;
		return true;
	}

	const filteredItems = $derived(filter === 'all' ? items : items.filter((i) => matchesFilter(i, filter)));

	// Search base for counts and left rail vendor list.
	const searchedPool = $derived.by(() => {
		const q = query.trim();
		if (!q) return filteredItems;
		return searchSections(filteredItems, q).flatMap((s) => s.families.flatMap((f) => [...f.shown, ...f.more]));
	});

	const recommendedItems = $derived(
		searchedPool
			.filter((i) => i.recommended !== undefined && !i.drawsImages)
			.sort((a, b) => (a.recommended ?? 0) - (b.recommended ?? 0))
	);
	const favoriteItems = $derived(searchedPool.filter((i) => modelPicks.isFavorite(i.key)));

	const vendorRank = (v: string) => {
		const at = VENDOR_ORDER.indexOf(v);
		return at < 0 ? VENDOR_ORDER.length : at;
	};
	const vendorList = $derived.by(() => {
		const map = new Map<string, { key: string; name?: string; sampleId: string; count: number }>();
		for (const item of searchedPool) {
			const cur = map.get(item.vendor);
			if (cur) cur.count++;
			else map.set(item.vendor, { key: item.vendor, name: item.vendorName, sampleId: item.id, count: 1 });
		}
		return [...map.values()].sort((a, b) => vendorRank(a.key) - vendorRank(b.key) || a.key.localeCompare(b.key));
	});

	const channelList = $derived.by(() => {
		const map = new Map<string, { label: string; count: number }>();
		for (const item of searchedPool) {
			if (!item.routeChoices?.length) continue;
			const seen = new Set<string>();
			for (const c of item.routeChoices) {
				if (seen.has(c.label)) continue;
				seen.add(c.label);
				const cur = map.get(c.label);
				if (cur) cur.count++;
				else map.set(c.label, { label: c.label, count: 1 });
			}
		}
		return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
	});

	const effectiveBucket = $derived<BucketId>(
		query.trim() && !bucket.startsWith('vendor:') && !bucket.startsWith('channel:') ? 'all' : bucket
	);

	const activeChannelLabel = $derived(
		effectiveBucket.startsWith('channel:') ? effectiveBucket.slice('channel:'.length) : null
	);

	const visibleItems = $derived.by(() => {
		if (effectiveBucket === 'recommended') return recommendedItems;
		if (effectiveBucket === 'favorite') return favoriteItems;
		if (effectiveBucket.startsWith('vendor:')) {
			const v = effectiveBucket.slice('vendor:'.length);
			return searchedPool.filter((i) => i.vendor === v);
		}
		if (activeChannelLabel) {
			return searchedPool.filter((i) => i.routeChoices?.some((c) => c.label === activeChannelLabel));
		}
		return searchedPool;
	});

	const sections = $derived(
		query.trim()
			? searchSections(visibleItems, query)
			: effectiveBucket === 'recommended' || effectiveBucket === 'favorite'
				? [
						{
							vendor: effectiveBucket,
							families: visibleItems.map((item) => ({ key: item.key, shown: [item], more: [] }))
						}
					]
				: browseSections(visibleItems, { trial })
	);

	const showVendorHeaders = $derived(
		effectiveBucket === 'all' || !!activeChannelLabel || (!!query.trim() && !effectiveBucket.startsWith('vendor:'))
	);

	function pickModel(item: PickItem) {
		if (activeChannelLabel && onPickRoute && item.routeChoices) {
			const choice = item.routeChoices.find((c) => c.label === activeChannelLabel);
			if (choice) {
				onPickRoute(item, choice.command);
				return;
			}
		}
		onPick(item);
	}

	let open = $state<Set<string>>(new Set());
	// The family of a folded version in use starts open.
	let opened = false;
	$effect(() => {
		if (opened || query.trim() || !items.length) return;
		opened = true;
		open = openAtFirst(sections);
	});

	type Stop = { kind: 'extra'; key: string; extra: PickExtra } | (BrowseLine & { kind: 'model' | 'more' });
	const lines = $derived(browseLines(sections, open));
	const shownExtras = $derived(query.trim() || effectiveBucket.startsWith('vendor:') || effectiveBucket === 'favorite' ? [] : extras);
	const stops = $derived<Stop[]>([
		...shownExtras.map((extra) => ({ kind: 'extra' as const, key: `x:${extra.value}`, extra })),
		...lines.filter((l): l is BrowseLine & { kind: 'model' | 'more' } => l.kind !== 'vendor')
	]);
	const stopAt = $derived(new Map(stops.map((s, i) => [s.key, i])));

	let sel = $state(0);
	let moved = false;
	// Start on the model in use; a new query/bucket/filter starts at its top item.
	$effect(() => {
		const at = stops.findIndex((s) => (s.kind === 'extra' ? s.extra.active : s.kind === 'model' && s.item.active));
		if (!moved) sel = at >= 0 && !query.trim() ? at : 0;
	});
	function select(i: number) {
		moved = true;
		sel = i;
	}
	const idOf = (key: string) => `${uid}-${key.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
	// Keep the keyboard's row in view.
	let listEl = $state<HTMLDivElement>();
	let scrolled = false;
	$effect(() => {
		const stop = stops[sel];
		const el = stop ? document.getElementById(idOf(stop.key)) : null;
		if (!el || !listEl) return;
		const top = el.getBoundingClientRect().top - listEl.getBoundingClientRect().top + listEl.scrollTop;
		listEl.scrollTop = scrolled
			? scrollToShow(listEl.scrollTop, listEl.clientHeight, top, el.offsetHeight, 6)
			: Math.max(0, top - (listEl.clientHeight - el.offsetHeight) / 2);
		scrolled = true;
	});

	let input = $state<HTMLInputElement>();
	onMount(() => {
		tick().then(() => {
			input?.focus({ preventScroll: true });
			input?.setSelectionRange(typed.length, typed.length);
		});
	});
	function setQuery(next: string) {
		query = next;
		moved = false;
		sel = 0;
		scrolled = false;
	}
	function setBucket(next: BucketId) {
		bucket = next;
		moved = false;
		sel = 0;
		scrolled = false;
		if (listEl) listEl.scrollTop = 0;
	}
	function setFilter(next: FilterId) {
		filter = next;
		moved = false;
		sel = 0;
		scrolled = false;
		if (listEl) listEl.scrollTop = 0;
	}

	function toggle(familyKey: string, to?: boolean) {
		const next = new Set(open);
		const on = to ?? !next.has(familyKey);
		if (on) next.add(familyKey);
		else next.delete(familyKey);
		open = next;
	}
	function act(stop: Stop | undefined) {
		if (!stop) return;
		if (stop.kind === 'extra') onExtra?.(stop.extra.value);
		else if (stop.kind === 'model') pickModel(stop.item);
		else toggle(stop.family.key);
	}
	/** The family a line belongs to, for → and ←. */
	function familyOf(stop: Stop | undefined): string | null {
		if (!stop || stop.kind === 'extra') return null;
		if (stop.kind === 'more') return stop.family.key;
		const fam = sections.flatMap((s) => s.families).find((f) => f.shown.includes(stop.item) || f.more.includes(stop.item));
		return fam?.more.length ? fam.key : null;
	}
	function pin(key: string) {
		modelPicks.toggleFavorite(key);
	}
	function onKey(e: KeyboardEvent) {
		if (ownsKey(e)) e.stopPropagation();
		const key = listKey(e);
		if (!key) return;
		const stop = stops[sel];
		if (key === 'pin') {
			if (stop?.kind === 'model') {
				e.preventDefault();
				pin(stop.item.key);
			}
			return;
		}
		if (key === 'pick') {
			e.preventDefault();
			act(stop);
			return;
		}
		// ← → move the caret while there is text; on an empty field they fold.
		if (key === 'open' || key === 'close') {
			const fam = typed ? null : familyOf(stop);
			if (!fam) return;
			e.preventDefault();
			toggle(fam, key === 'open');
			if (key === 'close') {
				const more = stopAt.get(`m:${fam}`);
				tick().then(() => select(stopAt.get(`m:${fam}`) ?? more ?? sel));
			}
			return;
		}
		const move = key === 'up' ? 'ArrowUp' : key === 'down' ? 'ArrowDown' : '';
		let next = move ? nextRow(move, sel, stops.length) : null;
		if (key === 'pageUp') next = Math.max(0, sel - 8);
		if (key === 'pageDown') next = Math.min(stops.length - 1, sel + 8);
		if (next !== null) {
			e.preventDefault();
			select(next);
		}
	}
	const locale = $derived(getLocale());
	const anyPrice = $derived(items.some((i) => i.price));
</script>

<Modal label={title ?? t('models.browserTitle')} width={740} placement="top" padded={false} {onClose}>
	<div class="mb">
		<div class="head">
			<label class="search">
				<MagnifyingGlassIcon size={16} />
				<input
					bind:this={input}
					bind:value={typed}
					placeholder={t('models.search')}
					aria-label={t('models.search')}
					role="combobox"
					aria-expanded="true"
					aria-controls={`${uid}-list`}
					aria-activedescendant={stops[sel] ? idOf(stops[sel].key) : undefined}
					autocomplete="off"
					spellcheck="false"
					oninput={(e) => {
						if (!composing && !(e as unknown as InputEvent).isComposing) setQuery(typed);
					}}
					oncompositionstart={() => (composing = true)}
					oncompositionend={() => {
						composing = false;
						setQuery(typed);
					}}
					onkeydown={onKey}
				/>
				{#if !typed}<span class="hint">{t('models.searchHint')}</span>{/if}
			</label>
			<div class="filters" role="group" aria-label={t('models.browserTitle')}>
				{#each filterPills as pill (pill.id)}
					<button
						type="button"
						class="pill"
						class:on={filter === pill.id}
						aria-pressed={filter === pill.id}
						onclick={() => setFilter(pill.id)}
					>
						{pill.label}
					</button>
				{/each}
			</div>
		</div>

		<div class="body">
			<nav class="rail" aria-label={t('models.browserTitle')}>
				{#if hasAnyRecommended || recommendedItems.length > 0}
					<button
						type="button"
						class="rbtn"
						class:on={effectiveBucket === 'recommended'}
						aria-current={effectiveBucket === 'recommended' ? 'true' : undefined}
						onclick={() => setBucket('recommended')}
					>
						<SparkleIcon size={14} />
						<span class="rlabel">{t('models.bucketRecommended')}</span>
						<span class="rcount">{recommendedItems.length}</span>
					</button>
				{/if}
				<button
					type="button"
					class="rbtn"
					class:on={effectiveBucket === 'favorite'}
					class:muted={favoriteItems.length === 0 && effectiveBucket !== 'favorite'}
					aria-current={effectiveBucket === 'favorite' ? 'true' : undefined}
					onclick={() => setBucket('favorite')}
				>
					<PushPinIcon size={14} />
					<span class="rlabel">{t('models.bucketFavorite')}</span>
					<span class="rcount">{favoriteItems.length}</span>
				</button>
				<button
					type="button"
					class="rbtn"
					class:on={effectiveBucket === 'all'}
					aria-current={effectiveBucket === 'all' ? 'true' : undefined}
					onclick={() => setBucket('all')}
				>
					<SquaresFourIcon size={14} />
					<span class="rlabel">{t('models.bucketAll')}</span>
					<span class="rcount">{searchedPool.length}</span>
				</button>

				{#if channelList.length > 0}
					<div class="rsep" role="separator"></div>
					<div class="rhead">{t('models.sectionChannels')}</div>
					{#each channelList as ch (ch.label)}
						{@const active = effectiveBucket === `channel:${ch.label}`}
						<button
							type="button"
							class="rbtn"
							class:on={active}
							aria-current={active ? 'true' : undefined}
							onclick={() => setBucket(`channel:${ch.label}`)}
						>
							<GitBranchIcon size={13} />
							<span class="rlabel">{ch.label}</span>
							<span class="rcount">{ch.count}</span>
						</button>
					{/each}
				{/if}

				{#if vendorList.length > 1}
					<div class="rsep" role="separator"></div>
					<div class="rhead">{t('models.sectionVendors')}</div>
					{#each vendorList as v (v.key)}
						{@const active = effectiveBucket === `vendor:${v.key}`}
						<button
							type="button"
							class="rbtn"
							class:on={active}
							aria-current={active ? 'true' : undefined}
							onclick={() => setBucket(`vendor:${v.key}`)}
						>
							<Vendor model={v.sampleId} size={14} />
							<span class="rlabel">{v.key === 'other' ? t('models.vendorOther') : vendorLabel({ vendor: v.key, vendorName: v.name }, locale)}</span>
							<span class="rcount">{v.count}</span>
						</button>
					{/each}
				{/if}
			</nav>

			<div class="list" role="listbox" id={`${uid}-list`} aria-label={title ?? t('models.browserTitle')} bind:this={listEl}>
				{#each shownExtras as extra (extra.value)}
					{@const i = stopAt.get(`x:${extra.value}`) ?? -1}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div class="pop-row" class:sel={i === sel} role="option" tabindex="-1" id={idOf(`x:${extra.value}`)} aria-selected={extra.active} onclick={() => onExtra?.(extra.value)} onmousemove={() => i !== sel && select(i)}>
						<span class="pop-txt"><span class="pop-label">{extra.label}</span></span>
						<span class="pop-check" class:off={!extra.active}><CheckIcon size={16} /></span>
					</div>
				{/each}
				{#each lines as line (line.key)}
					{#if line.kind === 'vendor'}
						{#if showVendorHeaders}
							<div class="vhead" role="presentation">
								<Vendor model={line.section.families[0]?.shown[0]?.id ?? ''} size={13} />
								<span class="vname">{line.section.vendor === 'other' ? t('models.vendorOther') : vendorLabel({ vendor: line.section.vendor, vendorName: line.section.vendorName }, locale)}</span>
							</div>
						{/if}
					{:else if line.kind === 'model'}
						{@const i = stopAt.get(line.key) ?? -1}
						{@const hlRoute = activeChannelLabel ? line.item.routeChoices?.find((c) => c.label === activeChannelLabel)?.id : undefined}
						<ModelLine
							item={line.item}
							id={idOf(line.key)}
							selected={i === sel}
							folded={line.folded}
							pinned={modelPicks.isFavorite(line.item.key)}
							wrapFacts
							{facts}
							onPick={pickModel}
							onPin={(item) => pin(item.key)}
							{onRoutes}
							{onPickRoute}
							highlightRouteId={hlRoute}
							onHover={() => i !== sel && select(i)}
						/>
					{:else}
						{@const i = stopAt.get(line.key) ?? -1}
						<!-- svelte-ignore a11y_click_events_have_key_events -->
						<div class="pop-row more" class:sel={i === sel} role="option" tabindex="-1" id={idOf(line.key)} aria-selected="false" onclick={() => toggle(line.family.key)} onmousemove={() => i !== sel && select(i)}>
							<span class="pop-txt"><span class="pop-label">{line.open ? t('models.less') : t('models.more', { n: line.family.more.length })}</span></span>
							<span class="pop-ico caret" class:up={line.open}><CaretDownIcon size={14} /></span>
						</div>
					{/if}
				{/each}
				{#if !visibleItems.length}
					<div class="empty">{query.trim() || filter !== 'all' ? t('models.noMatch') : t('models.empty')}</div>
				{/if}
			</div>
		</div>

		{#if anyPrice || manage}
			<div class="foot">
				{#if anyPrice}<span>{t('models.priceTip')} · {facts.currency}</span>{/if}
				{#if manage}<button class="manage" onclick={manage.onClick}>{manage.label}</button>{/if}
			</div>
		{/if}
	</div>
</Modal>

<style>
	.mb {
		display: flex;
		flex-direction: column;
		height: min(68vh, 540px);
		background: var(--panel);
	}
	.head {
		display: flex;
		flex-direction: column;
		flex-shrink: 0;
		border-bottom: 1px solid var(--hairline);
	}
	.search {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 11px 16px 8px;
		color: var(--dim);
	}
	.search input {
		flex: 1;
		min-width: 0;
		border: none;
		outline: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-md);
	}
	.search input::placeholder {
		color: var(--dim2);
	}
	.hint {
		flex-shrink: 1;
		min-width: 0;
		overflow: hidden;
		color: var(--dim2);
		font-size: var(--fs-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.filters {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 0 14px 10px;
		overflow-x: auto;
	}
	.pill {
		flex-shrink: 0;
		height: 24px;
		padding: 0 10px;
		border: 1px solid transparent;
		border-radius: var(--r-full);
		background: var(--surface2);
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.pill:hover {
		color: var(--text);
	}
	.pill.on {
		background: var(--text);
		color: var(--panel);
		font-weight: 500;
	}
	.body {
		display: flex;
		flex: 1;
		min-height: 0;
	}
	.rail {
		display: flex;
		flex-direction: column;
		flex: 0 0 184px;
		gap: 2px;
		padding: 8px;
		border-right: 1px solid var(--hairline);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.rsep {
		height: 1px;
		margin: 6px 6px 4px;
		background: var(--hairline);
		flex-shrink: 0;
	}
	.rhead {
		padding: 2px 8px 2px;
		color: var(--dim2);
		font-size: var(--fs-2xs, 11px);
		font-weight: 600;
		flex-shrink: 0;
	}
	.rbtn {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 30px;
		padding: 0 8px;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		text-align: left;
		cursor: pointer;
		flex-shrink: 0;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.rbtn :global(svg) {
		flex-shrink: 0;
	}
	.rbtn:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.rbtn.on {
		background: var(--surface2);
		color: var(--text);
		font-weight: 500;
	}
	.rbtn.muted {
		opacity: 0.6;
	}
	.rlabel {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.rcount {
		flex-shrink: 0;
		color: var(--dim2);
		font-size: var(--fs-2xs, 11px);
		font-variant-numeric: tabular-nums;
	}
	.list {
		display: flex;
		flex: 1;
		min-width: 0;
		flex-direction: column;
		gap: 1px;
		min-height: 0;
		padding: 6px 8px;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.list > :global(*) {
		flex-shrink: 0;
	}
	.vhead {
		display: flex;
		align-items: center;
		gap: 7px;
		padding: 10px 10px 3px;
		color: var(--dim2);
		font-size: var(--fs-xs);
		font-weight: 600;
	}
	.vhead:first-child {
		padding-top: 4px;
	}
	.more {
		min-height: 28px;
		padding-left: 42px;
		color: var(--dim);
	}
	.more .pop-label {
		color: var(--dim);
		font-size: var(--fs-xs);
	}
	.more .caret {
		width: auto;
		color: var(--dim2);
		transition: transform var(--t-fast) var(--ease-out);
	}
	.more .caret.up {
		transform: rotate(180deg);
	}
	.pop-check.off {
		visibility: hidden;
	}
	.empty {
		padding: 28px 16px;
		color: var(--dim);
		font-size: var(--fs-sm);
		text-align: center;
	}
	.foot {
		display: flex;
		flex-shrink: 0;
		align-items: center;
		gap: 12px;
		padding: 8px 16px;
		border-top: 1px solid var(--hairline);
		color: var(--dim2);
		font-size: var(--fs-xs);
	}
	.manage {
		margin-left: auto;
		padding: 2px 6px;
		border: none;
		border-radius: var(--r-xs);
		background: none;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
	}
	.manage:hover {
		background: var(--surface2);
		color: var(--text);
	}
</style>
