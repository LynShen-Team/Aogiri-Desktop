<script lang="ts">
	import { onDestroy } from 'svelte';
	import ArrowLeftIcon from 'phosphor-svelte/lib/ArrowLeftIcon';
	import ArrowRightIcon from 'phosphor-svelte/lib/ArrowRightIcon';
	import ArrowClockwiseIcon from 'phosphor-svelte/lib/ArrowClockwiseIcon';
	import GlobeIcon from 'phosphor-svelte/lib/GlobeIcon';
	import SelectionIcon from 'phosphor-svelte/lib/SelectionIcon';
	import IconButton from '$lib/ui/IconButton.svelte';
	import { browser } from '$lib/browser.svelte';
	import { devServers, shortUrl } from '$lib/devServers.svelte';
	import { prefs } from '$lib/prefs.svelte';
	import { t } from '$lib/i18n';

	let placeholder = $state<HTMLElement | null>(null);
	let urlInput = $state(browser.url);

	// Follow real navigation in the URL bar (typing wins until nav happens
	// because this only rewrites when browser.url itself changes).
	$effect(() => {
		urlInput = browser.url;
	});

	function go(e: Event) {
		e.preventDefault();
		const u = urlInput.trim();
		if (u) browser.open(u);
	}

	// The native webview overlays this placeholder: keep its bounds synced via
	// ResizeObserver (on host, wrapper, canvas, and body), MutationObserver for
	// sibling banner shifts, plus window resize & capturing scroll listeners —
	// all coalesced into a single rAF so idle time costs zero CPU/reflows.
	$effect(() => {
		const el = placeholder;
		if (!el) return;
		const z = prefs.zoom;
		let frame = 0;
		const sync = () => {
			frame = 0;
			// CSS pixels; the native window is placed in window points, which
			// differ by the interface zoom.
			const r = el.getBoundingClientRect();
			browser.syncBounds({ x: r.left * z, y: r.top * z, w: r.width * z, h: r.height * z });
		};
		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(sync);
		};
		const ro = new ResizeObserver(schedule);
		ro.observe(el);
		if (el.parentElement) ro.observe(el.parentElement);
		const canvas = el.closest('.canvas');
		if (canvas && canvas !== el.parentElement) ro.observe(canvas);
		if (document.body) ro.observe(document.body);
		const mo = el.parentElement ? new MutationObserver(schedule) : null;
		if (mo && el.parentElement) mo.observe(el.parentElement, { childList: true });
		window.addEventListener('resize', schedule, { passive: true });
		window.addEventListener('scroll', schedule, { capture: true, passive: true });
		sync();
		return () => {
			cancelAnimationFrame(frame);
			ro.disconnect();
			mo?.disconnect();
			window.removeEventListener('resize', schedule);
			window.removeEventListener('scroll', schedule, { capture: true });
		};
	});

	// Closing the tab destroys the webview.
	onDestroy(() => {
		browser.close();
	});
</script>

