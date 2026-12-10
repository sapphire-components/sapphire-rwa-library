import { BaseComponent, type BaseComponentInit } from '@core/base';
import Helpers from '@utils/helpers';
import { resolveSapphireIntent, type SapphireIntent } from '@utils/intent';

export interface IStatusIndicator extends BaseComponentInit {
	actions?: {
		OnRemove: () => void;
	};
	clamp: number;
	density: string;
	hasOptions: boolean;
	hasRemove: boolean;
	maxWidth: number;
	intent: string;
	width: string;
}

/** Ids of the SapphireDensity static entity. */
const DENSITIES = ['dense', 'compact', 'default', 'comfortable'] as const;
type Density = (typeof DENSITIES)[number];

/** SapphireSize ids that have a Width preset in _styles.scss. `auto` (default) sizes to the content. */
const WIDTHS = ['auto', 'xs2', 'xs', 's', 'm', 'l', 'xl', 'xl2', 'xl3', 'xl4', 'xl5', 'xl6', 'xl7', 'xl8', 'xl9', 'xl10', 'xl11', 'xl12', 'full'] as const;
type Width = (typeof WIDTHS)[number];

const PLACEMENT = 'bottom-start';
const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
/** Clicking one of these inside the options panel closes it. Form controls do not. */
const CLOSING_ITEM_SELECTOR = 'a[href], button, .overlay-item';

export default class StatusIndicator extends BaseComponent {
	#actions: IStatusIndicator['actions'];
	#chevronEl: HTMLElement | null = null;
	#clamp = 0;
	#density: Density = 'default';
	#hasOptions = false;
	#hasRemove = false;
	#isOpen = false;
	#labelEl: HTMLElement | null = null;
	#maxWidth = 0;
	#openWithKeyboard = false;
	#optionsEl: HTMLElement | null = null;
	#optionsId = '';
	#removeEl: HTMLButtonElement | null = null;
	#intent: SapphireIntent = 'none';
	#tippyInstance: TippyInstance | null = null;
	#width: Width = 'auto';

	constructor(config: IStatusIndicator) {
		super(config);

		if (!this.widgetEl) {
			console.warn('StatusIndicator: root element not found for runtimeId', config.runtimeId);
			return;
		}

		this.widgetEl.classList.add('statusindicator');
		this.#labelEl = this.widgetEl.querySelector<HTMLElement>(':scope > .statusindicator-label');
		this.#optionsEl = this.widgetEl.querySelector<HTMLElement>(':scope > .statusindicator-options');
		this.#optionsId = `${this.runtimeId}-options`;

		this.#applyConfig(config);
		this.#render();
		this.#syncOptions();
		this.#syncRemove();
	}

	parametersChanged(payload: IStatusIndicator): void {
		if (!this.widgetEl) return;

		const hadOptions = this.#hasOptions;
		const hadRemove = this.#hasRemove;
		this.#applyConfig(payload);
		this.#render();

		if (hadOptions !== this.#hasOptions) {
			this.#syncOptions();
		}
		if (hadRemove !== this.#hasRemove) {
			this.#syncRemove();
		}
	}

	destroy(): void {
		this.#teardownOptions();
		this.#teardownRemove();
		super.destroy();
	}

