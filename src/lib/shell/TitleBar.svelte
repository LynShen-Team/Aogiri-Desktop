<script lang="ts">
	import { overBrowser } from '$lib/browser.svelte';
	import { onMount, type Snippet } from 'svelte';
	import SidebarSimpleIcon from 'phosphor-svelte/lib/SidebarSimpleIcon';
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import MinusIcon from 'phosphor-svelte/lib/MinusIcon';
	import SquareIcon from 'phosphor-svelte/lib/SquareIcon';
	import CopyIcon from 'phosphor-svelte/lib/CopyIcon';
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import PushPinIcon from 'phosphor-svelte/lib/PushPinIcon';
	import { getCurrentWindow } from '@tauri-apps/api/window';
	import { t } from '$lib/i18n';
	import { withShortcut } from '$lib/shortcuts';
	import PopMenu, { type PopMenuItem } from '$lib/ui/PopMenu.svelte';

	// The window's title bar (design.md, "Title bar"): 38px across the full
	// width with no fill of its own, so the frame tone shows. The traffic
	// lights (macOS) and the navigator toggle over the navigator, then the
	// title of what is in front, aligned with the canvas, and the canvas
	// actions (plus the drawn window controls on Windows/Linux).
	let {
		leftWidth,
		resizing = false,
		sidebarOpen,
		onToggleSidebar,
		showToggle = true,
		heading = false,
		title = '',
		subtitle = '',
		addOptions = [],
		onAdd,
		quickTools = [],
		onToggleTool,
		onTogglePin,
		actions
	}: {
		/** Width of the columns left of the canvas; the title starts past them. */
		leftWidth: number;
		/** The sidebar is being dragged: follow it without easing. */
		resizing?: boolean;
		/** The sidebar is expanded (not the icon rail). */
		sidebarOpen: boolean;
		onToggleSidebar: () => void;
		/** Hide the toggle on full-window surfaces (the welcome screen). */
		showToggle?: boolean;
		/** The title is the view's heading (h1): a conversation in front, whose
		 *  canvas has no page title of its own. */
		heading?: boolean;
		title?: string;
		subtitle?: string;
		/** Panels that can be opened next to the focused one. */
		addOptions?: { key: string; label: string; icon?: PopMenuItem['icon']; group?: string; primary?: boolean; pinned?: boolean; active?: boolean }[];
		onAdd?: (key: string) => void;
		/** Dynamic workbench tools (pinned, open, or with active session data). */
		quickTools?: { key: string; label: string; icon?: PopMenuItem['icon']; active?: boolean; live?: boolean }[];
		onToggleTool?: (key: string) => void;
		/** Pin / unpin a panel to the title bar dock (keeps popover open). */
		onTogglePin?: (key: string) => void;
		/** Extra actions for the session in front (e.g. continue in the TUI). */
		actions?: Snippet;
	} = $props();

	let menuOpen = $state(false);
	const primaryAdd = $derived(addOptions.filter((o) => o.primary));
	const addGroups = $derived.by(() => {
		const map = new Map<string, typeof addOptions>();
		for (const o of addOptions) {
			if (o.primary) continue;
			const g = o.group ?? '';
			const list = map.get(g) ?? [];
			list.push(o);
			map.set(g, list);
		}
		return [...map.entries()].map(([name, items]) => ({ name, items }));
	});
	const hasGroupedGrid = $derived(addGroups.some((g) => g.name && g.items.length > 0));

	// Windows and Linux run without the system title bar (decorations off in
	// tauri.windows/linux.conf.json), so the window controls are drawn here.
	// macOS keeps its native traffic lights.
	const drawnControls =
		typeof document !== 'undefined' && document.documentElement.dataset.os !== 'macos';
	let maximized = $state(false);
	onMount(() => {
		if (!drawnControls || !('__TAURI_INTERNALS__' in window)) return;
		const win = getCurrentWindow();
		const sync = () => win.isMaximized().then((m) => (maximized = m)).catch(() => {});
		sync();
		const unlisten = win.onResized(sync);
		return () => {
			unlisten.then((f) => f());
		};
	});
	const win = () => getCurrentWindow();
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && menuOpen) {
			e.preventDefault();
			menuOpen = false;
		}
	}}
/>

