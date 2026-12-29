<script lang="ts">
	// One model in a picker: its vendor mark, the full name (it wraps rather
	// than cut off what tells two models apart; the one-line quick switcher
	// keeps it on its line and lets the facts give way), the quiet facts line, a 6px
	// dot for a model that is unstable or unavailable, the pin, and the check
	// on the model in use. The list around it owns the keyboard (the search
	// field keeps focus; this row is its active descendant).
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import PushPinIcon from 'phosphor-svelte/lib/PushPinIcon';
	import CaretRightIcon from 'phosphor-svelte/lib/CaretRightIcon';
	import Vendor from '$lib/Vendor.svelte';
	import { t } from '$lib/i18n';
	import { comboLabel } from '$lib/shortcuts';
	import { PIN_COMBO } from './keys';
	import type { PickItem } from './catalog';
	import { factsBrowserOf, outsidePlan, primaryBadgeOf, shortFactsOf, tipOf, type FactsOptions } from './facts';

	let {
		item,
		id,
		selected = false,
		pinned = false,
		folded = false,
		compact = false,
		withProvider = false,
		wrapFacts = false,
		facts,
		onPick,
		onPin,
		onRoutes,
		onPickRoute,
		highlightRouteId,
		onHover
	}: {
		item: PickItem;
		/** The element id the list points at (aria-activedescendant). */
		id: string;
		/** The keyboard's row. */
		selected?: boolean;
		pinned?: boolean;
		/** An older version shown under its family. */
		folded?: boolean;
		/** One line: the name and a short fact at the right (the quick switcher). */
		compact?: boolean;
		/** Another row has the same name: the compact line names the provider too. */
		withProvider?: boolean;
		/** The browser has room: the facts wrap instead of being cut. */
		wrapFacts?: boolean;
		facts: FactsOptions;
		onPick: (item: PickItem) => void;
		onPin?: (item: PickItem) => void;
		/** The model's route page (several gateway Providers serve it). */
		onRoutes?: (item: PickItem) => void;
		/** 1-click pick of a specific gateway channel/route directly inside the row. */
		onPickRoute?: (item: PickItem, command: string) => void;
		/** Active channel id when browsing inside a channel bucket. */
		highlightRouteId?: string;
		onHover?: () => void;
	} = $props();

	const parts = $derived(
		compact
			? [
					...(withProvider && item.providerName ? [item.providerName] : []),
					...(item.activeRouteLabel && item.health !== 'down' && item.health !== 'degraded' ? [item.activeRouteLabel] : []),
					...shortFactsOf(item, facts)
				]
			: factsBrowserOf(item, facts)
	);
	const badge = $derived(!compact ? primaryBadgeOf(item, facts) : null);
	const hasInlineRoutes = $derived(!compact && !!onPickRoute && !!item.routeChoices && item.routeChoices.length > 1);
	const pinKey = comboLabel(PIN_COMBO);
</script>

<!-- svelte-ignore a11y_click_events_have_key_events (the search field drives the keys) -->
<div
	class="pop-row mline"
	class:two={!compact}
	class:compact
	class:sel={selected}
	class:folded
	class:down={item.health === 'down'}
	class:outside={outsidePlan(item, facts)}
	role="option"
	tabindex="-1"
	{id}
	aria-selected={item.active}
	title={compact ? `${item.name}\n${tipOf(item)}` : tipOf(item)}
	onclick={() => onPick(item)}
	onmousemove={onHover}