	#applyConfig(payload: Partial<IStatusIndicator>): void {
		if (payload.intent !== undefined) this.#intent = resolveSapphireIntent(payload.intent);
		if (payload.density !== undefined) this.#density = this.#readDensity(payload.density);
		if (payload.width !== undefined) this.#width = this.#readWidth(payload.width);
		if (payload.maxWidth !== undefined) this.#maxWidth = this.#readPositiveInt(payload.maxWidth);
		if (payload.clamp !== undefined) this.#clamp = this.#readPositiveInt(payload.clamp);
		if (payload.hasOptions !== undefined) this.#hasOptions = Boolean(payload.hasOptions);
		if (payload.hasRemove !== undefined) this.#hasRemove = Boolean(payload.hasRemove);
		if (payload.actions) this.#actions = payload.actions;
	}

	#render(): void {
		const root = this.widgetEl;
		root.dataset.intent = this.#intent;
		root.dataset.density = this.#density;
		root.dataset.width = this.#width;

		if (this.#maxWidth > 0) {
			root.style.maxWidth = `${this.#maxWidth}px`;
		} else {
			root.style.removeProperty('max-width');
		}

		if (this.#clamp > 0) {
			root.dataset.clamped = 'true';
			root.style.setProperty('--statusindicator-clamp', String(this.#clamp));
		} else {
			delete root.dataset.clamped;
			root.style.removeProperty('--statusindicator-clamp');
		}
	}

	// ---- Remove button ---------------------------------------------------

	#syncRemove(): void {
		this.#teardownRemove();
		this.widgetEl.dataset.hasremove = this.#hasRemove ? 'true' : 'false';

		if (!this.#hasRemove) return;

		this.#removeEl = document.createElement('button');
		this.#removeEl.type = 'button';
		this.#removeEl.className = 'statusindicator-remove';
		this.#removeEl.setAttribute('aria-label', 'Remove');
		this.#removeEl.innerHTML = Helpers.placeIcon('x', 's');
		this.#removeEl.querySelector('.svg-icon')?.setAttribute('aria-hidden', 'true');
		this.#removeEl.addEventListener('click', this.#onRemoveClick);
		this.#removeEl.addEventListener('keydown', this.#onRemoveKeyDown);

		// Always the last item: after the chevron when there is one, else after the label.
		const anchor = this.#chevronEl ?? this.#labelEl;
		if (anchor) {
			anchor.after(this.#removeEl);
		} else {
			this.widgetEl.append(this.#removeEl);
		}
	}

	#teardownRemove(): void {
		this.#removeEl?.removeEventListener('click', this.#onRemoveClick);
		this.#removeEl?.removeEventListener('keydown', this.#onRemoveKeyDown);
		this.#removeEl?.remove();
		this.#removeEl = null;
	}

	readonly #onRemoveClick = (event: MouseEvent): void => {
		// Keep the click from reaching the status indicator, where it would toggle the options popover.
		event.preventDefault();
		event.stopPropagation();
		this.#close(false);
		this.#actions?.OnRemove();
	};

	// Enter and Space already click the button; keep them from reaching the status indicator's own key handling.
	readonly #onRemoveKeyDown = (event: KeyboardEvent): void => {
		event.stopPropagation();
	};

	// ---- Options popover -------------------------------------------------

	#syncOptions(): void {
		this.#teardownOptions();
		this.widgetEl.dataset.hasoptions = this.#hasOptions ? 'true' : 'false';

		if (!this.#hasOptions) return;

		if (!this.#optionsEl) {
			console.warn('StatusIndicator: HasOptions is True but the .statusindicator-options element was not found for runtimeId', this.runtimeId);
			return;
		}

		const root = this.widgetEl;
		root.tabIndex = 0;
		root.setAttribute('role', 'button');
		root.setAttribute('aria-haspopup', 'true');
		root.setAttribute('aria-expanded', 'false');
		root.setAttribute('aria-controls', this.#optionsId);
		this.#optionsEl.id = this.#optionsId;

		this.#chevronEl = document.createElement('span');
		this.#chevronEl.className = 'statusindicator-chevron';
		this.#chevronEl.setAttribute('aria-hidden', 'true');
		this.#chevronEl.innerHTML = Helpers.placeIcon('caret-down', 's');
		(this.#labelEl ?? root).after(this.#chevronEl);

		this.#initTippy();

		root.addEventListener('click', this.#onRootClick);
		root.addEventListener('keydown', this.#onRootKeyDown);
		this.#optionsEl.addEventListener('click', this.#onPanelClick);
		this.#optionsEl.addEventListener('keydown', this.#onPanelKeyDown);
	}

	#teardownOptions(): void {
		this.#close(false);

		const root = this.widgetEl;
		root.removeEventListener('click', this.#onRootClick);
		root.removeEventListener('keydown', this.#onRootKeyDown);
		this.#optionsEl?.removeEventListener('click', this.#onPanelClick);
		this.#optionsEl?.removeEventListener('keydown', this.#onPanelKeyDown);

		this.#tippyInstance?.destroy();
		this.#tippyInstance = null;

		// Tippy moved the panel into its popper on <body>; put it back so it stays hidden in the widget.
		if (this.#optionsEl && this.#optionsEl.parentElement !== root) {
			root.append(this.#optionsEl);
		}

		this.#chevronEl?.remove();
		this.#chevronEl = null;

		root.removeAttribute('tabindex');
		root.removeAttribute('role');
		root.removeAttribute('aria-haspopup');
		root.removeAttribute('aria-expanded');
		root.removeAttribute('aria-controls');
	}

	#initTippy(): void {
		if (typeof window.tippy !== 'function') {
			console.warn('StatusIndicator: window.tippy is not available');
			return;
		}

		this.#tippyInstance = window.tippy(this.widgetEl, {
			appendTo: () => document.body,
			arrow: false,
			content: this.#optionsEl,
			interactive: true,
			maxWidth: 'none',
			offset: [0, 4],
			placement: PLACEMENT,
			trigger: 'manual',
			onShow: (instance: TippyInstance) => {
				instance.setProps({ placement: this.#resolvePlacement() });
				this.#hydrateEmptyIcons();
			},
			onShown: () => {
				if (this.#openWithKeyboard) this.#focusEdge(true);
			},
			onClickOutside: () => this.#close(false),
			onHidden: () => {
				this.#isOpen = false;
				this.#openWithKeyboard = false;
				this.widgetEl.setAttribute('aria-expanded', 'false');
			},
		});
	}

	#resolvePlacement(): string {
		if (!window.SapphireRWALibrary?.State?.isRTL) return PLACEMENT;
		return PLACEMENT.replace('-start', '-end');
	}

	// OutSystems svg-icon widgets inside a hidden panel can render as an empty div that
	// only keeps data-iconname. Paint the sprite reference before the panel shows.
	#hydrateEmptyIcons(): void {
		this.#optionsEl?.querySelectorAll<HTMLElement>('div.svg-icon').forEach((icon) => {
			if (icon.innerHTML.trim() !== '') return;
			const iconName = icon.dataset.iconname;
			if (!iconName) return;
			icon.innerHTML = `<svg fill="currentColor"><use xlink:href="#svg-icon-${iconName}"></use></svg>`;
		});
	}

	readonly #onRootClick = (event: MouseEvent): void => {
		// Clicks inside the panel bubble here only while it is still in the widget; ignore them.
		if (this.#optionsEl?.contains(event.target as Node)) return;
		event.preventDefault();
		this.#toggle(event.detail === 0);
	};

	readonly #onRootKeyDown = (event: KeyboardEvent): void => {
		if (event.target !== this.widgetEl) return;

		if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
			event.preventDefault();
			this.#toggle(true);
		} else if (event.key === 'ArrowDown') {
			event.preventDefault();
			this.#open(true);
		} else if ((event.key === 'Escape' || event.key === 'Esc') && this.#isOpen) {
			event.preventDefault();
			this.#close(true);
		}
	};

	readonly #onPanelClick = (event: MouseEvent): void => {
		const item = (event.target as HTMLElement).closest(CLOSING_ITEM_SELECTOR);
		if (item && this.#optionsEl?.contains(item)) this.#close(event.detail === 0);
	};

	readonly #onPanelKeyDown = (event: KeyboardEvent): void => {
		switch (event.key) {
			case 'Escape':
			case 'Esc':
				event.preventDefault();
				this.#close(true);
				break;
			case 'ArrowDown':
				event.preventDefault();
				this.#moveFocus(1);
				break;
			case 'ArrowUp':
				event.preventDefault();
				this.#moveFocus(-1);
				break;
			case 'Home':
				event.preventDefault();
				this.#focusEdge(true);
				break;
			case 'End':
				event.preventDefault();
				this.#focusEdge(false);
				break;
			case 'Tab':
				this.#trapTab(event);
				break;
		}
	};

	#toggle(keyboard: boolean): void {
		if (this.#isOpen) {
			this.#close(keyboard);
		} else {
			this.#open(keyboard);
		}
	}

	#open(keyboard: boolean): void {
		if (this.#isOpen || !this.#tippyInstance) return;
		this.#isOpen = true;
		this.#openWithKeyboard = keyboard;
		this.widgetEl.setAttribute('aria-expanded', 'true');
		this.#tippyInstance.show();
	}

	#close(returnFocus: boolean): void {
		if (!this.#isOpen) return;
		this.#isOpen = false;
		this.#openWithKeyboard = false;
		this.widgetEl.setAttribute('aria-expanded', 'false');
		this.#tippyInstance?.hide();
		if (returnFocus) this.widgetEl.focus();
	}

	#focusables(): HTMLElement[] {
		if (!this.#optionsEl) return [];
		return Array.from(this.#optionsEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
	}

	#moveFocus(direction: 1 | -1): void {
		const items = this.#focusables();
		if (items.length === 0) return;

		const currentIndex = items.indexOf(document.activeElement as HTMLElement);
		let nextIndex = currentIndex + direction;
		if (nextIndex < 0) nextIndex = items.length - 1;
		if (nextIndex >= items.length) nextIndex = 0;

		items[nextIndex].focus();
	}

	#focusEdge(first: boolean): void {
		const items = this.#focusables();
		if (items.length === 0) return;
		items[first ? 0 : items.length - 1].focus();
	}

	#trapTab(event: KeyboardEvent): void {
		const items = this.#focusables();
		if (items.length === 0) return;

		const first = items[0];
		const last = items[items.length - 1];
		const active = document.activeElement as HTMLElement | null;

		if (event.shiftKey && active === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && active === last) {
			event.preventDefault();
			first.focus();
		}
	}

	// ---- Readers ---------------------------------------------------------

	#readDensity(value: string): Density {
		const normalized = String(value ?? '')
			.trim()
			.toLowerCase();
		return (DENSITIES as readonly string[]).includes(normalized) ? (normalized as Density) : 'default';
	}

	#readWidth(value: string): Width {
		const normalized = String(value ?? '')
			.trim()
			.toLowerCase();
		return (WIDTHS as readonly string[]).includes(normalized) ? (normalized as Width) : 'auto';
	}

	#readPositiveInt(value: number): number {
		const n = Math.floor(Number(value));
		return Number.isFinite(n) && n > 0 ? n : 0;
	}
}
