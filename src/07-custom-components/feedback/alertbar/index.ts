import Helpers from '@utils/helpers';
import { getIntentIcon, resolveSemanticIntent, SapphireIntents, type SapphireIntent } from '@utils/intent';
import { BaseComponent, type BaseComponentInit } from '@core/base';
import { resolveShapeType, ShapeTypes, type ShapeType } from '@utils/shape';

export interface IAlertBar extends BaseComponentInit {
	actions: {
		OnClose: () => void;
	};
	enabled: boolean;
	hasClose: boolean;
	intent: string;
	shape: ShapeType;
	size: string;
	theme: string;
}

/** Narrowest Content may get before Actions move to their own line. */
const MIN_CONTENT_WIDTH = 160;

export default class AlertBar extends BaseComponent {
	#actions!: IAlertBar['actions'];
	#actionsEl: HTMLElement | null = null;
	#closeEl: HTMLButtonElement | null = null;
	#contentEl: HTMLElement | null = null;
	#enabled = true;
	#hasClose = false;
	#iconEl: HTMLElement | null = null;
	#resizeFrame = 0;
	#resizeObserver: ResizeObserver | null = null;
	#intent: SapphireIntent = SapphireIntents.Info;
	#shape: ShapeType = ShapeTypes.Rounded;
	#size = 'm';
	#theme = '';