<header class="titlebar" data-tauri-drag-region>
	<div class="lead" class:resizing style:width="calc({leftWidth}px * var(--ui-zoom, 1))" data-tauri-drag-region>
		{#if showToggle}
			<button
				class="tb-btn sb-toggle"
				title={withShortcut(t(sidebarOpen ? 'shell.sidebarCollapse' : 'shell.sidebarExpand'), 'sidebar')}
				aria-label={t(sidebarOpen ? 'shell.sidebarCollapse' : 'shell.sidebarExpand')}
				aria-expanded={sidebarOpen}
				onclick={onToggleSidebar}><SidebarSimpleIcon size={16} /></button
			>
		{/if}
	</div>
	<svelte:element this={heading ? 'h1' : 'div'} class="title" data-tauri-drag-region>
		{#if title}<span class="t">{title}</span>{/if}
		{#if subtitle}<span class="s">{subtitle}</span>{/if}
	</svelte:element>
	<div class="acts">
		{#if actions}{@render actions()}{/if}
		{#if quickTools.length}
			<div class="tool-dock" role="toolbar" aria-label={t('shell.addPanel')}>
				{#each quickTools as tool (tool.key)}
					{@const Icon = tool.icon}
					<button
						type="button"
						class="td-btn"
						class:on={tool.active}
						class:live={tool.live && !tool.active}
						aria-pressed={!!tool.active}
						title={tool.label}
						aria-label={tool.label}
						onclick={() => onToggleTool?.(tool.key)}
					>
						{#if Icon}<Icon size={15} weight={tool.active ? 'fill' : 'regular'} />{/if}
						{#if tool.active}
							<span class="td-dot" aria-hidden="true"></span>
						{:else if tool.live}
							<span class="td-dot live" aria-hidden="true"></span>
						{/if}
					</button>
				{/each}
			</div>
		{/if}
		{#if addOptions.length}
			<button class="tb-btn add-trigger" class:open={menuOpen} title={t('shell.addPanel')} aria-label={t('shell.addPanel')} aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}
				><PlusIcon size={16} /></button
			>
			{#if menuOpen}
				{#if hasGroupedGrid}
					<button type="button" class="add-backdrop" aria-label={t('common.close')} tabindex="-1" onclick={() => (menuOpen = false)}></button>
					<div use:overBrowser class="add-pop" role="menu" aria-label={t('shell.addPanel')}>
						{#each primaryAdd as item (item.key)}
							{@const Icon = item.icon}
							<button
								type="button"
								class="add-primary"
								role="menuitem"
								onclick={() => {
									menuOpen = false;
									onAdd?.(item.key);
								}}
							>
								{#if Icon}<Icon size={14} />{/if}
								<span>{item.label}</span>
							</button>
						{/each}
						{#each addGroups as g, gi (g.name || gi)}
							{#if gi > 0 || primaryAdd.length > 0}<div class="add-sep"></div>{/if}
							{#if g.name}<div class="add-glabel">{g.name}</div>{/if}
							<div class="add-grid">
								{#each g.items as item (item.key)}
									{@const Icon = item.icon}
									<div class="add-tile-wrap" class:pinned={item.pinned}>
										<button
											type="button"
											class="add-tile"
											class:active={item.active}
											role="menuitem"
											onclick={() => {
												menuOpen = false;
												onAdd?.(item.key);
											}}
										>
											{#if Icon}<Icon size={14} weight={item.active ? 'fill' : 'regular'} />{/if}
											<span>{item.label}</span>
										</button>
										{#if onTogglePin}
											<button
												type="button"
												class="add-pin"
												class:on={item.pinned}
												aria-pressed={!!item.pinned}
												title={item.pinned ? '从顶栏取消固定' : '固定到顶栏'}
												aria-label={item.pinned ? `从顶栏取消固定 ${item.label}` : `固定 ${item.label} 到顶栏`}
												onclick={(e) => {
													e.stopPropagation();
													onTogglePin(item.key);
												}}
											>
												<PushPinIcon size={12} weight={item.pinned ? 'fill' : 'regular'} />
											</button>
										{/if}
									</div>
								{/each}
							</div>
						{/each}
					</div>
				{:else}
					<PopMenu
						items={addOptions.map((o) => ({ key: o.key, label: o.label, icon: o.icon, group: o.group }))}
						onSelect={(key) => {
							menuOpen = false;
							onAdd?.(key);
						}}
						onClose={() => (menuOpen = false)}
					/>
				{/if}
			{/if}
		{/if}
	</div>
	{#if drawnControls}
		<div class="winctl">
			<button class="wc" title={t('shell.window.minimize')} aria-label={t('shell.window.minimize')} onclick={() => win().minimize()}><MinusIcon size={16} /></button>
			<button
				class="wc"
				title={maximized ? t('shell.window.restore') : t('shell.window.maximize')}
				aria-label={maximized ? t('shell.window.restore') : t('shell.window.maximize')}
				onclick={() => win().toggleMaximize()}
			>
				{#if maximized}<CopyIcon size={13} />{:else}<SquareIcon size={12} />{/if}
			</button>
			<button class="wc close" title={t('shell.window.close')} aria-label={t('shell.window.close')} onclick={() => win().close()}><XIcon size={16} /></button>
		</div>
	{/if}
</header>

<style>
	.titlebar {
		/* Not zoomed with the rest of the interface: the traffic lights over
		   it are the system's and keep their size and place. The widths it
		   is given (leftWidth) are the zoomed page's, so they scale up again. */
		zoom: calc(1 / var(--ui-zoom, 1));
		position: relative;
		display: flex;
		align-items: center;
		height: 38px;
		flex-shrink: 0;
		padding-right: 8px;
		background: transparent;
		user-select: none;
	}
	/* Over the navigator, as wide as it is (or as its own contents). The
	   toggle sits on the collapsed rail's centre line; on macOS the traffic
	   lights come first (trafficLightPosition in tauri.macos.conf.json
	   centres them on the bar, on the toggle's centre line). */
	.lead {
		display: flex;
		align-items: center;
		flex-shrink: 0;
		min-width: max-content;
		height: 100%;
		padding-left: 10px;
		/* Moves with the sidebar collapsing and expanding (Sidebar.svelte). */
		transition: width var(--t-slow) var(--ease-soft);
	}
	.lead.resizing {
		transition: none;
	}
	/* Over a custom background the image shows through, at --chrome-tint,
	   blurred when glass is on (app.css, prefs.svelte.ts). */
	/* On a layer behind the bar: on the bar itself the blur would make it
	   the box its menus' fixed click-away backdrops fill. */
	/* The layer makes the bar a stacking context: on the popover level, or
	   the canvas (later in the page) would paint over the bar's menus. */
	:global(:root[data-canvas-bg]) .titlebar {
		isolation: isolate;
		z-index: 80;
	}
	:global(:root[data-canvas-bg]) .titlebar::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background: color-mix(in oklab, var(--rail) var(--chrome-tint), transparent);
		pointer-events: none;
	}
	:global(:root[data-canvas-bg][data-glass]) .titlebar::before {
		-webkit-backdrop-filter: var(--glass-filter);
		backdrop-filter: var(--glass-filter);
	}
	:global(:root[data-os='macos']) .lead {
		padding-left: 84px;
	}
	:global(:root[data-os='windows']) .titlebar,
	:global(:root[data-os='linux']) .titlebar {
		padding-right: 0;
	}
	.winctl {
		display: flex;
		align-self: stretch;
		margin-left: 6px;
	}
	.wc {
		display: inline-flex;
		padding: 0;
		align-items: center;
		justify-content: center;
		width: 46px;
		border: none;
		background: none;
		color: var(--dim);
		cursor: pointer;
	}
	.wc:hover {
		background: var(--surface2);
		color: var(--text);
	}
	/* Close turns red on hover, as the system controls do. */
	.wc.close:hover {
		background: var(--err);
		color: var(--on-accent);
	}
	.tb-btn {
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
		color: var(--dim);
		cursor: pointer;
	}
	.tb-btn :global(svg) {
		transition: transform 240ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.tb-btn:hover,
	.tb-btn.open {
		background: var(--surface2);
		color: var(--text);
	}
	.tb-btn.sb-toggle:hover :global(svg) {
		transform: translateX(-1.5px);
	}
	.tb-btn.add-trigger:hover :global(svg) {
		transform: rotate(90deg);
	}
	.tb-btn.add-trigger.open :global(svg) {
		transform: rotate(45deg);
	}
	/* Starts at the canvas's left edge (past the 1px divider), plus a gap. */
	.title {
		flex: 1;
		margin: 0;
		padding-left: 13px;
		min-width: 0;
		display: flex;
		align-items: baseline;
		gap: 8px;
		font: inherit;
		line-height: 18px;
		white-space: nowrap;
		overflow: hidden;
	}
	.t {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--text);
		font-size: var(--fs-sm);
		font-weight: 500;
	}
	.s {
		flex-shrink: 0;
		color: var(--dim2);
		font-size: var(--fs-xs);
	}
	.acts {
		position: relative;
		display: flex;
		align-items: center;
		gap: 6px;
	}
	/* Sleek borderless toolbar dock with a delicate divider before +. */
	.tool-dock {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding-right: 6px;
		margin-right: 2px;
		border-right: 1px solid var(--divider);
		-webkit-app-region: no-drag;
	}
	.td-btn {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 26px;
		height: 26px;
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
	.td-btn :global(svg) {
		transition: transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.td-btn:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.td-btn:hover :global(svg) {
		transform: translateY(-1.5px) scale(1.1);
	}
	.td-btn.on {
		background: var(--surface2);
		color: var(--text);
	}
	.td-dot {
		position: absolute;
		bottom: 2px;
		left: 50%;
		width: 4px;
		height: 4px;
		border-radius: var(--r-full);
		background: var(--accent);
		transform: translateX(-50%);
	}
	.td-dot.live {
		background: var(--brand-bright);
		animation: td-pulse 2.2s ease-in-out infinite;
	}
	@keyframes td-pulse {
		0%,
		100% {
			opacity: 0.55;
		}
		50% {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.td-dot.live {
			animation: none;
		}
	}
	/* Modern compact 2-column grouped panel popover. */
	.add-backdrop {
		position: fixed;
		inset: 0;
		z-index: 90;
		border: none;
		background: none;
		cursor: default;
	}
	.add-pop {
		position: absolute;
		top: calc(100% + 6px);
		right: 0;
		z-index: 91;
		width: 268px;
		padding: 8px;
		border-radius: var(--r-lg);
		border: 1px solid var(--border-strong);
		background: var(--panel);
		box-shadow: var(--shadow-lg);
		transform-origin: top right;
		animation: drop-in var(--t-pop) var(--ease-enter);
	}
	.add-primary {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		width: 100%;
		height: 32px;
		padding: 0 10px;
		border: 1px solid var(--hairline);
		border-radius: var(--r-md);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: var(--fs-sm);
		font-weight: 500;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out);
	}
	.add-primary:hover {
		background: var(--surface2);
		border-color: var(--border);
	}
	.add-sep {
		height: 1px;
		margin: 7px 2px 6px;
		background: var(--hairline);
	}
	.add-glabel {
		padding: 0 6px 4px;
		font-size: var(--fs-2xs);
		font-weight: 600;
		color: var(--dim2);
	}
	.add-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 3px;
	}
	.add-tile-wrap {
		position: relative;
		display: flex;
		align-items: center;
		min-width: 0;
		border-radius: var(--r-md);
		transition: background var(--t-fast) var(--ease-out);
	}
	.add-tile-wrap:hover {
		background: var(--surface2);
	}
	.add-tile {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 7px;
		min-width: 0;
		height: 32px;
		padding: 0 4px 0 8px;
		border: none;
		border-radius: var(--r-md);
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-xs);
		text-align: left;
		cursor: pointer;
	}
	.add-tile :global(svg) {
		flex-shrink: 0;
		color: var(--dim);
		transition: transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.add-tile-wrap:hover .add-tile :global(svg) {
		transform: scale(1.12);
	}
	.add-tile.active :global(svg),
	.add-tile-wrap:hover .add-tile :global(svg) {
		color: var(--text);
	}
	.add-tile span {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.add-pin {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 22px;
		height: 22px;
		margin-right: 4px;
		padding: 0;
		border: none;
		border-radius: var(--r-xs);
		background: none;
		color: var(--dim2);
		cursor: pointer;
		flex-shrink: 0;
		opacity: 0;
		transition:
			opacity var(--t-fast) var(--ease-out),
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.add-tile-wrap:hover .add-pin,
	.add-pin.on,
	.add-pin:focus-visible {
		opacity: 1;
	}
	.add-pin:hover {
		background: var(--bg);
		color: var(--text);
	}
	.add-pin :global(svg) {
		transition: transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.add-pin:hover :global(svg) {
		transform: rotate(-18deg) scale(1.1);
	}
	.add-pin.on {
		color: var(--text);
	}
	@media (prefers-reduced-motion: reduce) {
		.tb-btn :global(svg),
		.td-btn :global(svg),
		.add-tile :global(svg),
		.add-pin :global(svg) {
			transform: none !important;
			transition: none !important;
		}
	}
</style>
