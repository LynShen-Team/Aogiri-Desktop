<script lang="ts">
	// "Models to show": the LynShen account reaches every model in every group
	// it may use. Users enable the models they want via a clean two-pane
	// vendor workspace with progressive-disclosure context window overrides.
	// Auto-syncs every 30s and supports manual refresh without re-login.
	import { onMount, tick } from 'svelte';
	import MagnifyingGlassIcon from 'phosphor-svelte/lib/MagnifyingGlassIcon';
	import CircleNotchIcon from 'phosphor-svelte/lib/CircleNotchIcon';
	import ArrowClockwiseIcon from 'phosphor-svelte/lib/ArrowClockwiseIcon';
	import SlidersHorizontalIcon from 'phosphor-svelte/lib/SlidersHorizontalIcon';
	import Modal from '$lib/ui/Modal.svelte';
	import Button from '$lib/ui/Button.svelte';
	import Switch from '$lib/ui/Switch.svelte';
	import Notice from '$lib/ui/Notice.svelte';
	import Vendor from '$lib/Vendor.svelte';
	import { toast } from '$lib/ui/toast.svelte';
	import { fetchLynShenModels, readConfig, writeConfig, type LynShenModel } from '$lib/protocol';
	import { fmtContext } from '$lib/composer/modelRows';
	import { modelSetupPatch, savedModel } from '$lib/lynshenModels';
	import { isGatewayProvider } from '$lib/configModels';
	import { gatewayCatalog } from '$lib/models/catalogStore.svelte';
	import { DEFAULT_MODELS } from '$lib/defaultModels';
	import { t } from '$lib/i18n';

	const ROUTABLE = new Set(['ready', 'model_not_in_plan', 'plan_inactive']);
	const isRoutable = (m: LynShenModel) => !m.routing_status || ROUTABLE.has(m.routing_status);

	let { onClose }: { onClose: () => void } = $props();

	let models = $state<LynShenModel[]>([]);
	let picked = $state<string[]>([]);
	let query = $state('');
	let activeVendor = $state<string>('');
	let filterMode = $state<'all' | 'enabled'>('all');
	let editingWindowId = $state<string | null>(null);
	let paneEl = $state<HTMLDivElement>();
	let railEl = $state<HTMLElement>();
	let spyLockUntil = 0;
	let loading = $state(true);
	let refreshing = $state(false);
	let syncedOnce = $state(false);
	let newlySynced = $state<string[]>([]);
	let error = $state('');
	let saving = $state(false);
	let cfg: Record<string, unknown> = {};
	/** Typed window per model id ("" = use the gateway's). */
	let windows = $state<Record<string, string>>({});

	/** "400000", "272k", "1m" → tokens; "" → 0; garbage → NaN. */
	function parseWindow(raw: string | undefined): number {
		const v = (raw ?? '').trim().toLowerCase();
		if (!v) return 0;
		const m = /^(\d+(?:\.\d+)?)([km]?)$/.exec(v);
		if (!m) return NaN;
		return Math.round(parseFloat(m[1]) * (m[2] === 'k' ? 1_000 : m[2] === 'm' ? 1_000_000 : 1));
	}
	/** Largest window the gateway can serve; 0 when it configured none. */
	const maxWindow = (m: LynShenModel) => m.max_context_window || m.context_window || 0;
	function windowProblem(m: LynShenModel): string {
		const n = parseWindow(windows[m.id]);
		if (Number.isNaN(n)) return t('shell.modelSetup.windowInvalid', { model: m.id });
		const max = maxWindow(m);
		if (max && n > max) return t('shell.modelSetup.windowTooLarge', { model: m.id, max: fmtContext(max) });
		return '';
	}
	const problems = $derived(models.map(windowProblem).filter(Boolean));

	const FAMILIES: [string, RegExp][] = [
		['LynShen', /^auto$/i],
		['Anthropic', /^claude/i],
		['OpenAI', /^(gpt|o\d|chatgpt|codex)/i],
		['Google', /^(gemini|gemma)/i],
		['DeepSeek', /^deepseek/i],
		['Qwen', /^(qwen|qwq)/i],
		['GLM', /^(glm|chatglm|zhipuai\/glm)/i],
		['Kimi', /^(kimi|moonshot)/i],
		['xAI', /^grok/i],
		['Doubao', /^(doubao|seed)/i],
		['MiniMax', /^(minimax|abab)/i]
	];
	const familyOf = (id: string) => FAMILIES.find(([, re]) => re.test(id))?.[0] ?? t('shell.modelSetup.other');
	const rank = (f: string) => {
		const i = FAMILIES.findIndex(([name]) => name === f);
		return i < 0 ? FAMILIES.length : i;
	};
	const labelOf = (m: LynShenModel) => m.display_name || gatewayCatalog.lookup(m.id)?.name || m.id;

	const allVendorGroups = $derived.by(() => {
		const map = new Map<string, LynShenModel[]>();
		for (const m of models) {
			const f = familyOf(m.id);
			map.set(f, [...(map.get(f) ?? []), m]);
		}
		return [...map.entries()].sort((a, b) => rank(a[0]) - rank(b[0]));
	});

	const visibleGroups = $derived.by(() => {
		const q = query.trim().toLowerCase();
		const map = new Map<string, LynShenModel[]>();
		for (const m of models) {
			const f = familyOf(m.id);
			if (filterMode === 'enabled' && !picked.includes(m.id)) continue;
			if (q) {
				const hay = `${m.id} ${labelOf(m)} ${f}`.toLowerCase();
				if (!hay.includes(q)) continue;
			}
			map.set(f, [...(map.get(f) ?? []), m]);
		}
		return [...map.entries()].sort((a, b) => rank(a[0]) - rank(b[0]));
	});

	$effect(() => {
		const list = visibleGroups;
		if (!list.length) {
			activeVendor = '';
		} else if (!list.some(([f]) => f === activeVendor)) {
			activeVendor = list[0][0];
		}
	});

	$effect(() => {
		const v = activeVendor;
		if (!v || !railEl) return;
		const btn = railEl.querySelector<HTMLElement>(`button[data-vendor="${CSS.escape(v)}"]`);
		btn?.scrollIntoView({ block: 'nearest' });
	});

	function updateScrollSpy() {
		if (!paneEl || Date.now() < spyLockUntil) return;
		const sections = Array.from(paneEl.querySelectorAll<HTMLElement>('section[data-vendor]'));
		if (!sections.length) {
			activeVendor = '';
			return;
		}
		if (paneEl.scrollTop + paneEl.clientHeight >= paneEl.scrollHeight - 4) {
			activeVendor = sections[sections.length - 1].dataset.vendor ?? '';
			return;
		}
		const paneTop = paneEl.getBoundingClientRect().top + 24;
		let current = sections[0].dataset.vendor ?? '';
		for (const sec of sections) {
			if (sec.getBoundingClientRect().top <= paneTop) {
				current = sec.dataset.vendor ?? current;
			} else {
				break;
			}
		}
		activeVendor = current;
	}

	async function jumpToVendor(family: string) {
		if (family === '__all__') {
			filterMode = 'all';
			query = '';
			spyLockUntil = Date.now() + 380;
			await tick();
			activeVendor = visibleGroups[0]?.[0] ?? '';
			paneEl?.scrollTo({ top: 0, behavior: 'smooth' });
			return;
		}
		if (!visibleGroups.some(([f]) => f === family)) {
			filterMode = 'all';
			query = '';
			await tick();
		}
		const sec = paneEl?.querySelector<HTMLElement>(`section[data-vendor="${CSS.escape(family)}"]`);
		if (!sec || !paneEl) return;
		activeVendor = family;
		spyLockUntil = Date.now() + 380;
		const delta = sec.getBoundingClientRect().top - paneEl.getBoundingClientRect().top - 12;
		paneEl.scrollTo({ top: Math.max(0, paneEl.scrollTop + delta), behavior: 'smooth' });
	}

	const windowSummary = (m: LynShenModel): string => {
		const raw = (windows[m.id] ?? '').trim();
		if (raw) {
			const n = parseWindow(raw);
			return Number.isNaN(n) ? raw : fmtContext(n) || raw;
		}
		const max = maxWindow(m);
		if (max > (m.context_window ?? 0) && m.context_window) {
			return `${fmtContext(m.context_window)} · ${t('shell.modelSetup.windowMax', { max: fmtContext(max) })}`;
		}
		if ((m.context_total ?? 0) > (m.context_window ?? 0) && m.context_window) {
			return `${fmtContext(m.context_window)} · ${t('shell.modelSetup.windowOfTotal', { total: fmtContext(m.context_total) })}`;
		}
		return fmtContext(m.context_window) || '';
	};

	const customWindowBadge = (m: LynShenModel): string => {
		const raw = (windows[m.id] ?? '').trim();
		if (!raw) return '';
		const n = parseWindow(raw);
		return t('shell.modelSetup.windowCustom', { n: Number.isNaN(n) ? raw : fmtContext(n) || raw });
	};

	async function load(initial = true, manual = false) {
		if (initial) {
			loading = true;
			error = '';
		} else {
			if (refreshing) return;
			refreshing = true;
		}
		try {
			const [rawList, config] = await Promise.all([
				fetchLynShenModels(),
				readConfig(),
				gatewayCatalog.refresh().catch(() => null)
			]);
			const list = rawList.filter(isRoutable);
			cfg = config;
			const names = (v: unknown) =>
				Array.isArray(v) ? v.map((m) => (m as { name?: string }).name).filter((n): n is string => !!n) : [];
			if (initial) {
				models = list;
				const overrides = (config.context_window_overrides ?? {}) as Record<string, unknown>;
				windows = Object.fromEntries(
					Object.entries(overrides)
						.filter(([, v]) => typeof v === 'number' && v > 0)
						.map(([k, v]) => [k, String(v)])
				);
				const prev = names(config.lynshen_models);
				const active = isGatewayProvider(config.provider) ? names(config.models) : [];
				const current = prev.length ? prev : active.length ? active : DEFAULT_MODELS;
				picked = current.filter((n) => list.some((m) => m.id === n));
			} else {
				const prevIds = new Set(models.map((m) => m.id));
				const added = list.filter((m) => !prevIds.has(m.id)).map((m) => m.id);
				const nextIds = new Set(list.map((m) => m.id));
				models = list;
				if (added.length) {
					newlySynced = [...new Set([...newlySynced, ...added])];
				}
				picked = [...new Set([...picked.filter((id) => nextIds.has(id)), ...added])];
			}
			syncedOnce = true;
		} catch (e) {
			if (initial) error = String(e);
			else if (manual) toast.error(String(e));
		} finally {
			if (initial) loading = false;
			else refreshing = false;
		}
	}
	onMount(() => {
		void load(true);
		const timer = setInterval(() => {
			if (!document.hidden && !saving && !loading && !refreshing) void load(false, false);
		}, 30_000);
		return () => clearInterval(timer);
	});

	function toggle(id: string, on: boolean) {
		picked = on ? [...picked, id] : picked.filter((p) => p !== id);
	}
	function toggleGroup(list: LynShenModel[]) {
		const ids = list.map((m) => m.id);
		const all = ids.every((id) => picked.includes(id));
		picked = all ? picked.filter((p) => !ids.includes(p)) : [...new Set([...picked, ...ids])];
	}

	async function save() {
		saving = true;
		// Saved grouped by vendor so the model menu stays organized.
		const order = allVendorGroups.length ? allVendorGroups.flatMap(([, list]) => list) : models;
		const chosen = order
			.filter((m) => picked.includes(m.id))
			.map((m) => savedModel(m));
		// Windows for models outside this account's list (another login) stay.
		const overrides: Record<string, number> = {};
		for (const [k, v] of Object.entries((cfg.context_window_overrides ?? {}) as Record<string, unknown>)) {
			if (typeof v === 'number' && v > 0 && !models.some((m) => m.id === k)) overrides[k] = v;
		}
		for (const m of models) {
			const n = parseWindow(windows[m.id]);
			if (n > 0) overrides[m.id] = n;
		}
		const patch = modelSetupPatch(cfg, chosen, overrides, models.map((m) => m.id));
		try {
			await writeConfig(patch);
			toast.success(t('shell.modelSetup.saved'));
			onClose();
		} catch (e) {
			toast.error(String(e));
		} finally {
			saving = false;
		}
	}
