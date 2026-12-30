<script lang="ts">
	import { untrack } from 'svelte';
	import type { EffortLevel } from './effort';

	// 60fps high-DPI Canvas living 3D dot constellation (sibling to DotGlyph.svelte).
	// Fixed pool of 20 dots with smooth exponential morphing between tiers.
	// Supports continuous `progress` (0..4) for 1:1 real-time scrubbing.
	// Monochrome Aogiri foreground ink for levels 0..3; warm Aogiri amber
	// (--logo-light / --logo-light-from) for Max (level 4).
	let {
		level,
		progress = null,
		accent = '',
		size = 16,
		animated = true
	}: {
		level: EffortLevel;
		/** Optional continuous 0..4 position while dragging the effort scrubber. */
		progress?: number | null;
		accent?: string;
		size?: number;
		animated?: boolean;
	} = $props();

	let canvasEl = $state<HTMLCanvasElement>();

	const N = 20;
	const TAU = Math.PI * 2;
	const GOLDEN = Math.PI * (3 - Math.sqrt(5));

	interface DotState {
		x: number;
		y: number;
		r: number;
		a: number;
		tint: number; // 0 = foreground text, 1 = Aogiri amber palette
		tr: number;
		tg: number;
		tb: number;
	}

	function parseCssColor(raw: string, fallback: [number, number, number] = [236, 236, 236]): [number, number, number] {
		const s = raw.trim();
		const m = s.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
		if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
		if (s.startsWith('#')) {
			const hex = s.slice(1);
			if (hex.length === 3) {
				return [
					parseInt(hex[0] + hex[0], 16),
					parseInt(hex[1] + hex[1], 16),
					parseInt(hex[2] + hex[2], 16)
				];
			}
			if (hex.length >= 6) {
				return [
					parseInt(hex.slice(0, 2), 16),
					parseInt(hex.slice(2, 4), 16),
					parseInt(hex.slice(4, 6), 16)
				];
			}
		}
		return fallback;
	}

	function lerp(a: number, b: number, k: number): number {
		return a + (b - a) * k;
	}

	function amberBlend(
		a: [number, number, number],
		b: [number, number, number],
		k: number
	): [number, number, number] {
		return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
	}

	function targetPose(
		lv: EffortLevel,
		t: number,
		amberBase: [number, number, number],
		amberLight: [number, number, number]
	): DotState[] {
		const out: DotState[] = [];
		const C = 0.5;

		if (lv === 0) {
			// None: 6 quiet dim dots resting in a calm ring.
			for (let i = 0; i < N; i++) {
				const idx = i % 6;
				const ang = (idx / 6) * TAU - Math.PI / 2;
				const visible = i < 6;
				out.push({
					x: C + Math.cos(ang) * 0.28,
					y: C + Math.sin(ang) * 0.28,
					r: visible ? 0.048 : 0.01,
					a: visible ? 0.34 : 0,
					tint: 0,
					tr: amberBase[0],
					tg: amberBase[1],
					tb: amberBase[2]
				});
			}
			return out;
		}

		if (lv === 1) {
			// Low: 1 calm centered breathing core + 2 slow harmonic satellites.
			const breath = Math.sin((t / 3400) * TAU);
			const drift = (t / 6400) * TAU;
			for (let i = 0; i < N; i++) {
				if (i === 0) {
					out.push({
						x: C,
						y: C,
						r: 0.095 + 0.018 * breath,
						a: 0.8 + 0.16 * breath,
						tint: 0,
						tr: amberBase[0],
						tg: amberBase[1],
						tb: amberBase[2]
					});
				} else if (i === 1 || i === 2) {
					const ang = drift + (i === 2 ? Math.PI : 0);
					const rx = 0.31;
					const ry = 0.14;
					const x = rx * Math.cos(ang);
					const y = ry * Math.sin(ang);
					const tilt = -0.35;
					out.push({
						x: C + x * Math.cos(tilt) - y * Math.sin(tilt),
						y: C + x * Math.sin(tilt) + y * Math.cos(tilt),
						r: 0.046,
						a: 0.44 + 0.12 * Math.sin(ang),
						tint: 0,
						tr: amberBase[0],
						tg: amberBase[1],
						tb: amberBase[2]
					});
				} else {
					out.push({
						x: C,
						y: C,
						r: 0.012,
						a: 0,
						tint: 0,
						tr: amberBase[0],
						tg: amberBase[1],
						tb: amberBase[2]
					});
				}
			}
			return out;
		}

		if (lv === 2) {
			// Medium: 6 crisp dots gliding along a tilted 3D harmonic ellipse.
			const phase = (t / 4200) * TAU;
			const tilt = 0.42;
			const rx = 0.34;
			const rz = 0.28;
			for (let i = 0; i < N; i++) {
				const k = i < 6 ? i : i % 6;
				const ang = (k / 6) * TAU + phase;
				const px = Math.cos(ang) * rx;
				const pz = Math.sin(ang) * rz;
				const py = -pz * 0.48;
				const x = px * Math.cos(tilt) - py * Math.sin(tilt);
				const y = px * Math.sin(tilt) + py * Math.cos(tilt);
				const near = (pz / rz + 1) * 0.5;
				const visible = i < 6;
				out.push({
					x: C + x,
					y: C + y,
					r: visible ? 0.042 + 0.032 * near : 0.012,
					a: visible ? 0.28 + 0.68 * near ** 1.3 : 0,
					tint: 0,
					tr: amberBase[0],
					tg: amberBase[1],
					tb: amberBase[2]
				});
			}
			return out;
		}

		if (lv === 3) {
			// High: 12 crisp monochrome ink dots in two counter-tilted 3D orbital planes.
			const phase = (t / 3800) * TAU;
			for (let i = 0; i < N; i++) {
				const plane = i < 6 ? 0 : 1;
				const idx = i % 6;
				const ang = (idx / 6) * TAU + (plane === 0 ? phase : -phase * 0.85 + 0.52);
				const r0 = plane === 0 ? 0.35 : 0.27;
				const px = Math.cos(ang) * r0;
				const pz = Math.sin(ang) * r0;
				const py = Math.sin(ang) * (plane === 0 ? 0.14 : -0.18);
				const tilt = plane === 0 ? 0.48 : -0.62;
				const x = px * Math.cos(tilt) - py * Math.sin(tilt);
				const y = px * Math.sin(tilt) + py * Math.cos(tilt);
				const near = (pz / r0 + 1) * 0.5;
				const visible = i < 12;
				out.push({
					x: C + x,
					y: C + y,
					r: visible ? 0.036 + 0.034 * near : 0.012,
					a: visible ? 0.3 + 0.7 * near ** 1.25 : 0,
					tint: 0,
					tr: amberBase[0],
					tg: amberBase[1],
					tb: amberBase[2]
				});
			}
			return out;
		}

		// Max / XHigh / Ultra (level 4): full 20-dot living 3D Fibonacci sphere
		// glowing in Aogiri's warm brand amber (--logo-light / --logo-light-from).
		const radius = 0.36;
		const tilt = 0.36;
		const spin = (t / 5600) * TAU;
		const shimmer = t / 4800;
		for (let i = 0; i < N; i++) {
			const lat0 = 1 - (2 * (i + 0.5)) / N;
			const lat = Math.max(-0.96, Math.min(0.96, lat0 + 0.06 * Math.sin((t / 3200) * TAU + i * 1.4)));
			const ring = Math.sqrt(1 - lat * lat);
			const lon = i * GOLDEN + spin * (0.78 + 0.3 * ring);
			const sx = ring * Math.cos(lon);
			const sz0 = ring * Math.sin(lon);
			const sy = lat * Math.cos(tilt) - sz0 * Math.sin(tilt);
			const sz = lat * Math.sin(tilt) + sz0 * Math.cos(tilt);
			const near = (sz + 1) * 0.5;
			const wave = 0.5 + 0.5 * Math.sin(shimmer * TAU + lat0 * 2.1 + lon * 0.45);
			const [ar, ag, ab] = amberBlend(amberBase, amberLight, near * 0.55 + wave * 0.35);
			out.push({
				x: C + sx * radius,
				y: C - sy * radius,
				r: 0.028 + 0.038 * near,
				a: 0.24 + 0.76 * near ** 1.25,
				tint: 0.88,
				tr: ar,
				tg: ag,
				tb: ab
			});
		}
		return out;
	}

	function blendedPose(
		p: number,
		t: number,
		amberBase: [number, number, number],
		amberLight: [number, number, number]
	): DotState[] {
		const clamped = Math.max(0, Math.min(4, p));
		const lo = Math.floor(clamped) as EffortLevel;
		const hi = Math.min(4, Math.ceil(clamped)) as EffortLevel;
		if (lo === hi) return targetPose(lo, t, amberBase, amberLight);
		const frac = clamped - lo;
		const a = targetPose(lo, t, amberBase, amberLight);
		const b = targetPose(hi, t, amberBase, amberLight);
		const out: DotState[] = [];
		for (let i = 0; i < N; i++) {
			out.push({
				x: lerp(a[i].x, b[i].x, frac),
				y: lerp(a[i].y, b[i].y, frac),
				r: lerp(a[i].r, b[i].r, frac),
				a: lerp(a[i].a, b[i].a, frac),
				tint: lerp(a[i].tint, b[i].tint, frac),
				tr: lerp(a[i].tr, b[i].tr, frac),
				tg: lerp(a[i].tg, b[i].tg, frac),
				tb: lerp(a[i].tb, b[i].tb, frac)
			});
		}
		return out;
	}

	let liveProgress = $state<number>(0);
	$effect(() => {
		liveProgress = progress ?? level;
	});

	$effect(() => {
		const canvas = canvasEl;
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		const sz = size;
		const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 3) : 1;
		canvas.width = Math.max(1, Math.round(sz * dpr));
		canvas.height = Math.max(1, Math.round(sz * dpr));

		const reduced =
			typeof window !== 'undefined' &&
			typeof window.matchMedia === 'function' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches;

		const isLight = () =>
			typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';

		const readAmber = (): [[number, number, number], [number, number, number]] => {
			if (typeof document === 'undefined') return [[240, 164, 101], [255, 227, 188]];
			const cs = getComputedStyle(document.documentElement);
			const light = isLight();
			const baseFallback: [number, number, number] = light ? [194, 88, 31] : [240, 164, 101];
			const lightFallback: [number, number, number] = light ? [217, 101, 47] : [255, 227, 188];
			return [
				parseCssColor(cs.getPropertyValue('--logo-light'), baseFallback),
				parseCssColor(cs.getPropertyValue('--logo-light-from'), lightFallback)
			];
		};

		const baseColor = () => parseCssColor(getComputedStyle(canvas).color);

		const [initBase, initLight] = readAmber();
		let dots: DotState[] = blendedPose(untrack(() => liveProgress), performance.now(), initBase, initLight);
		let raf = 0;
		let lastTs = performance.now();

		function draw(list: DotState[]) {
			if (!ctx) return;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, sz, sz);
			const [br, bg, bb] = baseColor();
			for (let i = 0; i < list.length; i++) {
				const d = list[i];
				if (d.a <= 0.01 || d.r <= 0.002) continue;
				const r = Math.round(lerp(br, d.tr, d.tint));
				const g = Math.round(lerp(bg, d.tg, d.tint));
				const b = Math.round(lerp(bb, d.tb, d.tint));
				ctx.fillStyle = `rgba(${r},${g},${b},${Math.min(1, d.a).toFixed(3)})`;
				ctx.beginPath();
				ctx.arc(d.x * sz, d.y * sz, d.r * sz, 0, TAU);
				ctx.fill();
			}
		}

		if (!animated || reduced) {
			draw(dots);
			return;
		}

		let stopped = false;
		const step = (now: number) => {
			if (stopped) return;
			if (typeof document !== 'undefined' && document.hidden) {
				raf = 0;
				return;
			}
			const dt = Math.min(48, Math.max(4, now - lastTs));
			lastTs = now;
			const k = 1 - Math.exp(-dt / 80); // responsive real-time scrub & morph
			const [ab, al] = readAmber();
			const target = blendedPose(liveProgress, now, ab, al);
			for (let i = 0; i < N; i++) {
				const d = dots[i];
				const tg = target[i];
				d.x = lerp(d.x, tg.x, k);
				d.y = lerp(d.y, tg.y, k);
				d.r = lerp(d.r, tg.r, k);
				d.a = lerp(d.a, tg.a, k);
				d.tint = lerp(d.tint, tg.tint, k);
				d.tr = lerp(d.tr, tg.tr, k);
				d.tg = lerp(d.tg, tg.tg, k);
				d.tb = lerp(d.tb, tg.tb, k);
			}
			draw(dots);
			raf = requestAnimationFrame(step);
		};

		const onVis = () => {
			if (stopped) return;
			if (!document.hidden && !raf) {
				lastTs = performance.now();
				raf = requestAnimationFrame(step);
			}
		};
		if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);

		raf = requestAnimationFrame(step);

		return () => {
			stopped = true;
			if (raf) cancelAnimationFrame(raf);
			if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
		};
	});
</script>

<canvas
	bind:this={canvasEl}
	class="eglyph"
	style:width="{size}px"
	style:height="{size}px"
	style:--effort-accent={accent || 'var(--accent)'}
	aria-hidden="true"
></canvas>

<style>
	.eglyph {
		display: block;
		flex-shrink: 0;
		color: currentColor;
	}
</style>
