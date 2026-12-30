<script lang="ts">
	// Curated 1-click colour scheme gallery for the active theme mode:
	// built-in 默认 + 7 WCAG-verified presets (8 options in a clean 4×2 grid).
	// No DIY colour picker or contrast-error walls.
	import XIcon from 'phosphor-svelte/lib/XIcon';
	import SettingsRow from './SettingsRow.svelte';
	import { t } from '$lib/i18n';
	import { BUILTIN_SEEDS, lightnessOf, type ColorScheme } from '$lib/colorScheme';
	import { createScheme, deleteScheme, setSchemeSlot, themeState, updateScheme } from '$lib/theme.svelte';
	import { CURATED_SCHEMES, type SchemePreset } from './schemePresets';

	const activeMode = $derived<'dark' | 'light'>(themeState.value);
	const presets = $derived(CURATED_SCHEMES[activeMode]);
	const presetNames = $derived(new Set(presets.map((p) => p.name)));
	const legacyUserSchemes = $derived(
		themeState.schemes.filter((s) => lightnessOf(s.bg) === activeMode && !presetNames.has(s.name))
	);
	const activeSchemeId = $derived(themeState[activeMode]);

	function findPresetScheme(preset: SchemePreset): ColorScheme | undefined {
		return themeState.schemes.find(
			(s) => s.name === preset.name && lightnessOf(s.bg) === activeMode
		);
	}

	function applyPreset(preset: SchemePreset) {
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
</script>

<SettingsRow
	id="scheme-{activeMode}"
	title="配色方案"
	description="点击即刻切换当前主题配色"
	stacked
>
	<div class="preset-grid" role="radiogroup" aria-label="配色方案">
		<button
			type="button"
			class="tile"
			class:on={!activeSchemeId}
			role="radio"
			aria-checked={!activeSchemeId}
			onclick={() => setSchemeSlot(activeMode, '')}
		>
			<span class="swatch" style:background={BUILTIN_SEEDS[activeMode].bg} aria-hidden="true">
				<i class="bar" style:background={BUILTIN_SEEDS[activeMode].text}></i>
				<i class="dot" style:background={BUILTIN_SEEDS[activeMode].accent}></i>
				<i class="dot" style:background={BUILTIN_SEEDS[activeMode].link}></i>
			</span>
			<span class="name">{t('settings.scheme.builtin')}</span>
		</button>

		{#each presets as preset (preset.name)}
			{@const existing = findPresetScheme(preset)}
			{@const on = !!existing && activeSchemeId === existing.id}
			<button
				type="button"
				class="tile"
				class:on
				role="radio"
				aria-checked={on}
				onclick={() => applyPreset(preset)}
			>
				<span class="swatch" style:background={preset.seeds.bg} aria-hidden="true">
					<i class="bar" style:background={preset.seeds.text}></i>
					<i class="dot" style:background={preset.seeds.accent}></i>
					<i class="dot" style:background={preset.seeds.link}></i>
				</span>
				<span class="name">{preset.name}</span>
			</button>
		{/each}
	</div>

	{#if legacyUserSchemes.length}
		<div class="legacy-list">
			{#each legacyUserSchemes as s (s.id)}
				{@const on = activeSchemeId === s.id}
				<div class="legacy-pill" class:on>
					<button
						type="button"
						class="legacy-main"
						onclick={() => setSchemeSlot(activeMode, s.id)}
					>
						<span class="dots" style:background={s.bg} aria-hidden="true">
							<i style:background={s.accent}></i>
							<i style:background={s.link}></i>
						</span>
						<span>{s.name}</span>
					</button>
					<button
						type="button"
						class="legacy-del"
						aria-label={t('settings.scheme.delete')}
						title={t('settings.scheme.delete')}
						onclick={() => deleteScheme(s.id)}
					>
						<XIcon size={11} />
					</button>
				</div>
			{/each}
		</div>
	{/if}
</SettingsRow>

<style>
	.preset-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 8px;
		width: 100%;
	}
	@media (max-width: 640px) {
		.preset-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	.tile {
		display: flex;
		align-items: center;
		gap: 8px;
		height: 40px;
		min-width: 0;
		padding: 0 10px 0 8px;
		border: 1px solid var(--border);
		border-radius: 10px;
		background: var(--surface);
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		font-weight: 500;
		text-align: left;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-out),
			border-color var(--t-fast) var(--ease-out),
			color var(--t-fast) var(--ease-out),
			box-shadow var(--t-fast) var(--ease-out);
	}
	.tile:hover {
		background: var(--surface2);
		border-color: var(--border-strong);
		color: var(--text);
	}
	.tile.on {
		background: var(--surface2);
		border-color: var(--accent);
		box-shadow: 0 0 0 1px var(--accent);
		color: var(--text);
	}
	.swatch {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		height: 22px;
		padding: 0 6px;
		border-radius: 7px;
		box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.35);
		flex-shrink: 0;
	}
	.swatch .bar {
		width: 8px;
		height: 2.5px;
		border-radius: 2px;
		opacity: 0.72;
	}
	.swatch .dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
	}
	.name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.legacy-list {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 8px;
	}
	.legacy-pill {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		height: 28px;
		padding: 0 5px 0 7px;
		border: 1px solid var(--border);
		border-radius: var(--r-full);
		background: var(--surface);
		color: var(--dim);
		font-size: var(--fs-2xs);
	}
	.legacy-pill.on {
		border-color: var(--accent);
		color: var(--text);
	}
	.legacy-main {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.legacy-del {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: none;
		color: var(--dim2);
		cursor: pointer;
	}
	.legacy-del:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.dots {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		height: 14px;
		padding: 0 4px;
		border-radius: var(--r-full);
		box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.3);
	}
	.dots i {
		width: 5px;
		height: 5px;
		border-radius: 50%;
	}
</style>
