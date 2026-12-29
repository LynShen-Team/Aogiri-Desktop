<script lang="ts">
	// Simplified one-click colour scheme picker for the active theme mode:
	// built-in 默认 + 3 curated high-contrast presets + user custom schemes
	// + compact 1-bar color-dot customizer (no hex-input wall).
	import PlusIcon from 'phosphor-svelte/lib/PlusIcon';
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import { untrack } from 'svelte';
	import Button from '$lib/ui/Button.svelte';
	import TextField from '$lib/ui/TextField.svelte';
	import SettingsRow from './SettingsRow.svelte';
	import { t } from '$lib/i18n';
	import {
		BUILTIN_SEEDS,
		lightnessOf,
		normalizeHex,
		schemeContrast,
		SCHEMES_MAX,
		type ColorScheme,
		type SchemeSeeds
	} from '$lib/colorScheme';
	import {
		createScheme,
		deleteScheme,
		previewScheme,
		setSchemeSlot,
		themeState,
		updateScheme
	} from '$lib/theme.svelte';

	type Preset = { name: string; seeds: SchemeSeeds };
	const PRESETS: Record<'dark' | 'light', Preset[]> = {
		dark: [
			{ name: '石板', seeds: { bg: '#16191f', text: '#eceff5', accent: '#eceff5', link: '#93c5fd' } },
			{ name: '暖炭', seeds: { bg: '#1c1917', text: '#f2ede6', accent: '#f0a465', link: '#f0a465' } },
			{ name: '松林', seeds: { bg: '#141c18', text: '#e8f0ec', accent: '#e8f0ec', link: '#6ee7b7' } }
		],
		light: [
			{ name: '羊皮', seeds: { bg: '#f5efe4', text: '#1c1610', accent: '#1c1610', link: '#9a3412' } },
			{ name: '冷雾', seeds: { bg: '#f3f5f8', text: '#141922', accent: '#141922', link: '#1d4ed8' } },
			{ name: '青瓷', seeds: { bg: '#f1f6f3', text: '#121c17', accent: '#121c17', link: '#0f766e' } }
		]
	};

	const SEEDS = [
		{ key: 'bg', label: '背景' },
		{ key: 'text', label: '文字' },
		{ key: 'accent', label: '强调' },
		{ key: 'link', label: '链接' }
	] as const;

	const activeMode = $derived<'dark' | 'light'>(themeState.value);
	const presets = $derived(PRESETS[activeMode]);
	const presetNames = $derived(new Set(presets.map((p) => p.name)));
	const userSchemes = $derived(
		themeState.schemes.filter((s) => lightnessOf(s.bg) === activeMode && !presetNames.has(s.name))
	);
	const activeSchemeId = $derived(themeState[activeMode]);

	let editing = $state<string | null>(null); // '__new__' or scheme id
	let draft = $state<SchemeSeeds & { name: string }>({
		name: '',
		...BUILTIN_SEEDS.dark
	});

	const seeds = $derived.by((): SchemeSeeds | null => {
		const c = SEEDS.map((s) => normalizeHex(draft[s.key]));
		return c.every(Boolean) ? { bg: c[0]!, text: c[1]!, accent: c[2]!, link: c[3]! } : null;
	});
	const check = $derived(seeds ? schemeContrast(seeds) : null);

	$effect(() => {
		const s = seeds;
		const on = editing;
		untrack(() => previewScheme(on && s ? s : null));
	});
	$effect(() => () => untrack(() => previewScheme(null)));

	function findPresetScheme(preset: Preset): ColorScheme | undefined {
		return themeState.schemes.find(
			(s) => s.name === preset.name && lightnessOf(s.bg) === activeMode
		);
	}

	function applyPreset(preset: Preset) {
		closeEditor();
		const existing = findPresetScheme(preset);
		if (existing) {
			updateScheme(existing.id, { name: preset.name, ...preset.seeds });
			setSchemeSlot(activeMode, existing.id);
			return;
		}
		const created = createScheme(preset.name, activeMode);
		if (created) {
			updateScheme(created.id, { name: preset.name, ...preset.seeds });
			setSchemeSlot(activeMode, created.id);
		}
	}

	function openNew() {
		const base = BUILTIN_SEEDS[activeMode];
		draft = {
			name: `自定义 ${userSchemes.length + 1}`,
			bg: base.bg,
			text: base.text,
			accent: base.accent,
			link: base.link
		};
		editing = '__new__';
	}

	function openEdit(s: ColorScheme) {
		draft = { name: s.name, bg: s.bg, text: s.text, accent: s.accent, link: s.link };
		editing = s.id;
	}

	function closeEditor() {
		editing = null;
		previewScheme(null);
	}

	function save() {
		if (!seeds || (check && check.problems.length)) return;
		const name = draft.name.trim() || `自定义 ${userSchemes.length + 1}`;
		if (editing === '__new__') {
			const created = createScheme(name, activeMode);
			if (created) {
				updateScheme(created.id, { name, ...seeds });
				setSchemeSlot(activeMode, created.id);
			}
		} else if (editing) {
			updateScheme(editing, { name, ...seeds });
			setSchemeSlot(activeMode, editing);
		}
		closeEditor();
	}

	function remove(s: ColorScheme) {
		if (editing === s.id) closeEditor();
		deleteScheme(s.id);
	}
