<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '$lib/i18n';
	import { effortLabel, stepStop, stopAt, tickLayout } from './effort';

	// Reasoning-effort slider: one stop per effort the model offers, labels
	// under the stops (as many as fit without touching: tickLayout). A pick is committed on release so a drag sends one
	// /model command, not one per stop crossed. An effort that is none of the
	// stops (an ACP agent's "default" or "auto": the level is left to it)
	// shows no thumb and no fill.
	let {
		efforts,
		effort,
		disabled = false,
		onEffort,
		accent = '',
		current = $bindable('')
	}: {
		efforts: string[];
		effort: string;
		disabled?: boolean;
		onEffort: (effort: string) => void;
		/** The model's colour (modelColor); '' keeps the neutral fill. */
		accent?: string;
		/** The shown effort (optimistic while the engine confirms), for the caller's label. */
		current?: string;
	} = $props();

	// Optimistic value between the commit and the engine's model_status ack.
	let pending = $state('');
	$effect(() => {
		effort;
		untrack(() => (pending = ''));
	});
	let railEl = $state<HTMLDivElement>();
	let drag = $state<number | null>(null);

	const shownEffort = $derived(pending || effort);
	$effect(() => {
		current = shownEffort;
	});
	const idx = $derived(efforts.indexOf(shownEffort));
	const shown = $derived(drag ?? idx);
	const last = $derived(Math.max(1, efforts.length - 1));
	// The highest effort gets the sweeping fill (see .effort-max in app.css).
	const top = $derived(efforts.length > 1 && shown === efforts.length - 1);
	const unset = $derived(shown < 0);
	const pct = (i: number) => (efforts.length > 1 ? (i / last) * 100 : 0);
	// The labels span the pill; the stops sit 12px in from its ends.
	let ticksEl = $state<HTMLDivElement>();
	let ticksWidth = $state(0);
	let labelWidths = $state<number[]>([]);
	// Re-read label widths synchronously when selection/efforts change so
	// `.tick.on`'s heavier font-weight never leaves the last label 1px past
	// the pill waiting for `bind:offsetWidth`'s async ResizeObserver tick.
	$effect(() => {
		shown;
		efforts;
		ticksWidth;
		if (!ticksEl) return;
		const next = Array.from(ticksEl.children, (el) => (el as HTMLElement).offsetWidth);
		untrack(() => {
			if (next.length !== labelWidths.length || next.some((w, i) => w !== labelWidths[i])) {
				labelWidths = next;
			}
		});
	});
	const ticks = $derived(tickLayout(efforts.map((_, i) => labelWidths[i] ?? 0), ticksWidth, shown, 12));

	function commit(i: number) {
		const e = efforts[i];
		if (disabled || !e || e === shownEffort) return;
		pending = e;
		onEffort(e);
	}
	function stopFor(e: PointerEvent) {
		const r = railEl!.getBoundingClientRect();
		return stopAt(e.clientX, r.left, r.width, efforts.length);
	}
	function onDown(e: PointerEvent) {
		if (disabled || e.button !== 0 || !railEl) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		drag = stopFor(e);
	}
	function onMove(e: PointerEvent) {
		if (drag !== null) drag = stopFor(e);
	}
	function onUp() {
		if (drag === null) return;
		const i = drag;
		drag = null;
		commit(i);
	}
	function onKey(e: KeyboardEvent) {
		if (disabled) return;
		// From the unset level (no stop), any step key picks the first stop.
		const next = stepStop(e.key, Math.max(0, idx), efforts.length);
		if (next === null) return;
		e.preventDefault();
		commit(next);
	}
</script>

<div
	class="slider"
	class:disabled
	class:dragging={drag !== null}
	class:top
	class:tinted={!!accent}
	style:--effort-accent={accent || 'var(--text)'}
	role="slider"
	tabindex="0"
	aria-label={t('chat.effortTitle')}
	aria-valuemin={0}
	aria-valuemax={efforts.length - 1}
	aria-valuenow={unset ? undefined : shown}
	aria-valuetext={effortLabel(unset ? shownEffort : (efforts[shown] ?? ''))}
	aria-disabled={disabled}
	onpointerdown={onDown}
	onpointermove={onMove}
	onpointerup={onUp}
	onpointercancel={() => (drag = null)}
	onkeydown={onKey}
