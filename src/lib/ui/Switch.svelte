<script lang="ts">
	let {
		checked = $bindable(),
		label,
		disabled = false,
		onChange
	}: { checked: boolean; label?: string; disabled?: boolean; onChange?: (checked: boolean) => void } = $props();

	function toggle() {
		checked = !checked;
		onChange?.(checked);
	}
</script>

<button class="sw" class:on={checked} role="switch" aria-checked={checked} aria-label={label} {disabled} onclick={toggle}>
	<span class="knob"></span>
</button>

<style>
	.sw {
		width: 36px;
		height: 20px;
		border-radius: var(--r-full);
		border: none;
		background: var(--surface2);
		box-shadow: inset 0 0 0 1px var(--border);
		cursor: pointer;
		padding: 0;
		position: relative;
		flex-shrink: 0;
		transition:
			background 180ms cubic-bezier(0.22, 1, 0.36, 1),
			box-shadow 180ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.sw.on {
		background: var(--accent);
		box-shadow: none;
	}
	.knob {
		position: absolute;
		top: 2px;
		left: 2px;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: var(--on-accent);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.22);
		transition:
			transform 220ms cubic-bezier(0.22, 1, 0.36, 1),
			width 140ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.sw.on .knob {
		transform: translateX(16px);
	}
	.sw:active:not(:disabled) .knob {
		width: 19px;
	}
	.sw.on:active:not(:disabled) .knob {
		transform: translateX(13px);
	}
	.sw:focus-visible {
		outline: 2px solid var(--brand);
		outline-offset: 2px;
	}
	.sw:disabled {
		opacity: 0.45;
		cursor: default;
	}
</style>
