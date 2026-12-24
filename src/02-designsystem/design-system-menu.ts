import { BaseComponent, type BaseComponentInit } from '@core/base';

interface IDesignSystemMenu extends BaseComponentInit {}

const SCROLL_STATE_KEY = 'designSystemMenuScrollTop';
/** Give up restoring if the menu items have not rendered by then. */
const SCROLL_RESTORE_TIMEOUT_MS = 5000;
const FILTER_STORAGE_KEY = 'sapphire.designSystemMenu.filter';
const MATCH_CLASS = 'design-system-menu-match';
const HIDDEN_CLASS = 'design-system-menu-hidden';
const HIGHLIGHT_NAME = 'design-system-menu-filter';

export default class DesignSystemMenu extends BaseComponent {
	private collapseEl: HTMLDivElement | null = null;
	private expandEl: HTMLDivElement | null = null;
	private filterInputEl: HTMLInputElement | null = null;
	private scrollContainerEl: HTMLElement | null = null;
	private scrollRestoreObserver: MutationObserver | null = null;
	private scrollRestoreTimeout: number | undefined;
	private linksObserver: MutationObserver | null = null;
	private filterFrame: number | undefined;

	private readonly onExpandClick = (): void => {
		this.expandAll();
	};

	private readonly onCollapseClick = (): void => {
		this.collapseAll();
	};

	private readonly onExpandKeyDown = (event: KeyboardEvent): void => {
		if (!this.isActionKey(event)) return;
		event.preventDefault();
		this.expandAll();
	};

	private readonly onCollapseKeyDown = (event: KeyboardEvent): void => {
		if (!this.isActionKey(event)) return;
		event.preventDefault();
		this.collapseAll();
	};

	private readonly onLinkClick = (event: MouseEvent): void => {
		const target = event.target as HTMLElement | null;
		if (!target?.closest('a[data-link]')) return;
		this.storeScrollPosition();
	};

	constructor(init: IDesignSystemMenu) {
		super(init);

		this.expandEl = this.widgetEl.querySelector('.design-system-menu-expand');
		this.collapseEl = this.widgetEl.querySelector('.design-system-menu-collapse');
		this.filterInputEl = this.widgetEl.querySelector('.design-system-menu-filter input');
		this.scrollContainerEl = this.widgetEl.querySelector('.layoutaside-body');

		this.bindEvents();
		this.restoreFilter();
		this.watchLinks();
		this.restoreScrollPosition();
	}

	private storeFilter(): void {
		if (!this.filterInputEl) return;
		try {
			const value = this.filterInputEl.value;
			if (value) localStorage.setItem(FILTER_STORAGE_KEY, value);
			else localStorage.removeItem(FILTER_STORAGE_KEY);
		} catch {
			// Storage unavailable (private mode, quota): the filter just won't persist.
		}
	}

