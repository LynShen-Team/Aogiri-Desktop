<script lang="ts">
	import { t } from '$lib/i18n';
	import type { ThemePref } from '$lib/theme.svelte';

	let {
		value,
		onChange
	}: {
		value: ThemePref;
		onChange: (next: ThemePref) => void;
	} = $props();

	const ITEMS = $derived([
		{ value: 'system' as const, label: t('settings.themeSystem') },
		{ value: 'light' as const, label: t('settings.themeLight') },
		{ value: 'dark' as const, label: t('settings.themeDark') }
	]);

	function onKey(e: KeyboardEvent, idx: number) {
		let next = -1;
		if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % ITEMS.length;
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + ITEMS.length) % ITEMS.length;
		if (next < 0) return;
		e.preventDefault();
		const target = ITEMS[next];
		if (!target) return;
		onChange(target.value);
		const el = (e.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next];
		el?.focus();
	}
</script>

<div class="theme-grid" role="radiogroup" aria-label={t('settings.theme')}>
	{#each ITEMS as item, i (item.value)}
		{@const active = value === item.value}
		<button
			type="button"
			class="theme-opt"
			class:active
			role="radio"
			aria-checked={active}
			tabindex={active ? 0 : -1}
			onclick={() => onChange(item.value)}
			onkeydown={(e) => onKey(e, i)}
		>
			<span class="thumb {item.value}" aria-hidden="true">
				{#if item.value === 'system'}
					<span class="half half-light">
						<span class="m-rail">
							<span class="m-nav"></span>
							<span class="m-nav s"></span>
						</span>
						<span class="m-canvas">
							<span class="m-line w1"></span>
							<span class="m-line w2"></span>
							<span class="m-composer"></span>
						</span>
					</span>
					<span class="half half-dark">
						<span class="m-rail">
							<span class="m-nav"></span>
							<span class="m-nav s"></span>
						</span>
						<span class="m-canvas">
							<span class="m-line w1"></span>
							<span class="m-line w2"></span>
							<span class="m-composer"></span>
						</span>
					</span>
				{:else}
					<span class="full full-{item.value}">
						<span class="m-rail">
							<span class="m-mark"></span>
							<span class="m-nav"></span>
							<span class="m-nav s"></span>
						</span>
						<span class="m-canvas">
							<span class="m-line w1"></span>
							<span class="m-line w2"></span>
							<span class="m-composer"></span>
						</span>
					</span>
				{/if}
			</span>
			<span class="lbl">{item.label}</span>
		</button>
	{/each}
</div>

<style>
	.theme-grid {
		display: flex;
		align-items: flex-start;
		gap: 16px;
		max-width: 360px;
	}
	.theme-opt {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		padding: 0;
		border: none;
		background: none;
		color: var(--dim);
		font: inherit;
		cursor: pointer;
		outline: none;
	}
	.theme-opt:hover .lbl {
		color: var(--text);
	}
	.thumb {
		position: relative;
		width: 100%;
		height: 64px;
		border-radius: var(--r-md);
		overflow: hidden;
		display: flex;
		box-shadow: 0 0 0 1px var(--border);
		transition:
			box-shadow 180ms cubic-bezier(0.22, 1, 0.36, 1),
			transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.theme-opt:active .thumb {
		transform: scale(0.97);
	}
	.theme-opt.active .thumb {
		box-shadow:
			0 0 0 2px var(--bg),
			0 0 0 3.5px var(--accent);
	}
	.theme-opt:focus-visible .thumb {
		box-shadow:
			0 0 0 2px var(--bg),
			0 0 0 3.5px var(--brand);
	}
	.full,
	.half {
		display: flex;
		height: 100%;
	}
	.full {
		width: 100%;
	}
	.half {
		width: 50%;
		overflow: hidden;
	}
	/* Authentic miniature Aogiri warm-paper Light & obsidian Dark palettes. */
	.full-light,
	.half-light {
		--p-rail: #f0efeb;
		--p-bg: #f6f5f2;
		--p-div: #e0ded9;
		--p-ink: rgba(26, 25, 23, 0.16);
		--p-comp: #fbfaf8;
	}
	.full-dark,
	.half-dark {
		--p-rail: #141414;
		--p-bg: #1a1a1a;
		--p-div: #2a2a2a;
		--p-ink: rgba(236, 236, 236, 0.18);
		--p-comp: #262626;
	}
	.half-dark {
		border-left: 1px solid var(--border);
	}
	.m-rail {
		width: 28%;
		background: var(--p-rail);
		border-right: 1px solid var(--p-div);
		padding: 10px 5px;
		display: flex;
		flex-direction: column;
		gap: 5px;
		flex-shrink: 0;
	}
	.half .m-rail {
		width: 34%;
		padding: 10px 4px;
	}
	.m-mark {
		width: 8px;
		height: 8px;
		border-radius: 3px;
		background: var(--p-ink);
		margin-bottom: 2px;
	}
	.m-nav {
		height: 3px;
		width: 100%;
		border-radius: 2px;
		background: var(--p-ink);
	}
	.m-nav.s {
		width: 68%;
	}
	.m-canvas {
		flex: 1;
		background: var(--p-bg);
		padding: 12px 9px 9px;
		display: flex;
		flex-direction: column;
		gap: 5px;
		min-width: 0;
	}
	.half .m-canvas {
		padding: 12px 5px 9px;
	}
	.m-line {
		height: 4px;
		border-radius: 2px;
		background: var(--p-ink);
	}
	.m-line.w1 {
		width: 78%;
	}
	.m-line.w2 {
		width: 52%;
	}
	.m-composer {
		margin-top: auto;
		height: 13px;
		width: 100%;
		border-radius: 999px;
		background: var(--p-comp);
		box-shadow: inset 0 0 0 1px var(--p-div);
	}
	.lbl {
		font-size: var(--fs-xs);
		line-height: 16px;
		font-weight: 450;
		color: var(--dim);
		transition: color var(--t-fast) var(--ease-out);
	}
	.theme-opt.active .lbl {
		color: var(--text);
		font-weight: 500;
	}
</style>
