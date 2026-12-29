<script lang="ts">
	import ArrowCircleDownIcon from 'phosphor-svelte/lib/ArrowCircleDownIcon';
	import GearSixIcon from 'phosphor-svelte/lib/GearSixIcon';
	import { t } from '$lib/i18n';

	// Calm Antigravity-style Settings entry pinned to the bottom of the sidebar.
	// Legacy account props remain accepted so callers and AccountCard tests stay intact.
	let {
		loggedIn: _loggedIn,
		collapsed = false,
		updateAvailable = false,
		onManageAccount: _onManageAccount,
		onPurchase: _onPurchase,
		onSettings,
		onUpdate,
		onLoggedOut: _onLoggedOut,
		onCardOpenChange: _onCardOpenChange = () => {}
	}: {
		loggedIn: boolean;
		collapsed?: boolean;
		updateAvailable?: boolean;
		onManageAccount: () => void;
		onPurchase?: () => void;
		onSettings: () => void;
		onUpdate: () => void;
		onLoggedOut: () => void;
		onCardOpenChange?: (open: boolean) => void;
	} = $props();
</script>

<div class="sb-foot" class:collapsed>
	<button
		type="button"
		class="settings-row"
		aria-label={t('settings.title')}
		data-tip={collapsed ? t('settings.title') : undefined}
		data-tip-side="right"
		onclick={onSettings}
	>
		<span class="ico">
			<GearSixIcon size={17} />
			{#if updateAvailable}<span class="dot" aria-hidden="true"></span>{/if}
		</span>
		<span class="label">{t('settings.title')}</span>
	</button>
	{#if updateAvailable}
		<button
			type="button"
			class="upd"
			inert={collapsed}
			title={t('shell.updateAvailable')}
			aria-label={t('shell.updateAvailable')}
			onclick={onUpdate}
		>
			<ArrowCircleDownIcon size={16} />
		</button>
	{/if}
</div>

<style>
	.sb-foot {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 6px 8px 10px;
		flex-shrink: 0;
		border-top: 1px solid var(--hairline);
	}
	.settings-row {
		position: relative;
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 8px;
		height: 34px;
		padding: 0 8px 0 0;
		border: none;
		border-radius: var(--r-md);
		background: none;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-sm);
		font-weight: 500;
		text-align: left;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.settings-row:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.settings-row:focus-visible {
		outline: 2px solid var(--brand);
		outline-offset: -2px;
	}
	.ico {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		flex-shrink: 0;
		color: inherit;
	}
	.ico :global(svg) {
		transition: transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.settings-row:hover .ico :global(svg) {
		transform: rotate(65deg);
	}
	.label {
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		transition: opacity var(--t-med) var(--ease-base) 40ms;
	}
	.collapsed .label {
		opacity: 0;
		transition: opacity var(--t-fast) var(--ease-base);
	}
	.dot {
		position: absolute;
		top: -1px;
		right: 9px;
		width: 6px;
		height: 6px;
		border-radius: var(--r-full);
		background: var(--warn);
		box-shadow: 0 0 0 2px var(--sidebar);
		opacity: 0;
		transition: opacity var(--t-fast) var(--ease-out);
	}
	.collapsed .dot {
		opacity: 1;
	}
	.upd {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		flex-shrink: 0;
		padding: 0;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--warn);
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			opacity var(--t-fast) var(--ease-out);
	}
	.upd :global(svg) {
		transition: transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.upd:hover {
		background: var(--surface2);
	}
	.upd:hover :global(svg) {
		transform: translateY(1.5px);
	}
	.collapsed .upd {
		opacity: 0;
		pointer-events: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.settings-row:hover .ico :global(svg),
		.upd:hover :global(svg) {
			transform: none;
		}
	}
</style>
