<script lang="ts">
	import { overBrowser } from '$lib/browser.svelte';
	// Aogiri's original compact rounded capsule reasoning-effort slider:
	// - Dynamic per-model stops with precision vertical hairline micro-ticks
	// - Living 3D <EffortGlyph> morphing continuously in the compact header
	// - Monochrome warm ink fill (--accent) progressing to Aogiri's signature
	//   lantern amber gradient (--logo-light → --logo-light-from) + gentle
	//   warm-gold ember particles at the model's highest tier
	// - Pointer-capture 1:1 scrubbing + Svelte 5 Spring snap + optimistic pendingIdx
	import { untrack } from 'svelte';
	import { Spring } from 'svelte/motion';
	import ArrowCounterClockwiseIcon from 'phosphor-svelte/lib/ArrowCounterClockwiseIcon';
	import IconButton from '$lib/ui/IconButton.svelte';
	import { popOut } from '$lib/ui/motion';
	import { t } from '$lib/i18n';
	import { defaultEffort, effortDesc, effortLabel, effortTierLevel } from './effort';
	import EffortGlyph from './EffortGlyph.svelte';

	let {
		efforts,
		effort,
		unset = '',
		disabled = false,
		accent = '',
		onEffort,
		onClose
	}: {
		efforts: string[];
		effort: string;
		/** An ACP agent's effort that leaves the level to it (`default_effort`). */
		unset?: string;
		disabled?: boolean;
		/** Optional model accent passed to EffortGlyph. */
		accent?: string;
		onEffort: (effort: string) => void;
		onClose: () => void;
	} = $props();

	const stops = $derived(efforts);
	const effortsKey = $derived(efforts.join('|'));
	const maxIdx = $derived(Math.max(1, stops.length - 1));
	const def = $derived(defaultEffort(efforts, unset));
	const defIdx = $derived(stops.indexOf(def));
	const isUnset = $derived(!!unset && (!effort || effort === unset));
	const explicitIdx = $derived.by(() => {
		const i = stops.indexOf(effort);
		return i >= 0 ? i : Math.max(0, stops.indexOf(def));
	});

	let dragging = $state(false);
	let dragPos = $state<number | null>(null);
	let pendingIdx = $state<number | null>(null);
	let lastEffortProp = $state('');
	let lastEffortsKey = $state('');
	let trackEl = $state<HTMLDivElement>();
	let embersCanvas = $state<HTMLCanvasElement>();

	// Clear optimistic selection once the parent's async `effort` prop updates.
	$effect(() => {
		if (effort !== lastEffortProp) {
			lastEffortProp = effort;
			pendingIdx = null;
		}
	});

	const thumbPos = new Spring(0, { stiffness: 0.36, damping: 0.78 });
	let placed = false;

	// Reset seamlessly whenever the model's supported tier list changes.
	$effect(() => {
		const key = effortsKey;
		if (key !== lastEffortsKey) {
			lastEffortsKey = key;
			pendingIdx = null;
			dragPos = null;
			const target = untrack(() => explicitIdx);
			placed = true;
			void thumbPos.set(target, { instant: true });
		}
	});

	const settledIdx = $derived(pendingIdx !== null ? pendingIdx : explicitIdx);
	const showUnset = $derived(isUnset && dragPos === null && pendingIdx === null);
	const displayPos = $derived(dragPos !== null ? dragPos : settledIdx);
	const displayIdx = $derived(Math.max(0, Math.min(stops.length - 1, Math.round(displayPos))));
	const displayEffort = $derived(showUnset ? unset : (stops[displayIdx] ?? (effort || def)));
	const displayLevel = $derived(effortTierLevel(displayEffort, efforts));

	// Continuous 0..4 level interpolation for live 3D EffortGlyph morphing while scrubbing.
	const liveLevelProgress = $derived.by(() => {
		if (showUnset || stops.length <= 1) return displayLevel;
		const clamped = Math.max(0, Math.min(maxIdx, displayPos));
		const lo = Math.floor(clamped);
		const hi = Math.min(maxIdx, Math.ceil(clamped));
		const lvLo = effortTierLevel(stops[lo] ?? '', efforts);
		const lvHi = effortTierLevel(stops[hi] ?? '', efforts);
		return lvLo + (lvHi - lvLo) * (clamped - lo);
	});

	$effect(() => {
		const target = dragPos !== null ? dragPos : settledIdx;
		if (!placed || dragPos !== null) {
			placed = true;
			void thumbPos.set(target, { instant: true });
		} else {
			thumbPos.target = target;
		}
	});

	const ratio = $derived(
		showUnset ? 0 : stops.length > 1 ? Math.max(0, Math.min(1, thumbPos.current / maxIdx)) : 0.5
	);
	const atTop = $derived(
		!showUnset &&
			stops.length > 1 &&
			displayIdx === stops.length - 1 &&
			displayEffort !== 'none'
	);
	const showFill = $derived(!showUnset && (stops.length === 1 ? displayEffort !== 'none' : ratio > 0.01));

	function stopRatio(i: number): number {
		return stops.length > 1 ? i / (stops.length - 1) : 0.5;
	}

	function posFromClientX(clientX: number): number {
		if (!trackEl || stops.length <= 1) return 0;
		const rect = trackEl.getBoundingClientRect();
		const innerLeft = rect.left + 13;
		const innerW = Math.max(1, rect.width - 26);
		const r = Math.max(0, Math.min(1, (clientX - innerLeft) / innerW));
		return r * maxIdx;
	}

	function commitIndex(idx: number) {
		if (disabled || !stops.length) return;
		const nextIdx = Math.max(0, Math.min(stops.length - 1, idx));
		const next = stops[nextIdx];
		if (!next) return;
		pendingIdx = nextIdx;
		dragPos = null;
		thumbPos.target = nextIdx;
		onEffort(next);
	}

	function onPointerDown(e: PointerEvent) {
		if (disabled || !stops.length || !trackEl || e.button !== 0) return;
		e.preventDefault();
		trackEl.focus();
		trackEl.setPointerCapture(e.pointerId);
		dragging = true;
		const nextPos = posFromClientX(e.clientX);
		dragPos = nextPos;
		void thumbPos.set(nextPos, { instant: true });
	}

	function onPointerMove(e: PointerEvent) {
		if (!dragging || !trackEl) return;
		const nextPos = posFromClientX(e.clientX);
		dragPos = nextPos;
		void thumbPos.set(nextPos, { instant: true });
	}

	function onPointerUp(e: PointerEvent) {
		if (!dragging || !trackEl) return;
		const finalPos = posFromClientX(e.clientX);
		dragging = false;
		if (trackEl.hasPointerCapture(e.pointerId)) {
			trackEl.releasePointerCapture(e.pointerId);
		}
		commitIndex(Math.round(finalPos));
	}

	function onPointerCancel(e: PointerEvent) {
		if (!dragging) return;
		dragging = false;
		dragPos = null;
		if (trackEl?.hasPointerCapture(e.pointerId)) {
			trackEl.releasePointerCapture(e.pointerId);
		}
		thumbPos.target = settledIdx;
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			onClose();
			return;
		}
		if (disabled || !stops.length) return;
		if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
			e.preventDefault();
			commitIndex(showUnset ? 0 : displayIdx + 1);
		} else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
			e.preventDefault();
			commitIndex(showUnset ? 0 : displayIdx - 1);
		} else if (e.key === 'Home') {
			e.preventDefault();
			commitIndex(0);
		} else if (e.key === 'End') {
			e.preventDefault();
			commitIndex(stops.length - 1);
		}
	}

	// Deterministic gentle warm-gold ember dust drifting inside the amber top-tier capsule.
	const EMBER_COUNT = 22;
	const embers = Array.from({ length: EMBER_COUNT }, (_, i) => {
		const seed = (n: number) => {
			const x = Math.sin(i * 19.31 + n * 53.17) * 43758.5453;
			return x - Math.floor(x);
		};
		return {
			x: seed(1),
			y: seed(2),
			r: 0.6 + seed(3) * 0.9,
			speed: 1.1 + seed(4) * 1.6,
			phase: seed(5) * Math.PI * 2,
			driftX: 0.008 + seed(6) * 0.012,
			driftY: 0.03 + seed(7) * 0.04,
			gold: seed(8) > 0.45
		};
	});

	$effect(() => {
		const canvas = embersCanvas;
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 3) : 1;
		const w = 216;
		const h = 26;
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);

		const reduced =
			typeof window !== 'undefined' &&
			typeof window.matchMedia === 'function' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches;

		function draw(now: number) {
			if (!ctx) return;
			const tSec = now / 1000;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, w, h);
			for (let i = 0; i < EMBER_COUNT; i++) {
				const e = embers[i];
				const ex = ((e.x + tSec * e.driftX) % 1) * w;
				const ey = (((e.y - tSec * e.driftY) % 1) + 1) % 1 * h;
				const glow = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(tSec * e.speed + e.phase));
				ctx.fillStyle = e.gold
					? `rgba(255,242,214,${(glow * 0.9).toFixed(3)})`
					: `rgba(255,224,178,${(glow * 0.85).toFixed(3)})`;
				ctx.beginPath();
				ctx.arc(ex, ey, e.r, 0, Math.PI * 2);
				ctx.fill();
			}
		}

		if (reduced) {
			draw(0);
			return;
		}

		let stopped = false;
		let raf = 0;
		const loop = (now: number) => {
			if (stopped) return;
			if (typeof document !== 'undefined' && document.hidden) {
				raf = 0;
				return;
			}
			draw(now);
			raf = requestAnimationFrame(loop);
		};
		const onVis = () => {
			if (!stopped && !document.hidden && !raf) raf = requestAnimationFrame(loop);
		};
		if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
		raf = requestAnimationFrame(loop);

		return () => {
			stopped = true;
			if (raf) cancelAnimationFrame(raf);
			if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
		};
	});
