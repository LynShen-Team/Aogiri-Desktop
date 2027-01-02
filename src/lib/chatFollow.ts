// Where a conversation's scroller goes as its content grows while it follows
// the end (ChatPane, RemoteSession).

/** Space kept above the latest message once a reply has filled the view. */
const REPLY_TOP_GAP = 16;

/** The scroll position to follow to. Idle (a conversation loading): the end.
 *  While a reply streams: the end only until the latest user message reaches
 *  the top, so the text being read never moves; never back up. */
export function followTop(scroller: HTMLElement, content: HTMLElement, streaming: boolean): number {
	const end = scroller.scrollHeight - scroller.clientHeight;
	if (!streaming) return end;
	const rows = content.querySelectorAll<HTMLElement>('.row.user');
	const last = rows[rows.length - 1];
	if (!last) return scroller.scrollTop;
	const top = scroller.scrollTop + last.getBoundingClientRect().top - scroller.getBoundingClientRect().top - REPLY_TOP_GAP;
	return Math.max(scroller.scrollTop, Math.min(end, top));
}

/** Whether `top` is short of the end, so following stops there. */
export function shortOfEnd(scroller: HTMLElement, top: number): boolean {
	return top < scroller.scrollHeight - scroller.clientHeight - 1;
}

/** What a scroll event the app did not make (its own pins are not asked)
 *  says about following the end: follow, stop, or null to keep it as it is.
 *  `top` is the position now, `lastTop` the one before; `byReader` whether
 *  the reader is scrolling by hand (ReaderInput); `resized` whether the
 *  content or the view changed size since the last scroll event or pin.
 *  - Nothing left to scroll: at the end.
 *  - Up, by the reader: stop. So is a move up with no size change: only a
 *    size change lets the layout move the view, so that one is the reader's
 *    too, by a way no input event shows (a scrollbar the page gets no
 *    pointer for, autoscroll, assistive technology).
 *  - Up with no size change but still within a pixel of the end, no reader
 *    input: the layout's after all. WebKit lays a content of fractional
 *    height out again (a card beside the list grew, a row under the view
 *    changed) and puts the position a pixel lower in its range, with no
 *    size the page can read changed. Following goes on as it was (it pins
 *    the end again); taken for the reader's, it stopped under the next
 *    growth, a pixel from the end.
 *  - Up with a size change, no reader input: the layout moved it. A card
 *    under the list closed (the recap card, an answered approval) or the
 *    content shrank, and the browser brought the position into the new
 *    range. Following goes on as it was. (Its scroll event can come after the
 *    content has grown again, so where the view is then says nothing:
 *    reading it as the reader's stopped following under a reply just sent.)
 *  - Down: follow again near the end, not far from it. */
export function followAfterScroll(
	view: Pick<HTMLElement, 'scrollHeight' | 'clientHeight'>,
	top: number,
	lastTop: number,
	byReader: boolean,
	resized: boolean
): boolean | null {
	const end = view.scrollHeight - view.clientHeight;
	if (end <= 0) return true;
	if (top < lastTop) {
		if (byReader) return false;
		if (resized) return end - top <= 1 ? true : null;
		return end - top <= 1 ? null : false;
	}
	return end - top < 60;
}

/** Keys that scroll the list. */
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' ', 'Tab']);
/** How long after a scroll key its scrolling counts as the reader's (a
 *  smooth scroll runs on after the key). */
const KEY_SCROLL_MS = 800;

type Target = { tagName?: string; isContentEditable?: boolean; closest?: (selector: string) => unknown } | null;
const editable = (el: Target) => !!el && (!!el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName ?? ''));
/** Space presses these instead of scrolling. */
const pressable = (el: Target) => !!el?.closest?.('button, a[href], summary, label, [role="button"], [role="checkbox"], [role="switch"], [role="menuitem"], [role="option"], [role="tab"]');

/** Whether the reader is scrolling the view by hand now: a pointer held in
 *  it (the primary button: its scrollbar, a selection dragged past its edge,
 *  a finger; the middle button: autoscroll) or a key that scrolls it a moment
 *  ago (in the list or with nothing focused, not typed in a field, not a
 *  space that presses a button). The wheel needs none: a wheel up stops
 *  following as it comes (ChatPane onWheel). */
