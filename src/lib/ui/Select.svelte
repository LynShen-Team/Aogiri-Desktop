<script lang="ts">
	import { overBrowser } from '$lib/browser.svelte';
	import { popOut } from '$lib/ui/motion';
	import CheckIcon from 'phosphor-svelte/lib/CheckIcon';
	import type { Snippet } from 'svelte';
	import { t } from '$lib/i18n';

	type Opt = { value: string; label?: string; group?: string } & Record<string, unknown>;
	let {
		value = $bindable(),
		options,
		placeholder = '',
		disabled = false,
		item,
		onChange
	}: {
		value: string;
		options: Opt[];
		placeholder?: string;
		disabled?: boolean;
		item?: Snippet<[Opt]>;
		onChange?: (value: string) => void;
	} = $props();

	let open = $state(false);
	const sel = $derived(options.find((o) => o.value === value));
	function pick(v: string) {
		value = v;
		open = false;
		onChange?.(v);
	}
</script>

<div class="select">
	<button class="trigger" class:open {disabled} onclick={() => (open = !open)}>
		<span class="cur">
			{#if sel}
				{#if item}{@render item(sel)}{:else}{sel.label ?? sel.value}{/if}
			{:else}
				<span class="ph">{placeholder || t('common.select')}</span>
			{/if}
		</span>
		<span class="chev" class:up={open} aria-hidden="true">
			<svg width="11" height="12" viewBox="0 0 11 12" fill="none">
				<path d="M2.75 4.25L5.5 1.5L8.25 4.25" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
				<path d="M2.75 7.75L5.5 10.5L8.25 7.75" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
			</svg>
		</span>
	</button>
	{#if open}
		<button class="backdrop" aria-label={t('common.close')} onclick={() => (open = false)}></button>
		<div use:overBrowser class="menu" out:popOut|global>
			{#each options as o, i (o.value)}
				{#if o.group && (i === 0 || options[i - 1]?.group !== o.group)}
					<div class="opt-group">{o.group}</div>
				{/if}
				<button class="opt" class:on={o.value === value} onclick={() => pick(o.value)}>
					<span class="opt-c">{#if item}{@render item(o)}{:else}{o.label ?? o.value}{/if}</span>
					{#if o.value === value}<CheckIcon size={14} class="opt-chk" />{/if}
				</button>
			{/each}
			{#if options.length === 0}<div class="opt-empty">{t('shell.noOptions')}</div>{/if}
		</div>
	{/if}
</div>

<style>
	.select {
		position: relative;
		width: 100%;
	}
	/* Aogiri editorial select trigger with crisp double-chevron indicator. */
	.trigger {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-width: 108px;
		min-height: 28px;
		padding: 3px 8px 3px 10px;
		background: var(--surface2);
		border: 1px solid var(--border);
		border-radius: var(--r-sm);
		color: var(--text);
		font-size: 12.5px;
		line-height: 18px;
		cursor: pointer;
		text-align: left;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out);
	}
	:global([data-theme='light']) .trigger {
		background: var(--panel);
	}
	.trigger:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.trigger:hover:not(:disabled),
	.trigger.open {
		border-color: var(--border-strong);
	}
	.trigger:focus-visible {
		outline: 2px solid var(--brand);
		outline-offset: 1px;
	}
	.cur {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 8px;
		overflow: hidden;
		white-space: nowrap;
	}
	.ph {
		color: var(--dim2);
	}
	.chev {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 18px;
		margin-right: -2px;
		border-radius: 4px;
		color: var(--dim);
		flex-shrink: 0;
		transition: color var(--t-fast) var(--ease-out);
	}
	.trigger.open .chev,
	.trigger:hover:not(:disabled) .chev {
		color: var(--text);
	}
	.backdrop {
		position: fixed;
		inset: 0;
		background: none;
		border: none;
		z-index: 30;
		cursor: default;
	}
	/* Frosted Aogiri popover menu surface. */
	.menu {
		position: absolute;
		top: calc(100% + 5px);
		right: 0;
		left: auto;
		min-width: max(100%, 144px);
		width: max-content;
		max-width: min(320px, calc(100vw - 32px));
		z-index: 31;
		max-height: 240px;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 4px;
		background: var(--glass-strong);
		-webkit-backdrop-filter: var(--glass-blur);
		backdrop-filter: var(--glass-blur);
		border-radius: var(--r-lg);
		box-shadow: var(--shadow-pop);
		transform-origin: top left;
		animation: pop-in var(--t-pop) var(--ease-enter);
	}
	.opt {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		min-height: 26px;
		padding: 3px 8px;
		border: none;
		background: none;
		color: var(--text);
		font-size: 12.5px;
		line-height: 18px;
		border-radius: var(--r-md);
		cursor: pointer;
		text-align: left;
		transition: background var(--t-fast) var(--ease-out);
	}
	.opt-group {
		padding: 6px 8px 2px;
		color: var(--dim2);
		font-size: var(--fs-xs);
		font-weight: 600;
		line-height: 16px;
	}
	.opt-group:not(:first-child) {
		margin-top: 3px;
		border-top: 1px solid var(--hairline);
	}
	.opt:hover,
	.opt.on {
		background: var(--surface2);
		color: var(--text);
	}
	.opt.on {
		font-weight: 500;
	}
	.opt-c {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 8px;
		overflow: hidden;
		white-space: nowrap;
	}
	:global(.opt-chk) {
		color: var(--text);
		flex-shrink: 0;
	}
	.opt-empty {
		padding: 10px;
		font-size: var(--fs-xs);
		color: var(--dim2);
		text-align: center;
	}
</style>
