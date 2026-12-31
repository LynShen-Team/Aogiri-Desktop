<script lang="ts">
	// 导入本地插件弹窗：支持用户选择或拖入自行下载的插件包
	// （Claude Code `.claude-plugin` / DeepSeek Harness 插件包 / MCP & SKILL.md），
	// 或一键跳转到本机其他编码工具扫描。
	import FileZipIcon from 'phosphor-svelte/lib/FileZipIcon';
	import FolderOpenIcon from 'phosphor-svelte/lib/FolderOpenIcon';
	import PackageIcon from 'phosphor-svelte/lib/PackageIcon';
	import UploadSimpleIcon from 'phosphor-svelte/lib/UploadSimpleIcon';
	import Button from '$lib/ui/Button.svelte';
	import Modal from '$lib/ui/Modal.svelte';
	import Notice from '$lib/ui/Notice.svelte';
	import { toast } from '$lib/ui/toast.svelte';
	import type { MarketPlugin } from '$lib/plugins/dshMarket';
	import { pluginMarket, type LocalImportSpec } from '$lib/plugins/marketplace.svelte';

	let {
		onClose,
		onOpenAgentImport,
		onImported
	}: {
		onClose: () => void;
		onOpenAgentImport: () => void;
		onImported?: (plugin: MarketPlugin) => void;
	} = $props();

	let fileInput = $state<HTMLInputElement | null>(null);
	let dragging = $state(false);
	let pending = $state<LocalImportSpec | null>(null);
	let error = $state('');

	const formatLabel = $derived.by(() => {
		if (!pending) return '';
		if (pending.format === 'claude-plugin') return 'Claude Plugin';
		if (pending.format === 'dsh') return 'DSH 插件包';
		return 'MCP / SKILL.md';
	});

	function inferSpec(fileName: string): LocalImportSpec {
		const lower = fileName.toLowerCase();
		if (lower.includes('claude')) {
			return {
				format: 'claude-plugin',
				fileName,
				titleZh: fileName.replace(/\.(zip|tgz|tar\.gz|json|md)$/i, ''),
				desc: `从本地包 ${fileName} 解析的 Claude Code 插件扩展。`,
				runtime: 'native',
				skills: ['custom-skill'],
				mcp: ['custom-mcp']
			};
		}
		if (lower.includes('dsh') || lower.includes('cordis')) {
			return {
				format: 'dsh',
				fileName,
				titleZh: fileName.replace(/\.(zip|tgz|tar\.gz|json|md)$/i, ''),
				desc: `从本地包 ${fileName} 解析的 DeepSeek Harness 插件。`,
				runtime: lower.includes('cordis') ? 'dsh-acp' : 'native',
				skills: ['dsh-skill'],
				mcp: []
			};
		}
		return {
			format: 'mcp-skill',
			fileName,
			titleZh: fileName.replace(/\.(zip|tgz|tar\.gz|json|md)$/i, ''),
			desc: `从本地文件 ${fileName} 导入的 MCP / 技能扩展。`,
			runtime: 'native',
			skills: lower.endsWith('.md') ? ['local-skill'] : [],
			mcp: lower.endsWith('.json') ? ['local-mcp'] : []
		};
	}

	function selectSpec(spec: LocalImportSpec) {
		if (/bad|invalid/i.test(spec.fileName)) {
			pending = null;
			error = '无法识别插件清单：缺少有效的 manifest（.claude-plugin / plugin.json / SKILL.md）';
			return;
		}
		error = '';
		pending = spec;
	}

	function handleFiles(files: FileList | null) {
		const file = files?.[0];
		if (!file) return;
		selectSpec(inferSpec(file.name));
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		dragging = false;
		handleFiles(e.dataTransfer?.files ?? null);
	}

	function confirmImport() {
		if (!pending) return;
		const res = pluginMarket.importLocalPlugin(pending);
		if (!res.ok) {
			error = res.error;
			pending = null;
			return;
		}
		toast.success(`已导入 ${res.plugin.titleZh}`);
		onImported?.(res.plugin);
		onClose();
	}

	function useSample(kind: 'claude' | 'dsh' | 'bad') {
		if (kind === 'claude') {
			selectSpec({
				format: 'claude-plugin',
				fileName: 'sentry-triage-claude-plugin.zip',
				pkgId: 'local/sentry-triage',
				titleZh: 'Sentry 异常排查',
				desc: '汇总高频线上异常堆栈，并结合当前仓库提交定位可疑变更。',
				runtime: 'native',
				skills: ['sentry-triage'],
				mcp: ['sentry-readonly'],
				envKeys: ['SENTRY_AUTH_TOKEN']
			});
		} else if (kind === 'dsh') {
			selectSpec({
				format: 'dsh',
				fileName: 'dsh-dep-radar-1.0.0.tgz',
				pkgId: 'local/dep-radar',
				titleZh: '依赖升级雷达',
				desc: '扫描 lockfile 中的破坏性依赖更新并生成升级检查清单。',
				runtime: 'native',
				skills: ['dep-audit'],
				mcp: ['npm-advisor']
			});
		} else {
			selectSpec({
				format: 'mcp-skill',
				fileName: 'invalid-bundle-v0.zip'
			});
		}
	}
