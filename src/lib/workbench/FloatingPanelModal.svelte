<script lang="ts">
	import type { Snippet } from 'svelte';
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import ColumnsIcon from 'phosphor-svelte/lib/ColumnsIcon';
	import RowsIcon from 'phosphor-svelte/lib/RowsIcon';
	import type PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import { overBrowser } from '$lib/browser.svelte';
	import { getLocale, t } from '$lib/i18n';

	let {
		title,
		icon: Icon,
		onDock,
		onClose,
		children
	}: {
		title: string;
		icon?: typeof PlusIcon;
		onDock: (target: 'side' | 'bottom') => void;
		onClose: () => void;
		children: Snippet;
	} = $props();

	const isEn = $derived(getLocale().startsWith('en'));
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && !e.defaultPrevented) {
			e.preventDefault();
			onClose();
		}
	}}
/>

<div class="fpm-overlay" use:overBrowser role="presentation">
	<button
		type="button"
		class="fpm-scrim"
		tabindex="-1"
		aria-label={t('common.close')}
		onclick={onClose}
	></button>
	<div class="fpm-dialog" role="dialog" aria-modal="true" aria-label={title}>
		<header class="fpm-head">
			<div class="fpm-title">
				{#if Icon}<span class="fpm-ico" aria-hidden="true"><Icon size={15} /></span>{/if}
				<span class="fpm-label">{title}</span>
			</div>
			<div class="fpm-acts">
				<button
					type="button"
					class="fpm-dock"
					title={isEn ? 'Dock to right' : '停靠右侧'}
					onclick={() => onDock('side')}
				>
					<ColumnsIcon size={13} />
					<span>{isEn ? 'Dock right' : '停靠右侧'}</span>
				</button>
				<button
					type="button"
					class="fpm-dock"
					title={isEn ? 'Dock to bottom' : '停靠下方'}
					onclick={() => onDock('bottom')}
				>
					<RowsIcon size={13} />
					<span>{isEn ? 'Dock bottom' : '停靠下方'}</span>
				</button>
				<button
					type="button"
					class="fpm-close"
					aria-label={t('common.close')}
					title={t('common.close')}
					onclick={onClose}
				>
					<XIcon size={15} />
				</button>
			</div>
		</header>
		<div class="fpm-body">
			{@render children()}
		</div>
	</div>
</div>

<style>
	.fpm-overlay {
		position: fixed;
		inset: 0;
		z-index: 65;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 24px;
	}
	.fpm-scrim {
		position: absolute;
		inset: 0;
		border: none;
		padding: 0;
		background: color-mix(in oklab, #000 42%, transparent);
		backdrop-filter: blur(4px);
		-webkit-backdrop-filter: blur(4px);
		cursor: default;
		animation: fpm-fade var(--t-fast) var(--ease-out);
	}
	.fpm-dialog {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		width: min(920px, 88vw);
		height: min(660px, 82vh);
		border-radius: var(--r-xl);
		border: 1px solid var(--border);
		background: var(--bg);
		box-shadow: var(--shadow-modal);
		overflow: hidden;
		animation: fpm-in var(--t-pop) var(--ease-enter);
	}
	.fpm-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		height: 44px;
		flex-shrink: 0;
		padding: 0 10px 0 16px;
		border-bottom: 1px solid var(--hairline);
		background: var(--rail);
	}
	.fpm-title {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		color: var(--text);
		font-size: var(--fs-sm);
		font-weight: 500;
	}
	.fpm-ico {
		display: inline-flex;
		color: var(--dim);
		flex-shrink: 0;
	}
	.fpm-label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.fpm-acts {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
	}
	.fpm-dock {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		height: 26px;
		padding: 0 9px;
		border: 1px solid var(--hairline);
		border-radius: var(--r-sm);
		background: var(--surface);
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-2xs);
		cursor: pointer;
		white-space: nowrap;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.fpm-dock:hover {
		background: var(--surface2);
		border-color: var(--border);
		color: var(--text);
	}
	.fpm-close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		margin-left: 4px;
		padding: 0;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--dim);
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.fpm-close:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.fpm-body {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}
	.fpm-body > :global(*) {
		flex: 1;
		min-height: 0;
	}
	@keyframes fpm-fade {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
	@keyframes fpm-in {
		from {
			opacity: 0;
			transform: scale(0.97) translateY(6px);
		}
		to {
			opacity: 1;
			transform: scale(1) translateY(0);
		}
	}
</style>