	private readonly onCloseClick = (event: MouseEvent): void => {
		event.preventDefault();
		event.stopPropagation();
		if (!this.#enabled) return;
		this.#actions.OnClose();
	};

	constructor(config: IAlertBar) {
		super(config);

		if (!this.widgetEl) {
			console.warn('AlertBar: root element not found for runtimeId', config.runtimeId);
			return;
		}

		this.#actions = config.actions;
		this.applyConfig(config);
		this.layout();
	}

	parametersChanged(payload: IAlertBar): void {
		const liveEl = document.getElementById(this.runtimeId);
		if (!liveEl) return;

		if (this.widgetEl !== liveEl) {
			this.unbindEvents();
			this.setWidgetEl(liveEl);
			this.#actionsEl = null;
			this.#closeEl = null;
			this.#contentEl = null;
			this.#iconEl = null;
		}

		if (payload.actions) {
			this.#actions = payload.actions;
		}

		this.applyConfig(payload);
		this.layout();
	}

	destroy(): void {
		this.#resizeObserver?.disconnect();
		this.#resizeObserver = null;
		cancelAnimationFrame(this.#resizeFrame);
		this.unbindEvents();
		this.removeIcon();
		this.removeCloseButton();
		super.destroy();
	}

	private applyConfig(payload: Partial<IAlertBar>): void {
		if (payload.enabled !== undefined) {
			this.#enabled = Boolean(payload.enabled);
		}
		if (payload.hasClose !== undefined) {
			this.#hasClose = Boolean(payload.hasClose);
		}
		if (payload.intent !== undefined) {
			// `none` gives a neutral bar; empty and unknown values keep the `info` default.
			const isNone = (payload.intent ?? '').trim().toLowerCase() === SapphireIntents.None;
			this.#intent = isNone ? SapphireIntents.None : resolveSemanticIntent(payload.intent);
		}
		if (payload.shape !== undefined) {
			this.#shape = resolveShapeType(payload.shape);
		}
		if (payload.size !== undefined) {
			this.#size = payload.size || 'm';
		}
		if (payload.theme !== undefined) {
			this.#theme = payload.theme ?? '';
		}
	}

	private layout(): void {
		if (!this.widgetEl) return;

		this.#contentEl = this.widgetEl.querySelector('.alertbar-content');
		this.#actionsEl = this.widgetEl.querySelector('.alertbar-actions');

		if (!this.#contentEl) {
			console.warn('AlertBar: .alertbar-content not found for runtimeId', this.runtimeId);
			return;
		}

		const host = this.widgetEl;
		host.dataset.enabled = this.#enabled ? 'true' : 'false';
		host.dataset.hasclose = this.#hasClose ? 'true' : 'false';
		host.dataset.intent = this.#intent;
		host.dataset.shape = this.#shape;
		host.dataset.size = this.#size;
		if (this.#theme) {
			host.dataset.theme = this.#theme;
		} else {
			delete host.dataset.theme;
		}

		this.buildIcon();
		this.placeActions();
		this.buildCloseButton();
		this.observeSize();
		this.updateStacked();
	}

	/** Re-checks the stacked layout when the bar or its Actions change size. */
	private observeSize(): void {
		this.#resizeObserver ??= new ResizeObserver(() => {
			// Next frame, so toggling `data-stacked` (which changes the bar's height) cannot loop inside the callback.
			cancelAnimationFrame(this.#resizeFrame);
			this.#resizeFrame = requestAnimationFrame(() => this.updateStacked());
		});
		this.#resizeObserver.disconnect();
		this.#resizeObserver.observe(this.widgetEl);
		if (this.#actionsEl) {
			this.#resizeObserver.observe(this.#actionsEl);
		}
	}

	/**
	 * Sets `data-stacked` when the icon, Content (at `MIN_CONTENT_WIDTH`, or less if its text is shorter), Actions and the close button
	 * do not fit on one line. Actions keep their natural width in both layouts, so the result is stable.
	 */
	private updateStacked(): void {
		const host = this.widgetEl;
		if (!host?.isConnected) return;

		const actionsWidth = this.#actionsEl?.isConnected ? this.#actionsEl.getBoundingClientRect().width : 0;
		if (!actionsWidth) {
			host.dataset.stacked = 'false';
			return;
		}

		const style = getComputedStyle(host);
		const gap = parseFloat(style.columnGap) || 0;
		const available = host.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
		const fixed = [this.#iconEl, this.#closeEl].reduce((sum, el) => (el?.isConnected ? sum + el.getBoundingClientRect().width + gap : sum), 0);
		// Short messages only need their own width, so an `auto` width bar does not stack for nothing.
		const contentWidth = Math.min(MIN_CONTENT_WIDTH, this.measureContentWidth());

		host.dataset.stacked = available < fixed + contentWidth + gap + actionsWidth ? 'true' : 'false';
	}

	/** Width of Content on one line, measured by briefly sizing it to `max-content`. */
	private measureContentWidth(): number {
		const content = this.#contentEl;
		if (!content?.isConnected) return 0;

		const previous = content.style.cssText;
		content.style.flex = 'none';
		content.style.width = 'max-content';
		const width = content.getBoundingClientRect().width;
		content.style.cssText = previous;
		return width;
	}

	private buildIcon(): void {
		if (!this.#contentEl) return;

		// A neutral bar keeps the info glyph, so its layout matches the other intents.
		const icon = getIntentIcon(this.#intent === SapphireIntents.None ? SapphireIntents.Info : this.#intent);

		if (!this.#iconEl?.isConnected) {
			this.#iconEl = document.createElement('span');
			this.#iconEl.className = 'alertbar-icon';
			this.#iconEl.setAttribute('aria-hidden', 'true');
		}

		this.#iconEl.innerHTML = Helpers.placeIcon(icon, this.#size);
		this.#iconEl.querySelector('.svg-icon')?.setAttribute('aria-hidden', 'true');
		this.#contentEl.before(this.#iconEl);
	}

	private placeActions(): void {
		if (!this.#contentEl || !this.#actionsEl) return;
		this.#contentEl.after(this.#actionsEl);
	}

	private buildCloseButton(): void {
		this.unbindEvents();

		if (!this.#hasClose) {
			this.removeCloseButton();
			return;
		}

		if (!this.#closeEl?.isConnected) {
			this.#closeEl = document.createElement('button');
			this.#closeEl.type = 'button';
			this.#closeEl.setAttribute('aria-label', 'Close');
			this.#closeEl.innerHTML = Helpers.placeIcon('x-bold', 's');
			this.#closeEl.querySelector('.svg-icon')?.setAttribute('aria-hidden', 'true');
		}

		this.#closeEl.className = 'btn btn-icon btn-tertiary alertbar-close';
		if (['xs2', 'xs', 's'].includes(this.#size)) {
			this.#closeEl.classList.add('btn-xsmall');
		} else if (this.#size === 'm') {
			this.#closeEl.classList.add('btn-small');
		}

		this.#closeEl.disabled = !this.#enabled;
		this.widgetEl.appendChild(this.#closeEl);
		this.bindEvents();
	}

	private removeIcon(): void {
		this.#iconEl?.remove();
		this.#iconEl = null;
	}

	private removeCloseButton(): void {
		this.#closeEl?.remove();
		this.#closeEl = null;
	}

	private bindEvents(): void {
		this.#closeEl?.addEventListener('click', this.onCloseClick);
	}

	private unbindEvents(): void {
		this.#closeEl?.removeEventListener('click', this.onCloseClick);
	}
}
