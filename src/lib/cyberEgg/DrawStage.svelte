<script lang="ts">
	// cyber-egg.spec.md CE-R1..CE-R5: today's draw as a pack opening (the gateway's draw-stage.tsx).
	//   1. The sealed pack: the player tears it by hand (Enter on it tears it by itself).
	//   2. The stack slides out of the mouth, the wrapper drops away, five cards fan out face down.
	//   3. Pick one. Only now does the server draw, so nothing can be read from the page before.
	//   4. The picked card goes to its place; light from behind it hints the tier (a gilt card glows
	//      silver first, then gold); it turns over and its picture stands up off the face. The four
	//      others turn over small, beside it.
	//   5. The result: what it gave, until when, a conversation on it.
	// A click or Esc skips to the end; reduced motion gets the end at once.
	import { tick, untrack } from 'svelte';
	import ChatCircleIcon from 'phosphor-svelte/lib/ChatCircleIcon';
	import Button from '$lib/ui/Button.svelte';
	import { toast } from '$lib/ui/toast.svelte';
	import { t } from '$lib/i18n';
	import Card3D from './Card3D.svelte';
	import CardViewer, { type ViewerItem } from './CardViewer.svelte';
	import Pack from './Pack.svelte';
	import Motes from './Motes.svelte';
	import { TIER_LOOK, cardById, type Tier as CardTier } from './art';
	import type { TearHint } from './card/pack-engine';
	import { playDeal, playFlip, playReveal, playRustle } from './card/sound';
	import { GatewayError } from '$lib/protocol';
	import { eggApi, eggErrorText, type EggDraw, type EggMe } from './api';

	type EggPicked = { me: EggMe; draw: EggDraw; secret: string | null };
	import { left, tokenParts, wan } from './format';
	import { getLocale } from '$lib/i18n';
	import { openWebEgg } from './web';
	import { egg } from './store.svelte';
	import { bonusBlock, extraDraws, heldLater, lockedShort, eggBlock, extraChance, usable, yuan } from './eligibility';

	type Phase = 'sealed' | 'dealing' | 'fanned' | 'picking' | 'revealing' | 'done';
	interface Spot {
		x: number;
		y: number;
		w: number;
		rot: number;
		z: number;
		opacity: number;
		ms: number;
		delay: number;
	}
	type Aura = { level: number; color: string; glow: string; prism: boolean; rays: boolean };

	let {
		me,
		now,
		bonus = false,
		onDrawn,
		onChat,
		onBonus,
		onRefused,
		onTopUp
	}: {
		me: EggMe;
		now: number;
		/** CE-H2: this pack is one of the round's extra chances. */
		bonus?: boolean;
		onDrawn: (result: EggPicked) => void;
		/** Start a conversation on today's tokens. */
		onChat: () => void;
		/** Open another pack with an extra chance (offered under the result while some are left). */
		onBonus?: () => void;
		/** The gateway refused the draw for want of a chance (409 `cyber_egg_no_chance`) or of eligibility (403
		 *  `cyber_egg_not_eligible`): `me` has been read again; leave this stage for one built from it. */
		onRefused?: () => void;
		/** The fix for a balance below the round's minimum: the app's store. */
		onTopUp?: () => void;
	} = $props();

	// CE-UI-2: why the pack can't be opened now; an extra pack only while a chance it can draw is held (owner
	// 2026-12-07: five cards dealt on a count the gateway no longer had, then 「没有可用的额外机会了」).
	const block = $derived(bonus ? bonusBlock(me) : eggBlock(me));
	/** The extra draws the gateway can open now (eligibility.ts usable), for the badge and the button; a bonus stage's own
	 *  line counts every usable chance (eligibility.ts bonusBlock). */
	const extra = $derived(extraDraws(me));
	/** Chances held that can't open a pack now: the funds rule's, and 00:00's. */
	const later = $derived(heldLater(me));
	const locked = $derived(lockedShort(me));
	const blockText = $derived.by(() => {
		if (!block) return '';
		if (block.kind === 'funds') {
			// CE-E1a: each missed condition with its own numbers (an older gateway gives one line).
			const { balance, own } = block.missed;
			if (balance || own) {
				const min = yuan(block.min_fen);
				const lines = [
					...(balance ? [t('egg.block.fundsBalance', { min, now: yuan(balance.now_fen), short: yuan(balance.short_fen) })] : []),
					...(own ? [t('egg.block.fundsOwn', { min, own: yuan(own.own_fen), short: yuan(own.short_fen) })] : []),
					...(block.plan ? [t('egg.block.fundsOrPlan', { plan: block.plan })] : [])
				];
				return lines.join(' ');
			}
			return block.plan
				? t('egg.block.fundsPlan', { min: yuan(block.min_fen), short: yuan(block.short_fen), plan: block.plan })
				: t('egg.block.funds', { min: yuan(block.min_fen), short: yuan(block.short_fen) });
		}
		if (block.kind === 'age')
			return block.at ? t('egg.block.ageOn', { days: block.days, date: new Date(block.at).toLocaleDateString() }) : t('egg.block.age', { days: block.days });
		if (block.kind === 'no_chance') return [t('egg.block.no_chance'), laterLine].filter(Boolean).join(' ');
		return t(`egg.block.${block.kind}`);
	});

	// CE-H2: another pack is offered only when the gateway would open it; while the extra chances wait (today's pool
	// drawn out, the round paused or over) the result says why instead.
	const chance = $derived(extraChance(me));
	/** 「21 小时 13 分」 until `at`. */
	const leftText = (at: number) => {
		const l = left(at, now);
		return !l ? t('egg.result.leftM', { m: 0 }) : l.h > 0 ? t('egg.result.leftHm', { h: l.h, m: l.m }) : t('egg.result.leftM', { m: l.m });
	};
	/** What waits, in one short line (v2): chances held for the funds rule, or what 00:00 brings. */
	const laterLine = $derived(
		later.needsFunds > 0
			? t('egg.result.needsFunds', { n: later.needsFunds })
			: later.tomorrow > 0
				? t('egg.result.tomorrow', { n: later.tomorrow, left: leftText(me.next_draw_at) })
				: ''
	);
	// The line beside 「再抽一次」, as the website's againLine: when the next pack opens, or why the extra chances wait.
	const againLine = $derived(
		chance.kind === 'dry'
			? chance.lastDay
				? t('egg.result.waitDryLast')
				: t('egg.result.heldDry', { left: leftText(me.next_draw_at) })
			: chance.kind === 'stopped'
				? t(chance.state === 'paused' ? 'egg.result.waitPaused' : 'egg.result.waitEnded')
				: me.count
					? laterLine || t('egg.result.noneLeft')
					: t('egg.result.againWhen', { left: leftText(me.next_draw_at) })
	);

	/** The width a card is drawn at; smaller places scale it down (keeps the art crisp). */
	const BASE_W = 300;
	/** Where on the frame the glints come (% of the aura's box), and when. */
	const GLINTS: Array<[number, number, number]> = [
		[31.5, 24, 0],
		[68.6, 47, -1.6],
		[43, 76.6, -3.1]
	];
	const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

	// Opened today already (a later visit): the result, drawn directly.
	const initial = untrack(() => (bonus ? null : me.today));
	let phase = $state<Phase>(initial ? 'done' : 'sealed');
	let staticResult = $state(!!initial);
	let stage = $state<HTMLDivElement>();
	let packBox = $state<HTMLDivElement>();
	let chosenSlot = $state<HTMLDivElement>();
	const otherSlots: Array<HTMLDivElement | undefined> = [];
	const shakeEls: Array<HTMLDivElement | undefined> = [];
	let spinEl = $state<HTMLDivElement>();
	let size = $state({ w: 0, h: 0 });
	let spots = $state<Spot[]>([]);
	let picked = $state<number | null>(null);
	let result = $state<EggPicked | null>(null);
	let faceUp = $state([false, false, false, false, false]);
	let pop = $state(0);
	let pose = $state<{ x: number; y: number } | null>(null);
	let lift = $state(0);
	let aura = $state<Aura>({ level: 0, color: '#fff', glow: '#c2b391', prism: false, rays: false });
	let motes = $state<'gold' | 'prism' | null>(null);
	let shown = $state(!!initial);
	let tearHint = $state<TearHint>(null);

	// Waits that a skip resolves at once.
	let skipped = false;
	const pending = new Set<() => void>();
	function wait(ms: number) {
		return new Promise<void>((resolve) => {
			if (skipped || ms <= 0) return resolve();
			const done = () => {
				pending.delete(done);
				window.clearTimeout(timer);
				resolve();
			};
			const timer = window.setTimeout(done, ms);
			pending.add(done);
		});
	}
	function skip() {
		skipped = true;
		for (const done of [...pending]) done();
	}

	$effect(() => {
		const node = stage;
		if (!node) return;
		const measure = () => (size = { w: node.clientWidth, h: node.clientHeight });
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		return () => observer.disconnect();
	});

	/** Where the five cards sit when fanned out (stage px); they fit the stage's height too. */
	function fanSpots(width: number, height: number): Spot[] {
		const w = Math.min(176, (width - 96) / 5.5, (height - 64) / 1.48);
		const h = w * 1.4;
		const gap = w * 0.16;
		const total = 5 * w + 4 * gap;
		return Array.from({ length: 5 }, (_, k) => {
			const off = k - 2;
			return { x: (width - total) / 2 + k * (w + gap), y: height / 2 - h / 2 + Math.abs(off) ** 1.5 * 9 - 14, w, rot: off * 2.6, z: 10 + k, opacity: 1, ms: 620, delay: k * 70 };
		});
	}

	function rectIn(node: HTMLElement | undefined) {
		if (!node || !stage) return null;
		const a = node.getBoundingClientRect();
		const b = stage.getBoundingClientRect();
		return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
	}

	/** Cards inside the pack: stacked under its mouth. */
	function inPack(): Spot[] {
		const box = rectIn(packBox);
		const w = box ? box.w * 0.8 : 160;
		const x = box ? box.x + (box.w - w) / 2 : size.w / 2 - w / 2;
		const y = box ? box.y + box.h * 0.12 : 80;
		return Array.from({ length: 5 }, (_, k) => ({ x: x + (k - 2) * 0.6, y: y + k * 0.8, w, rot: 0, z: 1 + k, opacity: 0, ms: 0, delay: 0 }));
	}

	// Keep the fanned cards, and the cards on their slots, where they belong when the stage resizes.
	$effect(() => {
		const { w, h } = size;
		if (!w) return;
		if (phase === 'fanned') spots = fanSpots(w, h).map((spot) => ({ ...spot, ms: 0, delay: 0 }));
		else if (phase === 'done' && !staticResult) void tick().then(() => toSlots(0));
	});

	/** Moves the picked card and the four others onto the result's slots. */
	function toSlots(ms: number) {
		const chosen = rectIn(chosenSlot);
		if (!chosen || picked === null) return;
		const others = otherSlots.map((node) => rectIn(node));
		let o = 0;
		spots = spots.map((spot, k) => {
			if (k === picked) return { ...spot, x: chosen.x, y: chosen.y, w: chosen.w, rot: 0, z: 40, opacity: 1, ms, delay: 0 };
			const slot = others[o];
			o += 1;
			return slot ? { ...spot, x: slot.x, y: slot.y, w: slot.w, rot: 0, z: 20 + o, opacity: 1, ms, delay: o * 60 } : spot;
		});
	}

	async function onTorn() {
		const reduced = reducedMotion();
		phase = 'dealing';
		const start = inPack();
		spots = start;
		await wait(30);
		// As a pack really empties: the sides are squeezed, the mouth opens and the stack's top shows in the
		// light; then the whole stack slides out together, the wrapper drops away, and only then are the
		// cards spread.
		if (!reduced) {
			packBox?.animate([{ transform: 'scale(1, 1)' }, { transform: 'scale(0.94, 1.015)' }, { transform: 'scale(0.955, 1.01)' }], { duration: 340, easing: 'ease-out', fill: 'forwards' });
			playRustle();
		}
		spots = start.map((spot, k) => ({ ...spot, y: spot.y - spot.w * 0.3 - k * 0.6, opacity: 1, ms: reduced ? 0 : 420, delay: 0 }));
		await wait(reduced ? 0 : 620);
		playDeal(0);
		spots = start.map((spot, k) => ({ ...spot, y: spot.y - spot.w * 1.1 - k * 0.8, opacity: 1, ms: reduced ? 0 : 540, delay: 0 }));
		if (!reduced) {
			packBox?.animate(
				[
					{ transform: 'translateY(0) scale(0.955, 1.01) rotate(0deg)', opacity: 1 },
					{ transform: 'translateY(24%) scale(1, 1) rotate(-4deg)', opacity: 0 }
				],
				{ duration: 640, delay: 300, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' }
			);
		} else if (packBox) packBox.style.opacity = '0';
		await wait(reduced ? 0 : 620);
		const fan = fanSpots(size.w, size.h);
		fan.forEach((_, k) => playDeal(k));
		spots = fan.map((spot) => (reduced ? { ...spot, ms: 0, delay: 0 } : spot));
		await wait(reduced ? 0 : 900);
		phase = 'fanned';
	}

	async function shake(times: number, strength: number) {
		const node = picked === null ? undefined : shakeEls[picked];
		if (!node || skipped) return;
		const frames: Keyframe[] = [{ transform: 'translate(0,0) rotate(0)' }];
		for (let k = 0; k < times; k += 1) {
			frames.push(
				{ transform: `translate(${-strength}px, ${-strength * 0.4}px) rotate(${-strength * 0.35}deg)` },
				{ transform: `translate(${strength}px, ${strength * 0.3}px) rotate(${strength * 0.35}deg)` }
			);
		}
		frames.push({ transform: 'translate(0,0) rotate(0)' });
		playRustle();
		node.animate(frames, { duration: 110 * times * 2 + 80, easing: 'ease-in-out' });
		await wait(110 * times * 2 + 120);
	}

	async function runReveal(tier: CardTier) {
		const look = TIER_LOOK[tier];
		// 1. The hint: light from behind the card, in the tier's colour.
		if (tier === 'n') {
			aura = { level: 0.45, color: look.light, glow: look.glow, prism: false, rays: false };
			await wait(300);
		} else if (tier === 'r') {
			aura = { level: 0.7, color: look.light, glow: look.glow, prism: false, rays: false };
			await wait(450);
			await shake(1, 3);
		} else if (tier === 'sr') {
			aura = { level: 0.8, color: look.light, glow: look.glow, prism: false, rays: true };
			await wait(500);
			await shake(2, 4);
		} else if (tier === 'ssr') {
			// It glows silver first, waits half a beat, then turns gold.
			aura = { level: 0.8, color: TIER_LOOK.sr.light, glow: TIER_LOOK.sr.glow, prism: false, rays: true };
			await wait(520);
			await shake(2, 4);
			await wait(260);
			aura = { level: 1, color: look.light, glow: look.glow, prism: false, rays: true };
			motes = 'gold';
			await wait(560);
			await shake(1, 7);
		} else {
			aura = { level: 0.6, color: '#ffffff', glow: look.glow, prism: false, rays: false };
			lift = 5;
			await wait(520);
			aura = { level: 1, color: '#ffffff', glow: look.glow, prism: true, rays: true };
			motes = 'prism';
			await wait(900);
		}
		// 2. It turns over; the hologram spins a full turn more on the way.
		playFlip();
		if (tier === 'ur' && spinEl && !skipped) {
			spinEl.animate([{ transform: 'rotateY(-360deg)' }, { transform: 'rotateY(0deg)' }], { duration: 1300, easing: 'cubic-bezier(.2,.7,.2,1)' });
		}
		faceUp = faceUp.map((value, k) => (k === picked ? true : value));
		await wait(tier === 'ur' ? 1100 : tier === 'ssr' ? 760 : 620);
		// 3. Its picture stands up off the face; the light sweeps once over the foil.
		pop = 1;
		playReveal(tier);
		lift = 0;
		if (!skipped) {
			pose = { x: -0.9, y: -0.35 };
			await wait(360);
			pose = { x: 0.85, y: 0.3 };
			await wait(520);
		}
		pose = null;
		// 4. The four others turn over beside it.
		for (let k = 0; k < 5; k += 1) {
			if (k === picked) continue;
			faceUp = faceUp.map((value, i) => (i === k ? true : value));
			playFlip(true);
			await wait(140);
		}
		aura = { ...aura, level: tier === 'n' || tier === 'r' ? 0 : aura.level * 0.55 };
		await wait(200);
		shown = true;
		phase = 'done';
	}

	async function pick(index: number) {
		const campaign = me.campaign;
		if (phase !== 'fanned' || !campaign) return;
		picked = index;
		phase = 'picking';
		// The picking pause: the picked card rises, the others settle back.
		spots = spots.map((spot, k) =>
			k === index ? { ...spot, y: spot.y - 26, rot: 0, z: 40, ms: 380, delay: 0 } : { ...spot, y: spot.y + 14, opacity: 0.55, ms: 380, delay: 0 }
		);
		let answer: EggPicked;
		try {
			// CE-R1: only now does the server draw (a first draw joins the round).
			[answer] = await Promise.all([eggApi.draw(campaign.id, index, bonus), wait(reducedMotion() ? 0 : 650)]);
		} catch (error) {
			toast.error(eggErrorText(error));
			// No chance to draw (or no longer eligible): what this stage was built on is out of date. Read `me` again
			// and leave for a stage built from it, so the cards can't be picked again into the same refusal.
			if (error instanceof GatewayError && (error.code === 'cyber_egg_no_chance' || error.code === 'cyber_egg_not_eligible')) {
				await egg.refresh();
				if (onRefused) return onRefused();
			}
			picked = null;
			spots = fanSpots(size.w, size.h).map((spot) => ({ ...spot, delay: 0 }));
			phase = 'fanned';
			return;
		}
		result = answer;
		// The result's slots are laid out: move the cards there and play the reveal.
		await tick();
		if (reducedMotion()) skip();
		toSlots(reducedMotion() ? 0 : 700);
		phase = 'revealing';
		await wait(760);
		await runReveal(answer.draw.card.tier);
		onDrawn(answer);
	}

	$effect(() => {
		if (phase !== 'revealing') return;
		const onKey = (event: KeyboardEvent) => event.key === 'Escape' && skip();
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	});

	const draw = $derived<EggDraw | null>(result?.draw ?? initial ?? null);
	const showResult = $derived(!!draw && (phase === 'picking' || phase === 'revealing' || phase === 'done'));
	const chosenDef = $derived(draw ? cardById(draw.card.card_id) : undefined);
	const lapse = $derived(draw ? left(draw.expires_at, now) : null);
	/** CE-C8: which of the five is open in the viewer (0 the drawn one, 1–4 the others). */
	let inspect = $state<number | null>(null);
	const viewerItems = $derived.by<ViewerItem[]>(() => {
		if (!draw) return [];
		const copiesOf = (id: string) => me.collection.filter((copy) => copy.card_id === id);
		const chosen = cardById(draw.card.card_id);
		return [
			...(chosen ? [{ def: chosen, copies: copiesOf(chosen.id), drawn: { serial: draw.card.serial, tokens: draw.card.tokens } }] : []),
			...draw.others.flatMap((other) => {
				const def = cardById(other.card_id);
				return def ? [{ def, copies: copiesOf(def.id), drawn: null }] : [];
			})
		];
	});

	function cardFor(k: number) {
		if (!draw || picked === null) return null;
		if (k === picked) return { def: cardById(draw.card.card_id), serial: draw.card.serial };
		const others = [0, 1, 2, 3, 4].filter((i) => i !== picked);
		const other = draw.others[others.indexOf(k)];
		return other ? { def: cardById(other.card_id), serial: null } : null;
	}

	/** The aura's box: centred on the picked card, about twice its size. */
	function auraBox(spot: Spot | undefined): string {
		if (!spot) return '';
		const h = spot.w * 1.4;
		const s = spot.w * 2.6;
		return `left:${spot.x + spot.w / 2 - s / 2}px;top:${spot.y + h / 2 - s / 2}px;width:${s}px;height:${s}px`;
	}

	// A number that rolls up to the tokens once the text shows (at once under reduced motion).
	let counted = $state(initial ? initial.card.tokens : 0);
	$effect(() => {
		if (!shown || !draw || staticResult) return;
		const value = draw.card.tokens;
		if (reducedMotion()) {
			counted = value;
			return;
		}
		let raf = 0;
		const t0 = performance.now();
		const step = (time: number) => {
			const p = Math.min(1, (time - t0) / 1100);
			counted = Math.round((value * (1 - Math.pow(1 - p, 3))) / 10_000) * 10_000;
			if (p < 1) raf = requestAnimationFrame(step);
		};
		raf = requestAnimationFrame(step);
		return () => cancelAnimationFrame(raf);
	});
	const figure = $derived(tokenParts(counted, getLocale()));
	// CE-D6, the website's PityLine: the soonest of 白银/鎏金, then 流光, then that the server's guarantee exists.
	const pityLine = $derived.by(() => {
		const l = me.pity_left;
		const parts: string[] = [];
		if (l?.ur === 1) parts.push(t('egg.draw.urNext'));
		else if (l) {
			const soon: ['sr' | 'ssr', number] | null = l.ssr != null && (l.sr == null || l.ssr <= l.sr) ? ['ssr', l.ssr] : l.sr != null ? ['sr', l.sr] : null;
			if (soon) {
				const tier = t(`egg.tier.${soon[0]}`);
				parts.push(soon[1] <= 1 ? t('egg.draw.next', { tier }) : t('egg.draw.within', { count: soon[1], tier }));
			}
			if (l.ur != null) parts.push(t('egg.draw.ur', { count: l.ur }));
		}
		if (me.pity?.shared_sr_every) parts.push(t('egg.draw.sharedEvery', { count: me.pity.shared_sr_every }));
		return parts.join(' · ');
	});
</script>

<!-- CE-H1, the website's ChancesLine: 「额外机会 ×N」 and the way to more (invites, top-ups: on the website). -->
{#snippet chancesLine()}
	{#if me.chances?.enabled}
		<p class="chance-line">
			{#if extra > 0}<span class="chance-badge">{t('egg.result.chanceBadge', { count: extra })}</span>{/if}
			<button class="chance-how" onclick={() => openWebEgg()}>{t('egg.result.chanceHow')}</button>
		</p>
	{/if}
{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div bind:this={stage} class="stage" class:busy={phase !== 'done'} data-phase={phase} onclick={() => phase === 'revealing' && skip()}>
	{#if showResult && phase !== 'picking' && aura.level > 0 && picked !== null}
		<div
			class="ce-aura"
			class:ce-aura-prism={aura.prism}
			class:ce-aura-rays={aura.rays}
			style="{auraBox(spots[picked])};--aura-light:{aura.color};--aura-glow:{aura.glow};opacity:{aura.level}"
			aria-hidden="true"
		>
			<span class="ce-aura-floor"></span>
		</div>
	{/if}
	{#if showResult && phase === 'done' && aura.rays && picked !== null}
		<div class="ce-glints" style={auraBox(spots[picked])} aria-hidden="true">
			{#each GLINTS as [x, y, delay] (`${x}-${y}`)}
				<span style:left="{x}%" style:top="{y}%" style:animation-delay="{delay}s"></span>
			{/each}
		</div>
	{/if}
	{#if showResult && motes}<Motes kind={motes} active={true} />{/if}

	{#if showResult && draw}
		<div class="result">
			<div bind:this={chosenSlot} class="chosen">
				{#if staticResult && chosenDef}
					<Card3D card={chosenDef} period={me.pack.period} packName={me.pack.name} serial={draw.card.serial} sway label={t('egg.view.open', { name: chosenDef.name })} onclick={() => (inspect = 0)} />
				{:else}
					<div class="ratio"></div>
				{/if}
			</div>
			<div class="info" class:shown>
				<p class="tier">
					<span class="ce-tier-dot" data-tier={draw.card.tier} aria-hidden="true"></span>
					{t(`egg.tier.${draw.card.tier}`)} · {TIER_LOOK[draw.card.tier].code}{draw.pity
						? ` · ${t(draw.pity_by === 'shared' ? 'egg.result.badgeShared' : draw.pity_by === 'both' ? 'egg.result.badgeBoth' : 'egg.result.badgePersonal', { n: me.pity?.shared_sr_every ?? 0 })}`
						: ''}
				</p>
				<h2 class="name ce-result-name">{chosenDef?.name}</h2>
				<p class="got">{t('egg.result.got')}</p>
				<p class="figure"><span class="n">{figure.number}</span>{#if figure.unit}<span class="u">{figure.unit}</span>{/if}<span class="tk">tokens</span></p>
				<p class="valid">
					{lapse ? t('egg.result.valid', { left: leftText(draw.expires_at) }) : t('egg.result.validEnded')}
				</p>
				<!-- CE-E1 v3: the tokens came, locked until real use. -->
				{#if locked}<p class="valid warn">{t('egg.result.tokensLocked')}</p>{/if}
				<!-- The website's row: another pack (or 再抽一次, waiting, with when), and, on the desktop, a conversation on
				     today's tokens first. -->
				<div class="actions">
					{#if egg.usable}<Button variant="primary" onclick={onChat}><ChatCircleIcon size={16} />{t('egg.result.chat')}</Button>{/if}
					{#if phase === 'done' && onBonus && chance.kind === 'open'}
						<Button variant={egg.usable ? 'secondary' : 'primary'} onclick={onBonus}>{t('egg.result.openAnother', { count: chance.n })}</Button>
					{:else}
						<Button variant="secondary" disabled>{t('egg.result.again')}</Button>
						<span class="wait">{againLine}</span>
					{/if}
					{@render chancesLine()}
				</div>
				<div class="others">
					<p class="label">{t('egg.result.others')}</p>
					<div class="row">
						{#each draw.others as other, index (index)}
							{@const def = cardById(other.card_id)}
							<div class="other" bind:this={otherSlots[index]}>
								{#if (staticResult || phase === 'done') && def}
									<Card3D
										card={def}
										period={me.pack.period}
										packName={me.pack.name}
										interactive={false}
										live={false}
										class="ce-card-dim ce-card-open"
										label={t('egg.view.open', { name: def.name })}
										onclick={() => (inspect = index + 1)}
									/>
								{:else}
									<div class="ratio"></div>
								{/if}
							</div>
						{/each}
					</div>
				</div>
			</div>
		</div>
	{/if}

	{#if phase === 'sealed' || phase === 'dealing'}
		<div class="sealed" class:blocked={!!block}>
			<div bind:this={packBox} class="pack-box">
				<Pack
					period={me.pack.period}
					packName={me.pack.name}
					disabled={phase !== 'sealed' || !!block}
					label={t('egg.draw.tearLabel')}
					{onTorn}
					onHint={(hint) => (tearHint = hint === null && tearHint === 'small' ? tearHint : hint)}
				/>
			</div>
			{#if block}
				<div class="lines">
					<p class="hint">{blockText}</p>
					{#if (block.kind === 'funds' || block.kind === 'low_balance') && onTopUp}
						<Button size="sm" variant="primary" onclick={onTopUp}>{t('egg.block.topUp')}</Button>
					{/if}
				</div>
			{:else}
			<div class="lines" class:gone={phase !== 'sealed'}>
				<p class="hint" aria-live="polite">
					{t(tearHint === 'small' ? 'egg.draw.tearMore' : tearHint === 'edge' ? 'egg.draw.tearEdge' : tearHint === 'slack' ? 'egg.draw.tearSlack' : 'egg.draw.tearHint')}
				</p>
				<p class="sub">{[bonus ? t('egg.result.bonusOpening', { n: usable(me) }) : '', pityLine].filter(Boolean).join(' · ')}</p>
				<!-- CE-E1 v3: the tokens are locked until real use, and what unlocks them. -->
				{#if locked}<p class="sub warn">{t('egg.block.tokensLocked', { short: yuan(locked.short_fen), days: locked.days })}</p>{/if}
				{#if me.class === 'd' && (me.count?.daily.draws ?? 0) <= 0}<p class="sub warn">{t('egg.block.classD')}</p>{/if}
				{@render chancesLine()}
			</div>
			{/if}
		</div>
	{/if}

	{#if phase === 'fanned'}
		<p class="pick-hint" aria-live="polite">{t('egg.draw.pick')}</p>
	{/if}

	{#if spots.length && phase !== 'sealed' && !staticResult}
		{#each spots as spot, k (k)}
			{@const face = cardFor(k)}
			{@const isPicked = k === picked}
			<div
				class="ce-stage-card card-at"
				class:is-pickable={phase === 'fanned'}
				class:is-picked={isPicked}
				style:width="{BASE_W}px"
				style:transform="translate3d({spot.x}px, {spot.y}px, 0) rotate({spot.rot}deg) scale({spot.w / BASE_W})"
				style:z-index={spot.z}
				style:opacity={phase === 'done' && !isPicked ? 0 : spot.opacity}
				style:visibility={phase === 'done' && !isPicked ? 'hidden' : undefined}
				style:transition="transform {spot.ms}ms cubic-bezier(.2,.8,.2,1) {spot.delay}ms, opacity 320ms ease {spot.delay}ms"
			>
				<div bind:this={shakeEls[k]} class="ce-stage-shake">
					{#if isPicked}
						<div bind:this={spinEl} class="ce-stage-spin">
							{@render cardOf(k, face)}
						</div>
					{:else}
						<div class="ce-stage-spin">
							{@render cardOf(k, face)}
						</div>
					{/if}
				</div>
			</div>
		{/each}
	{/if}

	{#if phase === 'revealing'}
		<button type="button" class="skip" onclick={skip}>{t('egg.draw.skip')}</button>
	{/if}
</div>

{#if inspect !== null && viewerItems.length}
	<CardViewer items={viewerItems} start={Math.min(inspect, viewerItems.length - 1)} inDraw from={(k) => (k === 0 ? chosenSlot : otherSlots[k - 1])} onClose={() => (inspect = null)} />
{/if}

{#snippet cardOf(k: number, face: { def: ReturnType<typeof cardById>; serial: number | null } | null)}
	{@const isPicked = k === picked}
	{#if face?.def}
		<Card3D
			card={face.def}
			period={me.pack.period}
			packName={me.pack.name}
			serial={face.serial}
			flipped={!faceUp[k]}
			pop={isPicked ? pop : 1}
			pose={isPicked ? pose : null}
			sway={isPicked && phase === 'done'}
			interactive={isPicked}
			live={isPicked}
			lift={isPicked ? lift : 0}
			class={isPicked ? '' : 'ce-card-dim'}
		/>
	{:else}
		<Card3D
			period={me.pack.period}
			packName={me.pack.name}
			interactive={phase === 'fanned'}
			onclick={phase === 'fanned' ? () => void pick(k) : undefined}
			label={t('egg.draw.pickLabel', { n: k + 1 })}
		/>
	{/if}
{/snippet}

<style>
	.stage {
		position: relative;
		flex: 1;
		min-height: 0;
		min-width: 0;
		container-type: size;
	}
	.stage.busy {
		user-select: none;
		-webkit-user-select: none;
	}
	.card-at {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
	}
	.sealed {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 28px;
	}
	.pack-box {
		position: relative;
		z-index: 30;
		width: min(240px, calc((100cqh - 240px) / 1.45));
	}
	/* The lamp the pack is held under: a soft warm light on the canvas behind it. */
	.sealed::before {
		content: '';
		position: absolute;
		left: 50%;
		top: 42%;
		width: min(760px, 120cqh);
		aspect-ratio: 1;
		border-radius: 50%;
		transform: translate(-50%, -50%);
		background: radial-gradient(closest-side, color-mix(in oklab, var(--logo-light) 12%, transparent), transparent);
		pointer-events: none;
	}
	:global(:root[data-theme='dark']) .sealed::before {
		background: radial-gradient(closest-side, color-mix(in oklab, var(--logo-light) 7%, transparent), transparent);
	}
	.lines {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		text-align: center;
		transition: opacity var(--t-base) var(--ease-base);
	}
	/* Not yet: the pack rests, dimmed, beside the reason. */
	.sealed.blocked .pack-box {
		opacity: 0.5;
		filter: saturate(0.6);
	}
	.lines.gone {
		opacity: 0;
		pointer-events: none;
	}
	.hint {
		margin: 0;
		font-size: var(--fs-sm);
		font-weight: 500;
		color: var(--text);
	}
	.sub {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--dim);
	}
	.warn {
		color: var(--warn);
	}
	.pick-hint {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 24px;
		margin: 0;
		text-align: center;
		font-size: var(--fs-sm);
		color: var(--dim);
		pointer-events: none;
	}
	.result {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		align-items: center;
		gap: 56px;
		padding: 8px 0;
	}
	.chosen {
		justify-self: end;
		width: min(270px, calc((100cqh - 110px) / 1.42));
	}
	.ratio {
		aspect-ratio: 5 / 7;
	}
	.info {
		display: flex;
		flex-direction: column;
		min-width: 0;
		max-width: 460px;
		opacity: 0;
		transform: translateY(8px);
		transition:
			opacity 0.5s var(--ease-base),
			transform 0.5s var(--ease-base);
	}
	.info.shown {
		opacity: 1;
		transform: none;
	}
	.tier {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--dim);
	}
	/* The name in the website's serif (card.web.css .ce-result-name). */
	.name {
		margin: 8px 0 0;
		font-weight: 400;
		color: var(--text);
	}
	.got {
		margin: 22px 0 0;
		font-size: var(--fs-sm);
		color: var(--dim);
	}
	.figure {
		display: flex;
		align-items: baseline;
		gap: 6px;
		margin: 6px 0 0;
		color: var(--text);
		white-space: nowrap;
	}
	/* The website's TokenFigure: 60px figure, 28px unit, tokens. */
	.figure {
		gap: 0;
	}
	.figure .n {
		font-variant-numeric: tabular-nums;
		font-size: 60px;
		font-weight: 600;
		line-height: 1;
		letter-spacing: -0.025em;
	}
	.figure .u {
		margin-left: 6px;
		font-size: 28px;
		font-weight: 600;
		line-height: 1;
	}
	.figure .tk {
		margin-left: 8px;
		font-size: var(--fs-md);
		line-height: 1;
		color: var(--dim);
	}
	.valid {
		margin: 14px 0 0;
		font-size: var(--fs-sm);
		color: var(--dim);
	}
	/* The website's result buttons: tall pills. */
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 14px;
		margin-top: 22px;
	}
	.actions :global(.b) {
		height: 40px;
		padding: 0 20px;
		border-radius: var(--r-full);
		font-size: var(--fs-sm);
	}
	.wait {
		font-size: var(--fs-sm);
		color: var(--dim);
	}
	.chance-line {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		margin: 0;
		font-size: 13px;
	}
	.lines .chance-line {
		margin-top: 10px;
	}
	.chance-badge {
		padding: 2px 8px;
		border-radius: var(--r-full);
		background: var(--text);
		color: var(--bg);
		font-size: var(--fs-xs);
		font-weight: 500;
	}
	.chance-how {
		padding: 0;
		border: none;
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 500;
		cursor: pointer;
	}
	.chance-how:hover {
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.others {
		margin-top: 22px;
		padding-top: 18px;
		border-top: 1px solid var(--hairline);
	}
	.others .label {
		margin: 0 0 10px;
		font-size: var(--fs-sm);
		color: var(--dim);
	}
	.others .row {
		display: flex;
		gap: 12px;
	}
	.other {
		width: clamp(48px, 12.5cqh, 72px);
		flex-shrink: 0;
	}
	.skip {
		position: absolute;
		right: 0;
		bottom: 0;
		z-index: 50;
		height: 28px;
		padding: 0 8px;
		border: none;
		border-radius: var(--r-sm);
		background: none;
		color: var(--dim);
		font: inherit;
		font-size: var(--fs-xs);
		cursor: pointer;
	}
	.skip:hover {
		background: var(--surface2);
		color: var(--text);
	}
</style>