</script>

<SettingsRow
	id="scheme-{activeMode}"
	title="配色方案"
	description="点击即刻切换，或自定义当前主题配色"
	stacked
>
	<div class="preset-strip">
		<!-- Built-in default -->
		<button
			type="button"
			class="pill"
			class:on={!activeSchemeId}
			onclick={() => {
				closeEditor();
				setSchemeSlot(activeMode, '');
			}}
		>
			<span
				class="dots"
				style:background={BUILTIN_SEEDS[activeMode].bg}
				aria-hidden="true"
			>
				<i style:background={BUILTIN_SEEDS[activeMode].accent}></i>
				<i style:background={BUILTIN_SEEDS[activeMode].link}></i>
			</span>
			<span>{t('settings.scheme.builtin')}</span>
		</button>

		<!-- 3 curated high-contrast presets -->
		{#each presets as preset (preset.name)}
			{@const existing = findPresetScheme(preset)}
			{@const on = !!existing && activeSchemeId === existing.id}
			<button
				type="button"
				class="pill"
				class:on
				onclick={() => applyPreset(preset)}
			>
				<span class="dots" style:background={preset.seeds.bg} aria-hidden="true">
					<i style:background={preset.seeds.accent}></i>
					<i style:background={preset.seeds.link}></i>
				</span>
				<span>{preset.name}</span>
			</button>
		{/each}

		<!-- User custom schemes for this mode -->
		{#each userSchemes as s (s.id)}
			{@const on = activeSchemeId === s.id}
			<div class="pill custom-pill" class:on>
				<button
					type="button"
					class="pill-main"
					onclick={() => (on ? openEdit(s) : (closeEditor(), setSchemeSlot(activeMode, s.id)))}
					title={on ? '点击编辑' : '点击应用'}
				>
					<span class="dots" style:background={s.bg} aria-hidden="true">
						<i style:background={s.accent}></i>
						<i style:background={s.link}></i>
					</span>
					<span>{s.name}</span>
				</button>
				<button
					type="button"
					class="pill-del"
					aria-label={t('settings.scheme.delete')}
					title={t('settings.scheme.delete')}
					onclick={() => remove(s)}
				>
					<XIcon size={11} />
				</button>
			</div>
		{/each}

		<!-- Compact + 自定义 button -->
		{#if themeState.schemes.length < SCHEMES_MAX}
			<button
				type="button"
				class="pill add"
				class:on={editing === '__new__'}
				onclick={() => (editing === '__new__' ? closeEditor() : openNew())}
			>
				<PlusIcon size={13} />
				<span>自定义</span>
			</button>
		{/if}
	</div>

	{#if editing}
		<div class="editor-bar">
			<div class="ed-name">
				<TextField bind:value={draft.name} placeholder="配色名称" />
			</div>
			<div class="ed-dots">
				{#each SEEDS as s (s.key)}
					<label class="cdot">
						<input
							type="color"
							value={normalizeHex(draft[s.key]) ?? '#000000'}
							oninput={(e) => (draft[s.key] = e.currentTarget.value)}
							aria-label={s.label}
						/>
						<span>{s.label}</span>
					</label>
				{/each}
			</div>
			<div class="ed-acts">
				<Button size="sm" variant="primary" disabled={!seeds || !!check?.problems.length} onclick={save}>
					{t('settings.scheme.save')}
				</Button>
				<Button size="sm" variant="ghost" onclick={closeEditor}>
					{t('settings.scheme.cancel')}
				</Button>
			</div>
		</div>
		{#if check?.problems.length}
			<p class="problem" role="alert">
				{check.problems.map((p) => t(`settings.scheme.problem.${p}`)).join(' ')}
			</p>
		{/if}
	{/if}
</SettingsRow>

<style>
	.preset-strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		height: 32px;
		padding: 0 11px 0 8px;
		border: 1px solid var(--border);
		border-radius: var(--r-full);
		background: var(--surface);
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		font-weight: 500;
		white-space: nowrap;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out),
			box-shadow var(--t-fast) var(--ease-out);
	}
	.pill:hover {
		background: var(--surface2);
		border-color: var(--border-strong);
		color: var(--text);
	}
	.pill.on {
		background: var(--surface2);
		border-color: var(--accent);
		box-shadow: 0 0 0 1px var(--accent);
		color: var(--text);
	}
	.pill.add {
		border-style: dashed;
		padding: 0 12px;
		background: none;
	}
	.custom-pill {
		padding: 0 6px 0 8px;
		gap: 4px;
	}
	.pill-main {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		height: 100%;
		padding: 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.pill-del {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 18px;
		height: 18px;
		padding: 0;
		border: none;
		border-radius: var(--r-full);
		background: none;
		color: var(--dim2);
		cursor: pointer;
	}
	.pill-del:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.dots {
		display: inline-flex;
		align-items: center;
		gap: 2.5px;
		height: 18px;
		padding: 0 5px;
		border-radius: var(--r-full);
		box-shadow: inset 0 0 0 1px var(--border);
		flex-shrink: 0;
	}
	.dots i {
		width: 6.5px;
		height: 6.5px;
		border-radius: 50%;
		display: block;
	}

	/* Compact single-row customizer bar */
	.editor-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
		margin-top: 10px;
		padding: 10px 12px;
		border-radius: var(--r-md);
		background: var(--surface);
		border: 1px solid var(--hairline);
	}
	.ed-name {
		width: 120px;
		flex-shrink: 0;
	}
	.ed-dots {
		display: flex;
		align-items: center;
		gap: 12px;
		flex: 1;
		min-width: 0;
		flex-wrap: wrap;
	}
	.cdot {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: var(--fs-xs);
		color: var(--dim);
		white-space: nowrap;
		cursor: pointer;
	}
	.cdot input[type='color'] {
		width: 22px;
		height: 22px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: none;
		cursor: pointer;
		overflow: hidden;
		box-shadow: 0 0 0 1px var(--border-strong);
	}
	.cdot input[type='color']::-webkit-color-swatch-wrapper {
		padding: 0;
	}
	.cdot input[type='color']::-webkit-color-swatch {
		border: none;
		border-radius: 50%;
	}
	.ed-acts {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-left: auto;
		flex-shrink: 0;
	}
	.problem {
		margin: 6px 0 0;
		font-size: var(--fs-xs);
		color: var(--err);
	}
</style>