export class ReaderInput {
	#held = false;
	#keyAt = -Infinity;
	#view: () => { contains(node: unknown): boolean } | null;
	#now: () => number;
	constructor(view: () => { contains(node: unknown): boolean } | null, now: () => number = () => performance.now()) {
		this.#view = view;
		this.#now = now;
	}
	/** The view's pointerdown. */
	down = (e: Pick<PointerEvent, 'button'>) => {
		if (e.button === 0 || e.button === 1) this.#held = true;
	};
	/** The window's pointerup, pointercancel and blur. */
	up = () => {
		this.#held = false;
	};
	/** The window's keydown. */
	key = (e: Pick<KeyboardEvent, 'key' | 'target'>) => {
		const el = e.target as Target;
		const page = !el || /^(BODY|HTML)$/.test(el.tagName ?? '');
		if (!SCROLL_KEYS.has(e.key) || editable(el) || (e.key === ' ' && pressable(el))) return;
		if (page || this.#view()?.contains(el)) this.#keyAt = this.#now();
	};
	get active(): boolean {
		return this.#held || this.#now() - this.#keyAt < KEY_SCROLL_MS;
	}
	/** Clear any stale pointer/key scroll state after an explicit jump-to-bottom or send. */
	reset = () => {
		this.#held = false;
		this.#keyAt = -Infinity;
	};
}

export type ScrollMode = 'follow' | 'user';
export type ScrollCause = 'programmatic' | 'layout' | 'user';

/** Distance from the bottom (px) within which an explicit downward user scroll
 *  re-engages follow mode. */
export const BOTTOM_EPSILON = 24;

export interface ScrollMetrics {
	scrollHeight: number;
	clientHeight: number;
}

export interface ScrollDecision {
	cause: ScrollCause;
	mode: ScrollMode;
	/** True when the layout shifted while following and the caller should repin. */
	repin: boolean;
}

/** Deterministic scroll-owner state machine separating `user`, `programmatic`,
 *  and `layout` scroll events. Once the user detaches (`mode === 'user'`),
 *  streaming deltas and virtualizer layout adjustments NEVER hijack scrollTop
 *  back to the bottom; follow mode only resumes when the user explicitly
 *  scrolls down into `BOTTOM_EPSILON`, clicks jump-to-bottom, or sends a new
 *  message. */
export class ScrollOwner {
	mode: ScrollMode = 'follow';
	#lastTop = 0;
	#seenHeight = 0;
	#seenClient = 0;
	#pendingProgrammatic: number | null = null;
	#pendingLayout: number | null = null;

	get following(): boolean {
		return this.mode === 'follow';
	}

	/** User explicitly scrolled upward (wheel up, touch drag up, PageUp/ArrowUp). */
	onUserScrollUp(canScroll: boolean): void {
		if (!canScroll) return;
		this.#pendingProgrammatic = null;
		this.mode = 'user';
	}

	/** User explicitly requested bottom follow (sent message, clicked jump button). */
	followNow(): void {
		this.mode = 'follow';
	}

	/** App navigated away on user request (find hit, rail mark). */
	detachForNavigation(): void {
		this.#pendingProgrammatic = null;
		this.mode = 'user';
	}

	/** Record a programmatic scroll write made by `pin()` or `follow()`. */
	beginProgrammatic(targetTop: number, metrics: ScrollMetrics): void {
		this.#pendingProgrammatic = targetTop;
		this.#lastTop = targetTop;
		this.#seenHeight = metrics.scrollHeight;
		this.#seenClient = metrics.clientHeight;
	}

	/** Record a layout-compensation scroll write (e.g. virtualizer ResizeObserver
	 *  adjusting scrollTop when a row above the viewport changes height). Never
	 *  alters `mode`. */
	beginLayoutAdjustment(targetTop: number, metrics: ScrollMetrics): void {
		this.#pendingLayout = targetTop;
		this.#lastTop = targetTop;
		this.#seenHeight = metrics.scrollHeight;
		this.#seenClient = metrics.clientHeight;
	}

	/** Classify an incoming DOM `scroll` event and update `mode` deterministically. */
	onScroll(view: ScrollMetrics, top: number, byReader: boolean): ScrollDecision {
		const end = view.scrollHeight - view.clientHeight;
		const resized = view.scrollHeight !== this.#seenHeight || view.clientHeight !== this.#seenClient;

		if (this.#pendingLayout !== null && Math.abs(top - this.#pendingLayout) <= 1) {
			this.#pendingLayout = null;
			this.#lastTop = top;
			this.#seenHeight = view.scrollHeight;
			this.#seenClient = view.clientHeight;
			return { cause: 'layout', mode: this.mode, repin: false };
		}

		if (this.#pendingProgrammatic !== null && Math.abs(top - this.#pendingProgrammatic) <= 1 && end > 0) {
			this.#pendingProgrammatic = null;
			this.#lastTop = top;
			this.#seenHeight = view.scrollHeight;
			this.#seenClient = view.clientHeight;
			return { cause: 'programmatic', mode: this.mode, repin: false };
		}

		this.#pendingLayout = null;
		this.#pendingProgrammatic = null;

		const prevTop = this.#lastTop;
		this.#lastTop = top;
		this.#seenHeight = view.scrollHeight;
		this.#seenClient = view.clientHeight;

		if (end <= 0) {
			this.mode = 'follow';
			return { cause: 'layout', mode: 'follow', repin: false };
		}

		if (this.mode === 'user') {
			// While user owns the scrollbar, NEVER re-engage follow on upward moves
			// or layout resizes — only when the user scrolls downward into the bottom epsilon.
			if (top > prevTop && end - top <= BOTTOM_EPSILON) {
				this.mode = 'follow';
				return { cause: 'user', mode: 'follow', repin: false };
			}
			return { cause: resized && !byReader && top <= prevTop ? 'layout' : 'user', mode: 'user', repin: false };
		}

		// Currently in 'follow' mode.
		// If scrollTop did not move and no reader input is active, only content or
		// viewport height changed (e.g. streaming growth or status line removal):
		// never mistake that for the reader scrolling away.
		if (top === prevTop && !byReader) {
			return { cause: 'layout', mode: 'follow', repin: end - top > 1 };
		}
		const follows = followAfterScroll(view, top, prevTop, byReader, resized);
		if (follows === false) {
			this.mode = 'user';
			return { cause: 'user', mode: 'user', repin: false };
		}
		if (follows === null) {
			return { cause: 'layout', mode: 'follow', repin: true };
		}
		return { cause: byReader ? 'user' : 'layout', mode: 'follow', repin: false };
	}
}