>
	<span class="pop-ico"><Vendor model={item.id} size={16} /></span>
	<span class="pop-txt">
		<span class="title-line">
			<span class="pop-label name"
				>{#if item.health === 'down' || item.health === 'degraded'}<span class="dot" class:err={item.health === 'down'} aria-hidden="true"></span>{/if}{item.name}</span
			>
			{#if badge}
				<span class="badge" class:ok={badge.tone === 'ok'} class:warn={badge.tone === 'warn'} class:err={badge.tone === 'err'}>{badge.text}</span>
			{/if}
		</span>
		{#if parts.length && !compact}<span class="pop-desc facts" class:wrap={wrapFacts}>{parts.join(' · ')}</span>{/if}
		{#if hasInlineRoutes && item.routeChoices}
			<span class="routes-strip" role="group" aria-label={t('models.sectionChannels')}>
				<span class="r-prefix">{t('models.channelPrefix')}</span>
				{#each item.routeChoices as c (c.id)}
					{@const isActive = c.id === (highlightRouteId || item.activeRouteId)}
					<button
						type="button"
						tabindex="-1"
						class="r-pill"
						class:on={isActive}
						aria-pressed={isActive}
						title={c.detail ? `${c.label} · ${c.detail}` : c.label}
						onclick={(e) => {
							e.stopPropagation();
							onPickRoute?.(item, c.command);
						}}
					>
						{#if isActive}<span class="r-dot" aria-hidden="true"></span>{/if}{c.label}
					</button>
				{/each}
			</span>
		{/if}
	</span>
	{#if parts.length && compact}<span class="aside">{parts.join(' · ')}</span>{/if}
	{#if onRoutes && item.routes !== undefined && !hasInlineRoutes}
		<button
			class="act routes"
			tabindex="-1"
			title={t('models.routes')}
			aria-label={t('models.routes')}
			onclick={(e) => {
				e.stopPropagation();
				onRoutes(item);
			}}
		>
			{#if item.routes}<span class="n">{t('chat.routeCount', { n: item.routes })}</span>{/if}<CaretRightIcon size={14} />
		</button>
	{/if}
	{#if onPin}
		<button
			class="act pin"
			class:on={pinned}
			tabindex="-1"
			title={`${pinned ? t('models.unpin') : t('models.pin')}${pinKey ? ` · ${pinKey}` : ''}`}
			aria-label={pinned ? t('models.unpin') : t('models.pin')}
			aria-pressed={pinned}
			onclick={(e) => {
				e.stopPropagation();
				onPin(item);
			}}
		>
			<PushPinIcon size={14} weight={pinned ? 'fill' : 'regular'} />
		</button>
	{/if}
	<span class="pop-check" class:off={!item.active}><CheckIcon size={16} /></span>
</div>

<style>
	.mline {
		flex-shrink: 0;
		align-items: flex-start;
		cursor: pointer;
	}
	.mline .pop-ico {
		margin-top: 1px;
	}
	.mline.compact {
		align-items: center;
		min-height: 30px;
		padding-top: 4px;
		padding-bottom: 4px;
	}
	.title-line {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}
	.title-line .name {
		flex: 1 1 auto;
		min-width: 0;
		font-weight: 500;
	}
	.badge {
		flex: 0 0 auto;
		color: var(--dim2);
		font-size: var(--fs-2xs, 11px);
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		line-height: 1.3;
		padding: 1px 6px;
		border-radius: var(--r-full);
		background: var(--surface2);
		white-space: nowrap;
	}
	.badge.ok {
		color: var(--text);
		background: color-mix(in srgb, var(--accent-bright, var(--text)) 12%, transparent);
	}
	.badge.warn {
		color: var(--warn);
		background: color-mix(in srgb, var(--warn) 12%, transparent);
	}
	.badge.err {
		color: var(--err);
		background: color-mix(in srgb, var(--err) 12%, transparent);
	}
	.routes-strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
		margin-top: 5px;
	}
	.r-prefix {
		color: var(--dim2);
		font-size: var(--fs-2xs, 11px);
		margin-right: 1px;
	}
	.r-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		height: 21px;
		padding: 0 7px;
		border: 1px solid var(--hairline);
		border-radius: var(--r-full);
		background: transparent;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-2xs, 11px);
		line-height: 1;
		cursor: pointer;
		white-space: nowrap;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.r-pill:hover {
		background: var(--surface2);
		border-color: var(--border-strong, var(--dim2));
		color: var(--text);
	}
	.r-pill.on {
		background: color-mix(in srgb, var(--text) 10%, transparent);
		border-color: color-mix(in srgb, var(--text) 32%, transparent);
		color: var(--text);
		font-weight: 500;
	}
	.r-dot {
		width: 5px;
		height: 5px;
		border-radius: var(--r-full);
		background: var(--text);
		flex-shrink: 0;
	}
	.mline.compact .pop-ico,
	.mline.compact .pop-check {
		margin-top: 0;
	}
	/* One line: the name is never broken mid-word (an ellipsis when the
	   row is narrow); the facts give way first, down to their first word. */
	.mline.compact .pop-txt {
		flex: 1 1 auto;
		min-width: 40%;
	}
	.mline.compact .name {
		overflow: hidden;
		overflow-wrap: normal;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.aside {
		flex: 0 4 auto;
		min-width: 3.5em;
		overflow: hidden;
		color: var(--dim2);
		font-size: var(--fs-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.mline.folded {
		padding-left: 42px;
	}
	/* The full name, wrapped when it is long: never cut to "Claude Sonn…". */
	.name {
		overflow-wrap: anywhere;
		white-space: normal;
	}
	/* On the plan, a model the plan does not include: listed (not hidden),
	   its name secondary; the facts say why. */
	.mline.outside .name {
		color: var(--dim);
	}
	.facts {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.facts.wrap {
		white-space: normal;
	}
	/* State: one 6px dot before the name (design.md §4); the word is in the facts. */
	.dot {
		display: inline-block;
		width: 6px;
		height: 6px;
		margin: 0 7px 0 1px;
		border-radius: var(--r-full);
		background: var(--warn);
		vertical-align: middle;
		transform: translateY(-1px);
	}
	.dot.err {
		background: var(--err);
	}
	.act {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 4px;
		height: 22px;
		padding: 0 4px;
		border: none;
		border-radius: var(--r-xs);
		background: none;
		color: var(--dim2);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
	}
	.act:hover {
		background: var(--surface2);
		color: var(--text);
	}
	/* The pin shows on hover and on the keyboard's row; a pinned one always. */
	.pin {
		visibility: hidden;
	}
	.mline:hover .pin,
	.mline.sel .pin,
	.pin.on,
	.pin:focus-visible {
		visibility: visible;
	}
	.pin.on {
		color: var(--dim);
	}
	.pop-check.off {
		visibility: hidden;
	}
	.pop-check {
		margin-top: 1px;
	}
</style>