</script>

<button class="eff-backdrop" aria-label={t('common.close')} tabindex="-1" onclick={onClose}></button>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	use:overBrowser
	class="pop eff"
	role="dialog"
	tabindex="-1"
	out:popOut|global
	aria-label={t('chat.effortTitle')}
	data-effort-level={displayLevel}
	onkeydown={onKey}
>
	<!-- Aogiri editorial single-line header with live morphing 3D EffortGlyph. -->
	<div class="ehead">
		<span class="eglyph-wrap" aria-hidden="true">
			<EffortGlyph level={displayLevel} progress={liveLevelProgress} {accent} size={18} animated={true} />
		</span>
		<span class="evalue" class:is-max={atTop}>{effortLabel(displayEffort)}</span>
		<span class="edesc" title={effortDesc(displayEffort)}>{effortDesc(displayEffort)}</span>
		{#if def && !showUnset && displayEffort !== def}
			<IconButton
				size="sm"
				label={t('chat.effortReset')}
				title={t('chat.effortReset')}
				disabled={disabled}
				onclick={() => {
					pendingIdx = defIdx >= 0 ? defIdx : null;
					dragPos = null;
					onEffort(def);
				}}
			>
				<ArrowCounterClockwiseIcon size={12} />
			</IconButton>
		{/if}
	</div>

	<!-- Aogiri 26px rounded capsule track with precision vertical hairline ticks. -->
	<div
		bind:this={trackEl}
		class="capsule-track"
		class:disabled
		class:dragging
		role="slider"
		tabindex={disabled ? -1 : 0}
		aria-label={t('chat.effortTitle')}
		aria-valuemin={0}
		aria-valuemax={maxIdx}
		aria-valuenow={showUnset ? 0 : displayIdx}
		aria-valuetext={effortLabel(displayEffort)}
		aria-disabled={disabled}
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerUp}
		onpointercancel={onPointerCancel}
	>
		<div
			class="capsule-fill"
			class:on={showFill}
			class:is-max={atTop}
			style:width="calc(26px + (100% - 26px) * {ratio})"
			aria-hidden="true"
		>
			<canvas bind:this={embersCanvas} class="embers" class:on={atTop} aria-hidden="true"></canvas>
		</div>

		{#each stops as stop, i (stop)}
			{@const lit = showFill && (stops.length === 1 || i / maxIdx <= ratio + 0.01)}
			<span
				class="tick"
				class:lit
				class:amber={lit && atTop}
				style:left="calc(13px + (100% - 26px) * {stopRatio(i)})"
				aria-hidden="true"
			></span>
		{/each}

		{#if !showUnset}
			<span
				class="thumb"
				class:dragging
				class:is-max={atTop}
				style:left="calc(13px + (100% - 26px) * {ratio})"
				aria-hidden="true"
			></span>
		{/if}
	</div>
</div>

<style>
	.eff-backdrop {
		position: fixed;
		inset: 0;
		z-index: 20;
		border: none;
		background: none;
		cursor: default;
	}
	/* Compact, softly rounded capsule matching Aogiri's --r-2xl composer. */
	.eff {
		position: absolute;
		right: 0;
		bottom: calc(100% + 8px);
		z-index: 21;
		width: min(284px, calc(100vw - 32px));
		padding: 12px 15px 14px;
		border-radius: 22px;
		border: 1px solid var(--border);
		background: var(--glass-strong);
		-webkit-backdrop-filter: var(--glass-blur);
		backdrop-filter: var(--glass-blur);
		box-shadow: var(--shadow-pop);
		transform-origin: bottom right;
		animation: pop-in var(--t-pop) var(--ease-enter);
	}
	.ehead {
		display: flex;
		align-items: center;
		gap: 7px;
		min-height: 22px;
		margin-bottom: 10px;
	}
	.eglyph-wrap {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 18px;
		height: 18px;
		flex-shrink: 0;
		color: var(--text);
	}
	.evalue {
		color: var(--text);
		font-size: 12.5px;
		font-weight: 600;
		line-height: 16px;
		flex-shrink: 0;
		transition: color 180ms var(--ease-out);
	}
	.evalue.is-max {
		color: var(--logo-light);
	}
	.edesc {
		flex: 1;
		min-width: 0;
		color: var(--dim2);
		font-size: 11px;
		line-height: 15px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* ---------- Aogiri 26px warm-ink / amber lantern capsule track ---------- */
	.capsule-track {
		position: relative;
		width: 100%;
		height: 26px;
		border-radius: 999px;
		background: var(--surface2);
		box-shadow: inset 0 0 0 1px var(--hairline);
		overflow: hidden;
		cursor: grab;
		touch-action: none;
		outline: none;
	}
	.capsule-track:active,
	.capsule-track.dragging {
		cursor: grabbing;
	}
	.capsule-track.disabled {
		opacity: 0.5;
		cursor: default;
	}
	.capsule-track:focus-visible {
		box-shadow:
			inset 0 0 0 1px var(--hairline),
			0 0 0 2px var(--brand);
	}
	.capsule-fill {
		position: absolute;
		left: 0;
		top: 0;
		bottom: 0;
		border-radius: 999px;
		background: linear-gradient(
			90deg,
			color-mix(in oklab, var(--accent) 72%, var(--bg)) 0%,
			var(--accent) 100%
		);
		opacity: 0;
		pointer-events: none;
		overflow: hidden;
		transition:
			opacity 160ms var(--ease-out),
			background 220ms var(--ease-out);
	}
	.capsule-fill.on {
		opacity: 1;
	}
	.capsule-fill.is-max {
		background: linear-gradient(
			90deg,
			color-mix(in oklab, var(--logo-light) 74%, var(--bg)) 0%,
			var(--logo-light) 60%,
			var(--logo-light-from) 100%
		);
	}
	.embers {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		pointer-events: none;
		transition: opacity 240ms var(--ease-out);
	}
	.embers.on {
		opacity: 1;
	}
	/* Precision vertical hairline micro-ticks seated inside the capsule. */
	.tick {
		position: absolute;
		top: 50%;
		width: 1.5px;
		height: 7px;
		border-radius: 999px;
		transform: translate(-50%, -50%);
		background: var(--border-strong);
		opacity: 0.65;
		pointer-events: none;
		transition:
			background 160ms var(--ease-out),
			opacity 160ms var(--ease-out);
	}
	.tick.lit {
		background: var(--on-accent);
		opacity: 0.36;
	}
	.tick.amber {
		background: rgba(255, 248, 236, 0.48);
		opacity: 0.72;
	}
	/* Aogiri tactile concentric thumb with subtle centered dot indicator. */
	.thumb {
		position: absolute;
		top: 50%;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--panel);
		box-shadow:
			0 1px 4px rgba(0, 0, 0, 0.3),
			inset 0 0 0 1px var(--border-strong);
		transform: translate(-50%, -50%) scale(1);
		pointer-events: none;
		transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	:global([data-theme='light']) .thumb {
		background: #fbfaf8;
		box-shadow:
			0 1px 4px rgba(28, 25, 23, 0.2),
			0 0 0 0.5px rgba(28, 25, 23, 0.14);
	}
	.thumb::after {
		content: '';
		position: absolute;
		top: 50%;
		left: 50%;
		width: 4.5px;
		height: 4.5px;
		border-radius: 50%;
		background: var(--accent);
		transform: translate(-50%, -50%);
		transition: background 180ms var(--ease-out);
	}
	.thumb.is-max::after {
		background: var(--logo-light);
	}
	.thumb.dragging {
		transform: translate(-50%, -50%) scale(1.06);
	}
</style>
