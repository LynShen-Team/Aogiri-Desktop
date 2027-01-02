<script lang="ts">
	// Single-instance position:fixed floating conversation dock shown when the
	// user maximizes a non-chat panel (Web Preview, Browser, Git, Editor, Files,
	// Terminal). Collapsed = sleek 1-line corner pill; expanded = 520px floating
	// drawer into which Mosaic physically portals the exact same live ChatPane
	// DOM node — zero remounting, zero state loss!
	import ArrowsInIcon from 'phosphor-svelte/lib/ArrowsInIcon';
	import CaretDownIcon from 'phosphor-svelte/lib/CaretDownIcon';
	import ChatCircleTextIcon from 'phosphor-svelte/lib/ChatCircleTextIcon';
	import DotsSixVerticalIcon from 'phosphor-svelte/lib/DotsSixVerticalIcon';
	import SquareIcon from 'phosphor-svelte/lib/SquareIcon';
	import SessionMark from '$lib/SessionMark.svelte';
	import { overBrowser } from '$lib/browser.svelte';
	import { sessionStatus } from '$lib/sessionStatus';
	import { shownTitle, type ChatState } from '$lib/chat.svelte';
	import { t } from '$lib/i18n';
	import { floatingChatSnippet, nearestCorner, type CornerAnchor } from './floatingChat';

	let {
		chat,
		slotEl = $bindable<HTMLElement | null>(null),
		expanded = $bindable(false),
		onStop,
		onRestoreSplit
	}: {
		chat: ChatState;
		/** Bound container into which Mosaic portals the live ChatPane DOM node when expanded. */
		slotEl?: HTMLElement | null;
		expanded?: boolean;
		onStop?: () => void;
		/** Unmaximize the full-view side panel and return to split tiling. */
		onRestoreSplit?: () => void;
	} = $props();

	let corner = $state<CornerAnchor>('bottom-right');
	let dragPos = $state<{ x: number; y: number } | null>(null);
	let dragged = false;
	let dockEl = $state<HTMLElement | null>(null);

	const status = $derived(sessionStatus(chat));
	const title = $derived(shownTitle(chat.title));
	const snippet = $derived(floatingChatSnippet(chat.messages));

	// Clear slotEl whenever collapsed so Mosaic returns ChatPane to its leaf slot.
	$effect(() => {
		if (!expanded) slotEl = null;
	});

	function startDrag(e: PointerEvent) {
		if (e.button !== 0 || !dockEl) return;
		if ((e.target as HTMLElement | null)?.closest('button.fch-act')) return;
		const rect = dockEl.getBoundingClientRect();
		const offsetX = e.clientX - rect.left;
		const offsetY = e.clientY - rect.top;
		const startX = e.clientX;
		const startY = e.clientY;
		dragged = false;

		const move = (ev: PointerEvent) => {
			if (!dragged && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return;
			dragged = true;
			const maxX = Math.max(12, window.innerWidth - rect.width - 12);
			const maxY = Math.max(12, window.innerHeight - rect.height - 12);
			dragPos = {
				x: Math.min(Math.max(12, ev.clientX - offsetX), maxX),
				y: Math.min(Math.max(12, ev.clientY - offsetY), maxY)
			};
		};
		const up = (ev: PointerEvent) => {
			window.removeEventListener('pointermove', move);
			window.removeEventListener('pointerup', up);
			if (dragged && dragPos) {
				const cx = dragPos.x + rect.width / 2;
				const cy = dragPos.y + rect.height / 2;
				corner = nearestCorner(cx, cy, window.innerWidth, window.innerHeight);
			}
			dragPos = null;
			// Suppress click toggle right after a corner drag.
			if (dragged) {
				ev.preventDefault();
				setTimeout(() => (dragged = false), 0);
			}
		};
		window.addEventListener('pointermove', move);
		window.addEventListener('pointerup', up);
	}

	function toggleExpand() {
		if (dragged) return;
		expanded = !expanded;
	}
</script>

<div
	use:overBrowser
	bind:this={dockEl}
	class="fch {corner}"
	class:expanded
	class:dragging={!!dragPos}
	style:left={dragPos ? `${dragPos.x}px` : undefined}
	style:top={dragPos ? `${dragPos.y}px` : undefined}
	style:right={dragPos ? 'auto' : undefined}
	style:bottom={dragPos ? 'auto' : undefined}
>
	{#if expanded}
		<div class="fch-drawer" role="region" aria-label={title}>
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="fch-head" onpointerdown={startDrag}>
				<span class="fch-grip" aria-hidden="true"><DotsSixVerticalIcon size={13} /></span>
				<SessionMark {status} compact />
				<span class="fch-title">{title}</span>
				<div class="fch-acts">
					{#if onRestoreSplit}
						<button
							type="button"
							class="fch-act"
							title={t('dock.mosaic.restore')}
							aria-label={t('dock.mosaic.restore')}
							onclick={onRestoreSplit}
						>
							<ArrowsInIcon size={13} />
						</button>
					{/if}
					<button
						type="button"
						class="fch-act"
						title={t('common.close')}
						aria-label={t('common.close')}
						onclick={() => (expanded = false)}
					>
						<CaretDownIcon size={13} />
					</button>
				</div>
			</div>
			<div class="fch-body" bind:this={slotEl}></div>
		</div>
	{:else}
		<div class="fch-pill" onpointerdown={startDrag} role="presentation">
			<button type="button" class="fch-pill-main" onclick={toggleExpand} title={title}>
				<span class="fch-ico" aria-hidden="true"><ChatCircleTextIcon size={14} /></span>
				<SessionMark {status} compact />
				<span class="fch-pill-text">
					{#if chat.busy}
						{snippet || title}
					{:else}
						{snippet || title}
					{/if}
				</span>
			</button>
			{#if chat.busy && onStop}
				<button
					type="button"
					class="fch-act fch-stop"
					title={t('chat.stopTitle')}
					aria-label={t('chat.stopTitle')}
					onclick={(e) => {
						e.stopPropagation();
						onStop?.();
					}}
				>
					<SquareIcon size={10} weight="fill" />
				</button>
			{/if}
			{#if onRestoreSplit}
				<button
					type="button"
					class="fch-act"
					title={t('dock.mosaic.restore')}
					aria-label={t('dock.mosaic.restore')}
					onclick={(e) => {
						e.stopPropagation();
						onRestoreSplit?.();
					}}
				>
					<ArrowsInIcon size={13} />
				</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.fch {
		position: fixed;
		z-index: 45;
		transition:
			transform var(--t-med) var(--ease-out),
			opacity var(--t-fast) var(--ease-out);
	}
	.fch.dragging {
		transition: none;
		user-select: none;
	}
	.fch.bottom-right {
		right: 18px;
		bottom: 18px;
	}
	.fch.bottom-left {
		left: 18px;
		bottom: 18px;
	}
	.fch.top-right {
		right: 18px;
		top: 52px;
	}
	.fch.top-left {
		left: 18px;
		top: 52px;
	}

	/* Collapsed sleek 1-line floating prompt bar / pill. */
	.fch-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		max-width: min(360px, calc(100vw - 36px));
		height: 38px;
		padding: 0 6px 0 4px;
		border: 1px solid var(--border);
		border-radius: var(--r-full);
		background: var(--panel);
		box-shadow: var(--shadow-pop);
		cursor: grab;
	}
	.fch.dragging .fch-pill {
		cursor: grabbing;
	}
	.fch-pill-main {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		height: 100%;
		padding: 0 8px;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
	}
	.fch-ico {
		display: inline-flex;
		flex-shrink: 0;
		color: var(--dim);
	}
	.fch-pill-text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--dim);
	}
	.fch-pill-main:hover .fch-pill-text {
		color: var(--text);
	}

	/* Expanded 520px floating chat drawer hosting the live ChatPane node. */
	.fch-drawer {
		display: flex;
		flex-direction: column;
		width: min(520px, calc(100vw - 36px));
		height: min(640px, calc(100vh - 88px));
		border: 1px solid var(--border);
		border-radius: var(--r-xl);
		background: var(--bg);
		box-shadow: var(--shadow-modal);
		overflow: hidden;
	}
	.fch-head {
		display: flex;
		align-items: center;
		gap: 8px;
		height: 38px;
		padding: 0 10px;
		border-bottom: 1px solid var(--divider);
		background: var(--rail);
		cursor: grab;
		flex-shrink: 0;
	}
	.fch.dragging .fch-head {
		cursor: grabbing;
	}
	.fch-grip {
		display: inline-flex;
		color: var(--dim2);
		flex-shrink: 0;
	}
	.fch-title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--fs-xs);
		font-weight: 500;
		color: var(--text);
	}
	.fch-acts {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		flex-shrink: 0;
	}
	.fch-act {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		padding: 0;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--dim);
		cursor: pointer;
		flex-shrink: 0;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.fch-act:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.fch-stop {
		border-radius: var(--r-full);
		background: var(--accent);
		color: var(--on-accent);
	}
	.fch-stop:hover {
		background: var(--accent-bright);
		color: var(--on-accent);
	}
	.fch-body {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		--chat-pad: 16px;
	}
	.fch-body > :global(*) {
		flex: 1;
		min-height: 0;
	}

	@media (prefers-reduced-motion: reduce) {
		.fch {
			transition: none;
		}
	}
</style>