	/**
	 * Puts the stored filter back into the input. The input is bound to the block's `Keyword` variable,
	 * so the value is set through the native setter and an `input` event is fired: that is what makes
	 * OutSystems (React) update `Keyword`, re-render, and run `filterLinks()` from OnRender.
	 */
	private restoreFilter(): void {
		const input = this.filterInputEl;
		if (!input || input.value) return;

		let stored: string | null = null;
		try {
			stored = localStorage.getItem(FILTER_STORAGE_KEY);
		} catch {
			return;
		}
		if (!stored) return;

		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, stored);
		input.dispatchEvent(new Event('input', { bubbles: true }));
	}

	private isActionKey(event: KeyboardEvent): boolean {
		return event.key === 'Enter' || event.key === ' ';
	}

	private setInteractiveElement(element: HTMLElement | null): void {
		if (!element) return;
		if (element.tabIndex < 0) {
			element.tabIndex = 0;
		}
		if (!element.getAttribute('role')) {
			element.setAttribute('role', 'button');
		}
	}

	/** Called from the Aside block's OnRender, so it runs after typing and after the Clear button empties `Keyword`. */
	filterLinks(): void {
		this.storeFilter();
		this.applyFilter();
	}

	/**
	 * The menu sections are child blocks that render after the data fetch, often after the Aside block's
	 * last OnRender. Re-apply the filter whenever links are added, so a restored filter covers all of them.
	 * Only childList is observed: the style changes applyFilter() makes do not trigger it again.
	 */
	private watchLinks(): void {
		if (!this.scrollContainerEl) return;
		this.linksObserver = new MutationObserver(() => {
			if (this.filterFrame !== undefined) return;
			this.filterFrame = requestAnimationFrame(() => {
				this.filterFrame = undefined;
				this.applyFilter();
			});
		});
		this.linksObserver.observe(this.scrollContainerEl, { childList: true, subtree: true });
	}

	/**
	 * Filtering only toggles classes (styled in _design-system-menu.scss), so the active-page highlight
	 * from DropdownMenu is never overwritten:
	 * - `data-filtering` on the menu while a filter of 2+ characters is active;
	 * - MATCH_CLASS on matching links, HIDDEN_CLASS on the other links and on sections/categories with no match.
	 * The matched letters are marked with the CSS Custom Highlight API, which does not touch the DOM that
	 * OutSystems (React) renders.
	 */
	private applyFilter(): void {
		const filterValue = this.filterInputEl?.value.trim().toLowerCase() ?? '';
		const isFiltering = filterValue.length >= 2;
		const body = this.scrollContainerEl;
		if (!body) return;

		const links = body.querySelectorAll<HTMLAnchorElement>('a[data-link]');
		const dropdowns = body.querySelectorAll<HTMLElement>('.dropdownmenu');
		const ranges: Range[] = [];

		this.widgetEl.toggleAttribute('data-filtering', isFiltering);

		links.forEach((linkEl) => {
			const linkText = linkEl.textContent?.trim().toLowerCase() ?? '';
			const linkHref = linkEl.getAttribute('href')?.trim().toLowerCase() ?? '';
			const isMatch = isFiltering && (linkText.includes(filterValue) || linkHref.includes(filterValue));

			linkEl.classList.toggle(MATCH_CLASS, isMatch);
			linkEl.classList.toggle(HIDDEN_CLASS, isFiltering && !isMatch);
			if (isMatch) ranges.push(...this.findTextRanges(linkEl, filterValue));
		});

		dropdowns.forEach((dropdownEl) => {
			const hasMatch = isFiltering && !!dropdownEl.querySelector(`a.${MATCH_CLASS}`);
			dropdownEl.classList.toggle(HIDDEN_CLASS, isFiltering && !hasMatch);
			if (hasMatch) window.SapphireRWALibrary.DropdownMenu.getInstance(dropdownEl)?.open();
		});

		this.setTextHighlight(ranges);
	}

	/** Ranges for every occurrence of `needle` (lowercase) in the element's text nodes. */
	private findTextRanges(element: HTMLElement, needle: string): Range[] {
		const ranges: Range[] = [];
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const text = node.nodeValue?.toLowerCase() ?? '';
			for (let index = text.indexOf(needle); index !== -1; index = text.indexOf(needle, index + needle.length)) {
				const range = new Range();
				range.setStart(node, index);
				range.setEnd(node, index + needle.length);
				ranges.push(range);
			}
		}
		return ranges;
	}

	/** Browsers without the Custom Highlight API still get the bold matched links, just no letter marks. */
	private setTextHighlight(ranges: Range[]): void {
		if (typeof Highlight === 'undefined' || !CSS.highlights) return;
		if (ranges.length) CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...ranges));
		else CSS.highlights.delete(HIGHLIGHT_NAME);
	}

	bindEvents(): void {
		this.setInteractiveElement(this.expandEl);
		this.setInteractiveElement(this.collapseEl);

		this.expandEl?.addEventListener('click', this.onExpandClick);
		this.expandEl?.addEventListener('keydown', this.onExpandKeyDown);
		this.collapseEl?.addEventListener('click', this.onCollapseClick);
		this.collapseEl?.addEventListener('keydown', this.onCollapseKeyDown);
		this.scrollContainerEl?.addEventListener('click', this.onLinkClick);
	}

	private storeScrollPosition(): void {
		if (!this.scrollContainerEl) return;
		window.SapphireRWALibrary.State[SCROLL_STATE_KEY] = this.scrollContainerEl.scrollTop;
	}

	/**
	 * The menu items come from a data fetch, so they are not rendered yet when this block initializes.
	 * Wait until the list is tall enough to reach the stored position, then apply it. This runs in a
	 * MutationObserver callback (a microtask), so it lands before DropdownMenu's requestAnimationFrame
	 * check, which then only centers the active link if it is still out of view.
	 */
	private restoreScrollPosition(): void {
		const scrollTop = window.SapphireRWALibrary.State[SCROLL_STATE_KEY];
		const container = this.scrollContainerEl;
		if (typeof scrollTop !== 'number' || scrollTop <= 0 || !container) return;

		const tryRestore = (): boolean => {
			if (!container.querySelector('a[data-link]')) return false;
			if (container.scrollHeight - container.clientHeight < scrollTop) return false;
			container.scrollTop = scrollTop;
			return true;
		};

		if (tryRestore()) return;

		this.scrollRestoreObserver = new MutationObserver(() => {
			if (tryRestore()) this.stopScrollRestore();
		});
		this.scrollRestoreObserver.observe(container, { childList: true, subtree: true, attributes: true });
		this.scrollRestoreTimeout = window.setTimeout(() => this.stopScrollRestore(), SCROLL_RESTORE_TIMEOUT_MS);
	}

	private stopScrollRestore(): void {
		this.scrollRestoreObserver?.disconnect();
		this.scrollRestoreObserver = null;
		window.clearTimeout(this.scrollRestoreTimeout);
	}

	expandAll(): void {
		this.widgetEl.querySelectorAll('.dropdownmenu').forEach((item) => {
			window.SapphireRWALibrary.DropdownMenu.getInstance(item as HTMLElement)?.open();
		});
	}

	collapseAll(): void {
		this.widgetEl.querySelectorAll('.dropdownmenu').forEach((item) => {
			window.SapphireRWALibrary.DropdownMenu.getInstance(item as HTMLElement)?.close();
		});
	}

	destroy() {
		this.expandEl?.removeEventListener('click', this.onExpandClick);
		this.expandEl?.removeEventListener('keydown', this.onExpandKeyDown);
		this.collapseEl?.removeEventListener('click', this.onCollapseClick);
		this.collapseEl?.removeEventListener('keydown', this.onCollapseKeyDown);
		this.scrollContainerEl?.removeEventListener('click', this.onLinkClick);
		this.stopScrollRestore();
		this.linksObserver?.disconnect();
		if (this.filterFrame !== undefined) cancelAnimationFrame(this.filterFrame);
		this.setTextHighlight([]);
		super.destroy();
	}
}