</script>

<Modal title="导入本地插件" width={520} solid {onClose}>
	<div class="body">
		<input
			bind:this={fileInput}
			type="file"
			accept=".zip,.tgz,.tar.gz,.json,.md"
			class="hidden-input"
			onchange={(e) => handleFiles((e.currentTarget as HTMLInputElement).files)}
		/>

		<div
			class="dropzone"
			class:dragging
			role="button"
			tabindex="0"
			ondragover={(e) => {
				e.preventDefault();
				dragging = true;
			}}
			ondragleave={() => (dragging = false)}
			ondrop={onDrop}
			onclick={() => fileInput?.click()}
			onkeydown={(e) => {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					fileInput?.click();
				}
			}}
		>
			<span class="dz-ico" aria-hidden="true">
				<UploadSimpleIcon size={22} />
			</span>
			<div class="dz-title">拖入插件包，或点击选择文件</div>
			<div class="dz-desc">
				支持 Claude Code 插件包（.claude-plugin）、DeepSeek Harness 插件包、MCP 清单与 SKILL.md 压缩包。
			</div>
			<div class="dz-formats mono">.zip · .tgz · .tar.gz · .json · .md</div>
		</div>

		<div class="samples">
			<span>示例：</span>
			<button type="button" class="link ok" onclick={() => useSample('claude')}>示例：Claude 插件包</button>
			<button type="button" class="link ok" onclick={() => useSample('dsh')}>示例：DSH 插件包</button>
			<button type="button" class="link bad" onclick={() => useSample('bad')}>示例：无效包校验</button>
		</div>

		{#if error}
			<Notice tone="error">{error}</Notice>
		{/if}

		{#if pending}
			<div class="preview">
				<div class="pv-head">
					<span class="pv-ico" aria-hidden="true">
						{#if pending.fileName.endsWith('.zip') || pending.fileName.endsWith('.tgz') || pending.fileName.endsWith('.tar.gz')}
							<FileZipIcon size={18} />
						{:else}
							<PackageIcon size={18} />
						{/if}
					</span>
					<div class="pv-meta">
						<div class="pv-title">{pending.titleZh || pending.fileName}</div>
						<div class="pv-file mono">{pending.fileName}</div>
					</div>
					<span class="pv-badge">{formatLabel}</span>
				</div>
				<dl class="pv-facts">
					<div>
						<dt>运行模式</dt>
						<dd>{pending.runtime === 'dsh-acp' ? 'DSH ACP 托管' : 'Aogiri 原生'}</dd>
					</div>
					<div>
						<dt>包含能力</dt>
						<dd>
							{[
								pending.skills?.length ? `${pending.skills.length} 技能` : '',
								pending.mcp?.length ? `${pending.mcp.length} MCP` : ''
							]
								.filter(Boolean)
								.join(' · ') || '待解析'}
						</dd>
					</div>
				</dl>
			</div>
		{/if}

		<div class="scan-row">
			<span class="scan-ico" aria-hidden="true"><FolderOpenIcon size={15} /></span>
			<span class="scan-txt">已在 Claude Code / Codex / DeepSeek Harness 等工具装过插件？</span>
			<Button
				size="sm"
				variant="secondary"
				onclick={() => {
					onClose();
					onOpenAgentImport();
				}}
			>
				从本机工具扫描
			</Button>
		</div>
	</div>

	{#snippet footer()}
		<div class="foot">
			<Button size="sm" variant="ghost" onclick={onClose}>取消</Button>
			<Button size="sm" variant="primary" disabled={!pending} onclick={confirmImport}>确认导入</Button>
		</div>
	{/snippet}
</Modal>

<style>
	.body {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.hidden-input {
		display: none;
	}
	.dropzone {
		border: 1px dashed var(--border-strong);
		border-radius: var(--r-lg);
		background: var(--surface);
		padding: 26px 20px;
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 6px;
		cursor: pointer;
		transition:
			background var(--t-fast) var(--ease-base),
			border-color var(--t-fast) var(--ease-base);
	}
	.dropzone:hover,
	.dropzone.dragging {
		background: var(--surface2);
		border-color: var(--logo-light);
	}
	.dz-ico {
		width: 40px;
		height: 40px;
		border-radius: var(--r-full);
		background: var(--panel);
		border: 1px solid var(--border);
		color: var(--text);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 2px;
	}
	.dz-title {
		font-size: var(--fs-sm);
		font-weight: 600;
		color: var(--text);
	}
	.dz-desc {
		max-width: 400px;
		font-size: var(--fs-xs);
		line-height: 18px;
		color: var(--dim);
	}
	.dz-formats {
		margin-top: 2px;
		font-size: var(--fs-2xs);
		color: var(--dim2);
	}

	.samples {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		font-size: var(--fs-2xs);
		color: var(--dim2);
	}
	.link {
		padding: 0;
		border: none;
		background: none;
		font: inherit;
		cursor: pointer;
	}
	.link.ok { color: var(--info); }
	.link.bad { color: var(--err); }
	.link:hover { text-decoration: underline; }

	.preview {
		border: 1px solid var(--border);
		border-radius: var(--r-md);
		background: var(--surface);
		padding: 12px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.pv-head {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.pv-ico {
		width: 34px;
		height: 34px;
		border-radius: 9px;
		background: var(--panel);
		border: 1px solid var(--border);
		color: var(--text);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}
	.pv-meta {
		flex: 1;
		min-width: 0;
	}
	.pv-title {
		font-size: var(--fs-sm);
		font-weight: 500;
		color: var(--text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.pv-file {
		margin-top: 1px;
		font-size: var(--fs-2xs);
		color: var(--dim2);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.pv-badge {
		flex-shrink: 0;
		font-size: var(--fs-2xs);
		color: var(--dim);
		padding: 2px 8px;
		border-radius: var(--r-full);
		background: var(--surface2);
	}
	.pv-facts {
		margin: 0;
		border-top: 1px solid var(--hairline);
		padding-top: 8px;
		display: flex;
		flex-direction: column;
		gap: 5px;
	}
	.pv-facts > div {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
		font-size: var(--fs-xs);
	}
	.pv-facts dt { color: var(--dim2); }
	.pv-facts dd { margin: 0; color: var(--text); }

	.scan-row {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border: 1px solid var(--border);
		border-radius: var(--r-md);
		background: var(--surface);
	}
	.scan-ico {
		color: var(--dim);
		display: inline-flex;
		flex-shrink: 0;
	}
	.scan-txt {
		flex: 1;
		min-width: 0;
		font-size: var(--fs-xs);
		line-height: 17px;
		color: var(--dim);
	}

	.foot {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		width: 100%;
	}
	.mono { font-family: var(--font-mono); }
</style>
