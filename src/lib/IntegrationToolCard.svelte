<script lang="ts">
	import CaretRightIcon from 'phosphor-svelte/lib/CaretRightIcon';
	import CodeIcon from 'phosphor-svelte/lib/CodeIcon';
	import { untrack } from 'svelte';
	import Collapse from '$lib/ui/Collapse.svelte';
	import RunLight from '$lib/ui/RunLight.svelte';
	import ToolTime from '$lib/ToolTime.svelte';
	import UserImage from '$lib/UserImage.svelte';
	import { getInlineImage } from '$lib/inlineImages';
	import { t } from '$lib/i18n';
	import { parseToolOutput, toolIntegration, type ToolIntegration } from '$lib/toolSummary';

	let {
		name,
		output,
		args = '',
		running,
		isError,
		integration,
		startedAt,
		endedAt,
		reveal = 0,
		root = '',
		loadImage,
		onFile
	}: {
		name: string;
		output: string;
		args?: string;
		running: boolean;
		isError: boolean;
		integration?: ToolIntegration;
		startedAt?: number;
		endedAt?: number;
		reveal?: number;
		root?: string;
		loadImage?: (path: string) => Promise<string>;
		onFile?: (href: string) => void;
	} = $props();

	const parsed = $derived(parseToolOutput(output));
	const parsedArgs = $derived(parseToolOutput(args));
	const info = $derived(integration ?? toolIntegration(name, parsed));
	const s = (v: unknown) => (typeof v === 'string' ? v : '');

	const errorText = $derived.by(() => {
		const fromParsed = s(parsed?.error);
		if (fromParsed) return fromParsed;
		if (isError && output.trim()) return output.trim();
		return '';
	});
	const failed = $derived(isError || !!errorText);

	const model = $derived(s(parsed?.model) || s(parsedArgs?.model));
	const size = $derived(s(parsed?.size) || s(parsedArgs?.size));
	const quality = $derived(s(parsed?.quality) || s(parsedArgs?.quality));
	const revisedPrompt = $derived(s(parsed?.revised_prompt));

	const paths = $derived.by(() => {
		if (Array.isArray(parsed?.paths)) {
			const list = parsed.paths.filter((p): p is string => typeof p === 'string' && !!p);
			if (list.length) return list;
		}
		if (s(parsed?.kind) === 'image' && typeof parsed?.path === 'string' && parsed.path) return [parsed.path];
		return [] as string[];
	});

	function resolveWorkspacePath(relOrAbs: string): string {
		if (/^([a-zA-Z]:[\\/]|\/)/.test(relOrAbs)) return relOrAbs;
		if (!root) return relOrAbs;
		const base = root.replace(/[\\/]+$/, '');
		const sep = base.includes('\\') ? '\\' : '/';
		return `${base}${sep}${relOrAbs}`;
	}

	const IMG_MIME_WHITELIST = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
	const inlineImageSrc = $derived.by(() => {
		if (!parsed || s(parsed.kind) !== 'image') return null;
		if (typeof parsed.image_ref === 'string' && parsed.image_ref) return getInlineImage(parsed.image_ref);
		if (typeof parsed.base64 !== 'string') return null;
		const mime = s(parsed.mime) || 'image/png';
		const b64 = s(parsed.base64);
		if (!IMG_MIME_WHITELIST.has(mime.toLowerCase())) return null;
		if (!b64.length || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
		return `data:${mime};base64,${b64}`;
	});

	const hasBody = $derived(failed || paths.length > 0 || !!inlineImageSrc || !!output.trim());
	const hasRaw = $derived(!!output.trim() || !!args.trim());

	const rawPayload = $derived.by(() => {
		const parts: Record<string, unknown> = {};
		if (parsedArgs) parts.arguments = parsedArgs;
		else if (args.trim()) parts.arguments = args.trim();
		if (parsed) parts.result = parsed;
		else if (output.trim()) parts.result = output.trim();
		try {
			return JSON.stringify(parts, null, 2);
		} catch {
			return output || args;
		}
	});

	// Keep the integration group open when running, failed, or showing generated images.
	let groupOpen = $state(untrack(() => running || isError || !!parseToolOutput(output)?.error || (Array.isArray(parseToolOutput(output)?.paths) && (parseToolOutput(output)?.paths as unknown[]).length > 0)));
	let callOpen = $state(untrack(() => isError || !!parseToolOutput(output)?.error || (Array.isArray(parseToolOutput(output)?.paths) && (parseToolOutput(output)?.paths as unknown[]).length > 0)));
	let showRaw = $state(false);

	let wasRunning = untrack(() => running);
	$effect(() => {
		if (running === wasRunning) return;
		wasRunning = running;
		if (!running && untrack(() => failed || paths.length > 0 || !!inlineImageSrc)) {
			groupOpen = true;
			callOpen = true;
		}
	});
	$effect(() => {
		if (reveal) {
			groupOpen = true;
			callOpen = true;
		}
	});
</script>

{#snippet integrationGlyph()}
	<svg class="ig-glyph" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
		<circle cx="4.75" cy="4.75" r="2.25" stroke="currentColor" stroke-width="1.35" />
		<circle cx="11.25" cy="4.75" r="2.25" stroke="currentColor" stroke-width="1.35" />
		<circle cx="4.75" cy="11.25" r="2.25" stroke="currentColor" stroke-width="1.35" />
		<circle cx="11.25" cy="11.25" r="2.25" stroke="currentColor" stroke-width="1.35" />
	</svg>
{/snippet}

<div class="ig-card" class:err={failed}>
	<button
		type="button"
		class="ig-head"
		aria-expanded={groupOpen}
		onclick={() => (groupOpen = !groupOpen)}
	>
		<span class="ig-ico">{@render integrationGlyph()}</span>
		<span class="ig-title">{t('chat.usedIntegration', { name: info?.name ?? name })}</span>
		<span class="ig-chev" class:open={groupOpen}><CaretRightIcon size={13} /></span>
	</button>

	<Collapse open={groupOpen}>
		<div class="ig-rail">
			<div class="ig-item">
				<button
					type="button"
					class="ig-child-head"
					aria-expanded={callOpen}
					onclick={() => {
						if (hasBody) callOpen = !callOpen;
					}}
				>
					<span class="ig-ico sm">{@render integrationGlyph()}</span>
					<span class="ig-what">
						<span class="ig-action">{info?.action ?? name}</span>
						{#if model}<span class="ig-pill">{model}</span>{/if}
						{#if size}<span class="ig-pill subtle">{size}</span>{/if}
						{#if quality}<span class="ig-pill subtle">{quality}</span>{/if}
						{#if running}<RunLight />{/if}
					</span>
					<ToolTime spans={[{ startedAt, endedAt, running }]} />
					{#if !running && hasBody}
						<span class="ig-chev" class:open={callOpen}><CaretRightIcon size={13} /></span>
					{/if}
				</button>

				{#if hasBody}
					<Collapse open={callOpen}>
						<div class="ig-body">
							{#if failed}
								<div class="ig-error-box">
									<div class="ig-error-text">{errorText || t('chat.toolError')}</div>
									{#if hasRaw}
										<button
											type="button"
											class="ig-raw-btn"
											class:active={showRaw}
											title={t('chat.toggleRaw')}
											aria-label={t('chat.toggleRaw')}
											onclick={() => (showRaw = !showRaw)}
										>
											<CodeIcon size={14} />
										</button>
									{/if}
								</div>
							{:else if inlineImageSrc || paths.length}
								<div class="ig-media-wrap">
									<div class="ig-media-grid">
										{#if inlineImageSrc}
											<button
												type="button"
												class="ig-thumb-btn"
												onclick={() => onFile?.(paths[0] ?? inlineImageSrc)}
											>
												<img class="ig-thumb" src={inlineImageSrc} alt={model || info?.action || name} />
											</button>
										{/if}
										{#each paths as p (p)}
											{@const full = resolveWorkspacePath(p)}
											<button
												type="button"
												class="ig-thumb-btn"
												onclick={() => onFile?.(full)}
												title={p}
											>
												{#if !inlineImageSrc}
													<UserImage path={full} load={loadImage} />
												{/if}
												<span class="ig-path-chip">{p}</span>
											</button>
										{/each}
									</div>
									{#if hasRaw}
										<button
											type="button"
											class="ig-raw-btn subtle"
											class:active={showRaw}
											title={t('chat.toggleRaw')}
											aria-label={t('chat.toggleRaw')}
											onclick={() => (showRaw = !showRaw)}
										>
											<CodeIcon size={14} />
										</button>
									{/if}
								</div>
								{#if revisedPrompt}
									<p class="ig-revised">{revisedPrompt}</p>
								{/if}
							{:else if output.trim()}
								<div class="ig-output-row">
									<pre class="ig-pre">{output.trim()}</pre>
									{#if hasRaw}
										<button
											type="button"
											class="ig-raw-btn subtle"
											class:active={showRaw}
											title={t('chat.toggleRaw')}
											aria-label={t('chat.toggleRaw')}
											onclick={() => (showRaw = !showRaw)}
										>
											<CodeIcon size={14} />
										</button>
									{/if}
								</div>
							{/if}

							{#if showRaw && hasRaw}
								<pre class="ig-raw">{rawPayload}</pre>
							{/if}
						</div>
					</Collapse>
				{/if}
			</div>
		</div>
	</Collapse>
</div>

<style>
	.ig-card {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.ig-head,
	.ig-child-head {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		max-width: 100%;
		min-height: 24px;
		margin-left: -6px;
		padding: 2px 6px;
		background: none;
		border: none;
		border-radius: var(--r-sm);
		color: var(--dim);
		font-size: var(--fs-xs);
		line-height: 16px;
		cursor: pointer;
		text-align: left;
		transition:
			color var(--t-fast) var(--ease-base),
			background var(--t-fast) var(--ease-base);
	}
	.ig-head:hover,
	.ig-child-head:hover {
		background: var(--surface2);
		color: var(--text);
	}
	.ig-head {
		color: color-mix(in oklab, var(--text) 78%, var(--dim));
		font-weight: 500;
	}
	.ig-title {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.ig-ico {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: color-mix(in oklab, var(--text) 68%, var(--dim));
		flex-shrink: 0;
	}
	.ig-ico.sm {
		color: var(--dim2);
	}
	.ig-glyph {
		display: block;
	}
	.ig-chev {
		display: inline-flex;
		color: var(--dim2);
		flex-shrink: 0;
		transition: transform var(--t-base) var(--ease-base);
	}
	.ig-chev.open {
		transform: rotate(90deg);
	}
	.ig-rail {
		margin-left: 7px;
		padding-left: 14px;
		border-left: 1px solid color-mix(in oklab, var(--border) 78%, transparent);
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.ig-item {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.ig-what {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		overflow: hidden;
	}
	.ig-action {
		font-weight: 500;
		color: color-mix(in oklab, var(--text) 82%, var(--dim));
		white-space: nowrap;
	}
	.ig-pill {
		font-family: var(--font-mono);
		font-size: var(--fs-2xs);
		padding: 1px 6px;
		border-radius: var(--r-full);
		background: color-mix(in oklab, var(--surface2) 90%, transparent);
		border: 1px solid color-mix(in oklab, var(--border) 70%, transparent);
		color: var(--dim);
		white-space: nowrap;
	}
	.ig-pill.subtle {
		background: transparent;
		border-color: color-mix(in oklab, var(--border) 55%, transparent);
		color: var(--dim2);
	}
	.ig-body {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-top: 2px;
	}
	/* Matches the translucent crimson rounded glass error box from the reference screenshot */
	.ig-error-box {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 11px 14px;
		border-radius: 10px;
		background: color-mix(in oklab, var(--err) 22%, rgba(80, 12, 18, 0.25));
		border: 1px solid color-mix(in oklab, var(--err) 46%, transparent);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		color: color-mix(in oklab, var(--text) 94%, var(--err));
	}
	.ig-error-text {
		flex: 1;
		min-width: 0;
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
		line-height: 1.55;
		white-space: pre-wrap;
		word-break: break-word;
	}
	.ig-raw-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 26px;
		height: 26px;
		flex-shrink: 0;
		padding: 0;
		border: 1px solid transparent;
		border-radius: var(--r-sm);
		background: transparent;
		color: color-mix(in oklab, var(--text) 62%, transparent);
		cursor: pointer;
		transition:
			color var(--t-fast) var(--ease-base),
			background var(--t-fast) var(--ease-base),
			border-color var(--t-fast) var(--ease-base);
	}
	.ig-raw-btn:hover,
	.ig-raw-btn.active {
		background: color-mix(in oklab, var(--text) 10%, transparent);
		color: var(--text);
		border-color: color-mix(in oklab, var(--border) 75%, transparent);
	}
	.ig-raw-btn.subtle {
		color: var(--dim2);
	}
	.ig-media-wrap,
	.ig-output-row {
		display: inline-flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		width: fit-content;
		max-width: 100%;
		padding: 10px;
		border-radius: 10px;
		background: color-mix(in oklab, var(--surface) 88%, transparent);
		border: 1px solid color-mix(in oklab, var(--border) 75%, transparent);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
	}
	.ig-media-grid {
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-width: 0;
	}
	.ig-thumb-btn {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 6px;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
		text-align: left;
		max-width: 240px;
	}
	.ig-thumb {
		display: block;
		max-width: 220px;
		max-height: 220px;
		border-radius: 8px;
		border: 1px solid var(--border);
		object-fit: cover;
	}
	.ig-thumb-btn :global(img) {
		display: block;
		max-width: 220px;
		max-height: 220px;
		border-radius: 8px;
		border: 1px solid var(--border);
		object-fit: cover;
	}
	.ig-path-chip {
		font-family: var(--font-mono);
		font-size: var(--fs-2xs);
		color: var(--dim);
		background: var(--surface2);
		border: 1px solid color-mix(in oklab, var(--border) 65%, transparent);
		border-radius: var(--r-sm);
		padding: 2px 6px;
		max-width: 220px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.ig-revised {
		margin: 0;
		font-size: var(--fs-xs);
		line-height: 1.5;
		color: var(--dim);
	}
	.ig-pre,
	.ig-raw {
		margin: 0;
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
		line-height: 1.5;
		color: var(--dim);
		white-space: pre-wrap;
		word-break: break-word;
		max-height: 220px;
		overflow: auto;
	}
	.ig-raw {
		padding: 10px 12px;
		border-radius: 8px;
		background: color-mix(in oklab, var(--surface) 94%, transparent);
		border: 1px solid color-mix(in oklab, var(--border) 70%, transparent);
	}
</style>