</script>

<Modal title={t('shell.modelSetup.title')} width={700} padded={false} solid dismissible={!saving} {onClose}>
	{#if loading}
		<div class="state"><CircleNotchIcon size={22} class="spin" /></div>
	{:else if error}
		<div class="err-box">
			<Notice>{t('shell.modelSetup.loadFailed', { error })}</Notice>
			<div><Button size="sm" onclick={() => void load(true)}>{t('shell.modelSetup.retry')}</Button></div>
		</div>
	{:else}
		<div class="topbar">
			<label class="search">
				<MagnifyingGlassIcon size={14} />
				<input bind:value={query} placeholder={t('shell.modelSetup.search')} spellcheck="false" />
			</label>
			<div class="seg" role="tablist" aria-label={t('shell.modelSetup.title')}>
				<button type="button" role="tab" class="seg-btn" class:on={filterMode === 'all'} aria-selected={filterMode === 'all'} onclick={() => (filterMode = 'all')}>
					{t('shell.modelSetup.filterAll')}
				</button>
				<button type="button" role="tab" class="seg-btn" class:on={filterMode === 'enabled'} aria-selected={filterMode === 'enabled'} onclick={() => (filterMode = 'enabled')}>
					{t('shell.modelSetup.filterEnabled')}
					<span class="seg-n">{picked.length}</span>
				</button>
			</div>
			<button
				type="button"
				class="sync-btn"
				disabled={refreshing || saving}
				title={t('shell.modelSetup.autoSync')}
				onclick={() => void load(false, true)}
			>
				{#if syncedOnce && !refreshing}<span class="live-dot" aria-hidden="true"></span>{/if}
				<ArrowClockwiseIcon size={13} class={refreshing ? 'spin' : ''} />
				<span>{refreshing ? t('shell.modelSetup.refreshing') : t('shell.modelSetup.refresh')}</span>
			</button>
		</div>

		<div class="workspace">
			<nav class="rail" bind:this={railEl} aria-label={t('models.sectionVendors')}>
				<button
					type="button"
					class="rail-item"
					class:on={!activeVendor}
					onclick={() => void jumpToVendor('__all__')}
				>
					<span class="ri-label">{t('shell.modelSetup.allVendors')}</span>
					<span class="ri-count">{picked.length}/{models.length}</span>
				</button>
				<div class="rail-sep"></div>
				{#each allVendorGroups as [family, list] (family)}
					{@const en = list.filter((m) => picked.includes(m.id)).length}
					<button
						type="button"
						class="rail-item"
						class:on={activeVendor === family}
						data-vendor={family}
						onclick={() => void jumpToVendor(family)}
					>
						<span class="ri-ico"><Vendor model={list[0].id} size={14} /></span>
						<span class="ri-label">{family}</span>
						<span class="ri-count">{en}/{list.length}</span>
					</button>
				{/each}
			</nav>

			<div class="pane" bind:this={paneEl} onscroll={updateScrollSpy}>
				{#if problems.length}
					<div class="notice-wrap"><Notice>{problems[0]}</Notice></div>
				{/if}

				{#if !visibleGroups.length}
					<div class="empty">{t('shell.modelSetup.noResults')}</div>
				{:else}
					{#each visibleGroups as [family, list] (family)}
						{@const allOn = list.every((m) => picked.includes(m.id))}
						{@const en = list.filter((m) => picked.includes(m.id)).length}
						<section class="sec" data-vendor={family}>
							<div class="sec-head">
								<span class="sec-title">
									<Vendor model={list[0].id} size={14} />
									<span>{family}</span>
									<span class="sec-count">{en}/{list.length}</span>
								</span>
								<button type="button" class="sec-toggle" onclick={() => toggleGroup(list)}>
									{allOn ? t('shell.modelSetup.selectNone') : t('shell.modelSetup.selectAll')}
								</button>
							</div>

							<div class="group-card">
								{#each list as m (m.id)}
									{@const label = labelOf(m)}
									{@const prob = windowProblem(m)}
									{@const custom = (windows[m.id] ?? '').trim()}
									{@const winText = windowSummary(m)}
									{@const isEditing = editingWindowId === m.id}
									{@const isOn = picked.includes(m.id)}
									<div class="mrow-wrap">
										<div class="mrow" class:off={!isOn}>
											<div class="vbadge"><Vendor model={m.id} size={15} /></div>
											<div class="mmeta">
												<div class="mtitle">
													<span class="mname">{label}</span>
													{#if newlySynced.includes(m.id)}<span class="new-tag">{t('shell.modelSetup.newBadge')}</span>{/if}
													{#if prob}<span class="bad-dot" title={prob}></span>{/if}
												</div>
												<div class="msub">
													{#if label !== m.id}<span class="mid">{m.id}</span>{/if}
													{#if winText}<span>{winText}</span>{/if}
													{#if m.providers?.length}
														<span class="mch" title={m.providers.map((p) => p.name).join(' · ')}>
															{t('shell.modelSetup.channels', { n: m.providers.length })}
														</span>
													{/if}
												</div>
											</div>
											<div class="mctrl">
												<button
													type="button"
													class="win-trigger"
													class:custom={!!custom}
													class:bad={!!prob}
													class:open={isEditing}
													title={prob || t('shell.modelSetup.editWindow')}
													onclick={() => (editingWindowId = isEditing ? null : m.id)}
												>
													<SlidersHorizontalIcon size={12} />
													<span>{custom ? customWindowBadge(m) : fmtContext(m.context_window) || t('shell.modelSetup.windowUnset')}</span>
												</button>
												<Switch
													checked={isOn}
													label={label}
													onChange={(on) => toggle(m.id, on)}
												/>
											</div>
										</div>
										{#if isEditing}
											<div class="win-editor">
												<span class="we-lbl">{t('shell.modelSetup.editWindow')}</span>
												<input
													class="we-input"
													class:bad={!!prob}
													bind:value={windows[m.id]}
													placeholder={fmtContext(m.context_window) || '272k / 1m'}
													aria-label={m.id}
													spellcheck="false"
												/>
												{#if maxWindow(m)}
													<span class="we-hint">{t('shell.modelSetup.windowMax', { max: fmtContext(maxWindow(m)) })}</span>
												{/if}
												{#if custom}
													<button type="button" class="we-reset" onclick={() => (windows[m.id] = '')}>
														{t('shell.modelSetup.windowReset')}
													</button>
												{/if}
											</div>
										{/if}
									</div>
								{/each}
							</div>
						</section>
					{/each}
				{/if}
			</div>
		</div>
	{/if}

	{#snippet footer()}
		<div class="mfoot">
			<div class="mf-status">
				{#if !loading && !error}
					<span class="live-dot" class:syncing={refreshing} aria-hidden="true"></span>
					<span class="mf-count">{t('shell.modelSetup.enabledCount', { n: picked.length, total: models.length })}</span>
					<span class="mf-sep">·</span>
					<span class="mf-sync">{refreshing ? t('shell.modelSetup.refreshing') : syncedOnce ? t('shell.modelSetup.syncedAt') : t('shell.modelSetup.autoSync')}</span>
				{/if}
			</div>
			<div class="mf-actions">
				<Button variant="ghost" disabled={saving} onclick={onClose}>{t('shell.modelSetup.cancel')}</Button>
				<Button variant="primary" disabled={saving || loading || !!error || picked.length === 0 || problems.length > 0} onclick={save}>{t('shell.modelSetup.save')}</Button>
			</div>
		</div>
	{/snippet}
</Modal>

<style>
	.state {
		display: flex;
		justify-content: center;
		padding: 64px 0;
		background: var(--bg);
		color: var(--dim);
	}
	.err-box {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 20px 22px;
		background: var(--bg);
	}
	.topbar {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px 18px;
		background: var(--bg);
		border-top: 1px solid var(--hairline);
		border-bottom: 1px solid var(--hairline);
	}
	.search {
		display: flex;
		flex: 1;
		min-width: 0;
		align-items: center;
		gap: 7px;
		height: 32px;
		padding: 0 10px;
		border-radius: var(--r-sm);
		background: var(--surface2);
		color: var(--dim2);
		transition: box-shadow var(--t-fast) var(--ease-out);
	}
	.search:focus-within {
		box-shadow: inset 0 0 0 1px var(--border-strong);
	}
	.search input {
		flex: 1;
		min-width: 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--fs-sm);
		outline: none;
	}
	.search input::placeholder {
		color: var(--dim2);
	}
	.seg {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		padding: 2px;
		border-radius: var(--r-sm);
		background: var(--surface2);
		border: 1px solid var(--hairline);
	}
	.seg-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		height: 26px;
		padding: 0 10px;
		border: none;
		border-radius: calc(var(--r-sm) - 2px);
		background: transparent;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
		white-space: nowrap;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.seg-btn:hover {
		color: var(--text);
	}
	.seg-btn.on {
		background: var(--bg);
		color: var(--text);
		font-weight: 500;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.14);
	}
	.seg-n {
		color: var(--dim2);
		font-size: var(--fs-2xs);
		font-variant-numeric: tabular-nums;
	}
	.sync-btn {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 6px;
		height: 32px;
		padding: 0 11px;
		border: 1px solid var(--border);
		border-radius: var(--r-sm);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
		white-space: nowrap;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out);
	}
	.sync-btn:hover:not(:disabled) {
		background: var(--surface2);
		border-color: var(--border-strong);
	}
	.sync-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.live-dot {
		width: 6px;
		height: 6px;
		border-radius: var(--r-full);
		background: var(--ok);
		flex-shrink: 0;
	}
	.live-dot.syncing {
		background: var(--warn);
	}
	.workspace {
		display: grid;
		grid-template-columns: 164px 1fr;
		height: min(56vh, 430px);
		min-height: 320px;
		border-bottom: 1px solid var(--hairline);
	}
	.rail {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 10px 8px;
		background: var(--rail);
		border-right: 1px solid var(--hairline);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.rail-sep {
		height: 1px;
		margin: 5px 8px;
		background: var(--hairline);
	}
	.rail-item {
		display: flex;
		align-items: center;
		gap: 7px;
		height: 30px;
		padding: 0 9px;
		border: none;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		text-align: left;
		cursor: pointer;
		white-space: nowrap;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.rail-item:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.rail-item.on {
		background: var(--surface2);
		color: var(--text);
		font-weight: 500;
	}
	.ri-ico {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 15px;
		height: 15px;
	}
	.ri-label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.ri-count {
		flex-shrink: 0;
		color: var(--dim2);
		font-size: var(--fs-2xs);
		font-variant-numeric: tabular-nums;
	}
	.pane {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding: 14px 18px;
		background: var(--bg);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.notice-wrap {
		flex-shrink: 0;
	}
	.empty {
		padding: 48px 16px;
		color: var(--dim2);
		font-size: var(--fs-sm);
		text-align: center;
	}
	.sec {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.sec-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 4px;
	}
	.sec-title {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		color: var(--dim);
		font-size: var(--fs-xs);
		font-weight: 600;
	}
	.sec-count {
		color: var(--dim2);
		font-weight: 400;
		font-variant-numeric: tabular-nums;
	}
	.sec-toggle {
		padding: 2px 7px;
		border: none;
		border-radius: var(--r-xs);
		background: none;
		color: var(--dim2);
		font: inherit;
		font-size: var(--fs-2xs);
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.sec-toggle:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.group-card {
		border: 1px solid var(--hairline);
		border-radius: var(--r-lg);
		background: var(--surface);
		overflow: hidden;
	}
	.mrow-wrap + .mrow-wrap {
		border-top: 1px solid var(--hairline);
	}
	.mrow {
		display: flex;
		align-items: center;
		gap: 11px;
		padding: 10px 14px;
		transition: background var(--t-fast) var(--ease-out);
	}
	.mrow:hover {
		background: var(--surface2);
	}
	.mrow.off .mname,
	.mrow.off .vbadge {
		opacity: 0.65;
	}
	.vbadge {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		border-radius: var(--r-sm);
		background: var(--surface2);
	}
	.mmeta {
		display: flex;
		flex: 1;
		min-width: 0;
		flex-direction: column;
		gap: 2px;
	}
	.mtitle {
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
	}
	.mname {
		color: var(--text);
		font-size: var(--fs-sm);
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.new-tag {
		flex-shrink: 0;
		padding: 1px 6px;
		border-radius: var(--r-full);
		background: color-mix(in srgb, var(--ok) 14%, transparent);
		color: var(--ok);
		font-size: var(--fs-2xs);
		font-weight: 600;
		line-height: 1.3;
	}
	.bad-dot {
		width: 6px;
		height: 6px;
		border-radius: var(--r-full);
		background: var(--err);
		flex-shrink: 0;
	}
	.msub {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		color: var(--dim2);
		font-size: var(--fs-2xs);
		font-variant-numeric: tabular-nums;
		overflow: hidden;
		white-space: nowrap;
	}
	.mid {
		font-family: var(--font-mono);
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.mch {
		flex-shrink: 0;
		color: var(--dim);
	}
	.mctrl {
		display: flex;
		flex-shrink: 0;
		align-items: center;
		gap: 10px;
	}
	.win-trigger {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		height: 24px;
		padding: 0 8px;
		border: 1px solid transparent;
		border-radius: var(--r-full);
		background: transparent;
		color: var(--dim2);
		font: inherit;
		font-size: var(--fs-2xs);
		font-variant-numeric: tabular-nums;
		cursor: pointer;
		white-space: nowrap;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out);
	}
	.mrow:hover .win-trigger,
	.win-trigger.open,
	.win-trigger.custom {
		border-color: var(--hairline);
		background: var(--surface2);
		color: var(--dim);
	}
	.win-trigger.custom {
		color: var(--text);
		border-color: var(--border);
	}
	.win-trigger.bad {
		color: var(--err);
		border-color: var(--err);
	}
	.win-editor {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 14px 10px 53px;
		background: color-mix(in srgb, var(--surface2) 55%, transparent);
		border-top: 1px solid var(--hairline);
	}
	.we-lbl {
		color: var(--dim);
		font-size: var(--fs-2xs);
		white-space: nowrap;
	}
	.we-input {
		width: 112px;
		height: 26px;
		padding: 0 8px;
		border: 1px solid var(--border);
		border-radius: var(--r-xs);
		background: var(--bg);
		color: var(--text);
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
		font-variant-numeric: tabular-nums;
		outline: none;
	}
	.we-input:focus {
		border-color: var(--border-strong);
	}
	.we-input.bad {
		border-color: var(--err);
	}
	.we-hint {
		color: var(--dim2);
		font-size: var(--fs-2xs);
	}
	.we-reset {
		margin-left: auto;
		padding: 2px 7px;
		border: none;
		border-radius: var(--r-xs);
		background: none;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-2xs);
		cursor: pointer;
	}
	.we-reset:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.mfoot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		width: 100%;
		padding-top: 14px;
	}
	.mf-status {
		display: flex;
		align-items: center;
		gap: 7px;
		min-width: 0;
		color: var(--dim2);
		font-size: var(--fs-xs);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.mf-count {
		color: var(--dim);
	}
	.mf-actions {
		display: flex;
		flex-shrink: 0;
		align-items: center;
		gap: 8px;
	}
</style>