<div class="bp">
	<form class="bar" onsubmit={go}>
		<div class="nav-cluster">
			<IconButton size="sm" type="button" onclick={() => browser.goBack()} label="back" title={t('dock.browser.back')}><ArrowLeftIcon size={14} /></IconButton>
			<IconButton size="sm" type="button" onclick={() => browser.goForward()} label="forward" title={t('dock.browser.forward')}><ArrowRightIcon size={14} /></IconButton>
			<IconButton size="sm" type="button" onclick={() => browser.reload()} label="reload" title={t('dock.browser.reload')}>
				<ArrowClockwiseIcon size={13} class={browser.loading ? 'spin' : undefined} />
			</IconButton>
		</div>
		<label class="url-wrap">
			<span class="url-ico" aria-hidden="true"><GlobeIcon size={13} /></span>
			<input
				class="url"
				bind:value={urlInput}
				placeholder={t('dock.browser.urlPlaceholder')}
				spellcheck="false"
				autocomplete="off"
				onfocus={(e) => (e.currentTarget as HTMLInputElement).select()}
			/>
		</label>
		<button
			type="button"
			class="pick"
			class:on={browser.picking}
			disabled={!browser.created}
			title={t('dock.browser.pick')}
			onclick={() => browser.setPicking(!browser.picking)}
		>
			<SelectionIcon size={14} />
		</button>
	</form>
	<!-- The servers the agents' commands started: one click opens one. -->
	{#if devServers.list.length}
		<div class="servers">
			<span class="slabel">{t('shell.devServer.list')}</span>
			{#each devServers.list as s (s.port)}
				<button type="button" class="server" class:current={browser.url.startsWith(s.url)} title={s.url} onclick={() => browser.open(s.url)}>{shortUrl(s.url)}</button>
			{/each}
		</div>
	{/if}
	{#if browser.picking}
		<div class="pickhint">{t('dock.browser.pickHint')}</div>
	{/if}
	{#if browser.error}
		<div class="loaderr" role="alert">
			<span>{browser.error}</span>
			<button type="button" onclick={() => browser.open(browser.url)}>{t('dock.browser.retry')}</button>
		</div>
	{/if}
	<div class="ph" bind:this={placeholder}>
		{#if !browser.created}
			<div class="empty">
				<span class="empty-ico" aria-hidden="true"><GlobeIcon size={20} weight="duotone" /></span>
				<p>{t('dock.browser.empty')}</p>
				<span>{t('dock.browser.emptyHint')}</span>
			</div>
		{/if}
	</div>
</div>

<style>
	.bp {
		display: flex;
		flex-direction: column;
		height: 100%;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 8px 10px;
		background: var(--bg);
		border-bottom: 1px solid var(--hairline);
		flex-shrink: 0;
	}
	.nav-cluster {
		display: inline-flex;
		align-items: center;
		gap: 1px;
		flex-shrink: 0;
	}
	.url-wrap {
		flex: 1;
		min-width: 0;
		height: 30px;
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 0 11px;
		border-radius: var(--r-full);
		background: var(--surface);
		border: 1px solid var(--hairline);
		cursor: text;
		transition:
			border-color var(--t-fast) var(--ease-out),
			background var(--t-fast) var(--ease-out);
	}
	.url-wrap:focus-within {
		background: var(--bg);
		border-color: color-mix(in oklab, var(--accent) 50%, var(--border));
	}
	.url-ico {
		display: inline-flex;
		align-items: center;
		color: var(--dim2);
		flex-shrink: 0;
	}
	.url {
		flex: 1;
		min-width: 0;
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
		color: var(--text);
		background: none;
		border: none;
		padding: 0;
		outline: none;
	}
	.url::placeholder {
		color: var(--dim2);
	}
	.pick {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		padding: 0;
		border: 1px solid transparent;
		border-radius: var(--r-md);
		background: none;
		color: var(--dim);
		cursor: pointer;
		flex-shrink: 0;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.pick:hover:not(:disabled) {
		background: var(--surface2);
		color: var(--text);
	}
	.pick.on {
		color: var(--accent-bright);
		background: var(--accent-soft);
	}
	.pick:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.pickhint {
		font-size: var(--fs-2xs);
		color: var(--accent-bright);
		background: var(--accent-soft);
		padding: 5px 10px;
		flex-shrink: 0;
	}
	.servers {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 5px 10px;
		border-bottom: 1px solid var(--hairline);
		overflow-x: auto;
		flex-shrink: 0;
	}
	.slabel {
		flex-shrink: 0;
		color: var(--dim2);
		font-size: var(--fs-2xs);
	}
	.server {
		flex-shrink: 0;
		padding: 2px 7px;
		border: 1px solid var(--border);
		border-radius: var(--r-sm);
		background: none;
		color: var(--dim);
		font-family: var(--font-mono);
		font-size: var(--fs-2xs);
		cursor: pointer;
		transition:
			color var(--t-fast) var(--ease-base),
			border-color var(--t-fast) var(--ease-base);
	}
	.server:hover,
	.server.current {
		color: var(--text);
		border-color: var(--border-strong);
	}
	/* A page that would not load: the --err dot, why, and 重试. */
	.loaderr {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 10px;
		border-bottom: 1px solid var(--hairline);
		color: var(--text);
		font-size: var(--fs-xs);
		flex-shrink: 0;
	}
	.loaderr span {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.loaderr span::before {
		content: '';
		display: inline-block;
		width: 6px;
		height: 6px;
		margin-right: 7px;
		border-radius: 50%;
		background: var(--err);
		vertical-align: 1px;
	}
	.loaderr button {
		flex-shrink: 0;
		padding: 2px 8px;
		border: 1px solid var(--border);
		border-radius: var(--r-sm);
		background: none;
		color: var(--dim);
		font: inherit;
		cursor: pointer;
	}
	.loaderr button:hover {
		color: var(--text);
		background: var(--surface2);
	}
	.ph {
		flex: 1;
		min-height: 0;
		position: relative;
		background: var(--bg);
	}
	.empty {
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 20px;
		color: var(--dim2);
		text-align: center;
	}
	.empty-ico {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		margin-bottom: 4px;
		border-radius: var(--r-full);
		background: var(--surface);
		border: 1px solid var(--hairline);
		color: var(--dim);
	}
	.empty p {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--dim);
	}
	.empty span {
		font-size: var(--fs-xs);
	}
</style>