>
	<div class="rail" bind:this={railEl}>
		<div class="track"></div>
		{#if !unset}<div class="fill" style:width="calc({pct(shown)}% + 24px)"></div>{/if}
		{#each efforts as e, i (e)}
			<span class="stop" class:passed={i <= shown} style:left="{pct(i)}%"></span>
		{/each}
		{#if !unset}<span class="thumb" style:left="{pct(shown)}%"></span>{/if}
	</div>
</div>
<div class="ticks" aria-hidden="true" bind:this={ticksEl} bind:clientWidth={ticksWidth}>
	{#each efforts as e, i (e)}
		<span
			class="tick"
			class:on={i === shown}
			class:hide={!ticks[i]?.shown}
			style:left="{ticks[i]?.left ?? 0}px"
			bind:offsetWidth={labelWidths[i]}>{effortLabel(e)}</span
		>
	{/each}
</div>

<style>
	/* Tactile 28px recessed pill track: stops sit 14px in from the ends so the
	   22px spring thumb stays centered inside the track at both ends. */
	.slider {
		padding: 0 14px;
		border-radius: var(--r-full);
		cursor: pointer;
		touch-action: none;
		outline: none;
	}
	.slider:focus-visible {
		box-shadow: 0 0 0 2px color-mix(in oklab, var(--effort-accent) 40%, var(--border));
	}
	.slider.disabled {
		opacity: 0.5;
		cursor: default;
	}
	.rail {
		position: relative;
		height: 28px;
	}
	.track,
	.fill {
		position: absolute;
		top: 0;
		left: -14px;
		height: 28px;
		border-radius: var(--r-full);
	}
	.track {
		right: -14px;
		background: var(--surface);
		border: 1px solid var(--hairline);
	}
	.fill {
		background: color-mix(in oklab, var(--text) 14%, transparent);
		transition:
			width var(--t-med) var(--ease-spring),
			background var(--t-med) var(--ease-out);
	}
	.slider.tinted .fill {
		background: linear-gradient(
			90deg,
			color-mix(in oklab, var(--effort-accent) 14%, transparent) 0%,
			color-mix(in oklab, var(--effort-accent) 34%, transparent) 100%
		);
	}
	/* Top effort: animated light sweep along the fill and luminous thumb halo. */
	.slider.top .fill {
		background: linear-gradient(
			90deg,
			color-mix(in oklab, var(--effort-accent) 22%, transparent) 0%,
			color-mix(in oklab, var(--effort-accent) 56%, transparent) 50%,
			color-mix(in oklab, var(--effort-accent) 22%, transparent) 100%
		);
		background-size: 200% 100%;
		animation: sweep 2.4s linear infinite;
	}
	.stop {
		position: absolute;
		top: 50%;
		width: 4px;
		height: 4px;
		border-radius: var(--r-full);
		background: color-mix(in oklab, var(--dim2) 65%, transparent);
		transform: translate(-50%, -50%);
		transition: background var(--t-fast) var(--ease-out);
	}
	.stop.passed {
		background: color-mix(in oklab, var(--text) 55%, transparent);
	}
	.thumb {
		position: absolute;
		top: 50%;
		width: 22px;
		height: 22px;
		border-radius: var(--r-full);
		background: var(--panel);
		border: 1px solid var(--border-strong);
		box-shadow: var(--shadow-sm);
		transform: translate(-50%, -50%);
		transition:
			left var(--t-med) var(--ease-spring),
			box-shadow var(--t-med) var(--ease-out),
			transform var(--t-fast) var(--ease-out);
	}
	.thumb::after {
		content: '';
		position: absolute;
		inset: 7px;
		border-radius: var(--r-full);
		background: var(--effort-accent, var(--text));
		opacity: 0.78;
		transition:
			transform var(--t-fast) var(--ease-spring),
			opacity var(--t-fast) var(--ease-out);
	}
	.slider:hover .thumb {
		box-shadow:
			var(--shadow-pop),
			0 0 0 3px color-mix(in oklab, var(--effort-accent) 16%, transparent);
	}
	.slider.dragging .thumb {
		transform: translate(-50%, -50%) scale(1.06);
	}
	.slider.top .thumb {
		border-color: color-mix(in oklab, var(--effort-accent) 55%, var(--border-strong));
		box-shadow:
			var(--shadow-pop),
			0 0 0 3px color-mix(in oklab, var(--effort-accent) 26%, transparent),
			0 0 14px color-mix(in oklab, var(--effort-accent) 42%, transparent);
	}
	.slider.top .thumb::after {
		opacity: 1;
		transform: scale(1.15);
	}
	.slider.dragging .thumb,
	.slider.dragging .fill {
		transition: none;
	}
	.ticks {
		position: relative;
		height: 16px;
		margin-top: 6px;
	}
	/* Placed by tickLayout; a label with no room stays laid out (measured)
	   but unseen. */
	.tick {
		position: absolute;
		top: 0;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		font-size: var(--fs-2xs);
		line-height: 16px;
		color: var(--dim2);
		white-space: nowrap;
		transition: color var(--t-fast) var(--ease-out);
	}
	.tick.hide {
		visibility: hidden;
	}
	.tick.on {
		color: var(--text);
		font-weight: 500;
	}
	@media (prefers-reduced-motion: reduce) {
		.slider.top .fill {
			animation: none;
		}
	}
</style>
