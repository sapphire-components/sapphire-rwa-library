import { BaseComponent, type BaseComponentInit } from '@core/base';
import Helpers from '@utils/helpers';
import { createSpinner } from '@utils/loader';
import { resolveSapphireSize } from '@utils/size';
import { ValidationMessage } from '@utils/validation-message';
import { tmplOption, tmplPanel, tmplSearch } from './templates';

interface ISapphireDropdownConfig {
	ChipClick: boolean;
	Clear: boolean;
	HasChips: boolean;
	HasSelectAll: boolean;
	Multiple: boolean;
	NoOptionsText: string;
	NoSearchResultsText: string;
	Placeholder: string;
	Search: boolean;
	SearchKeyword: string;
	SearchMaxRecords: number;
	SearchPlaceholder: string;
	SearchServerSide: boolean;
	SearchStartIndex: number;
	SearchTotalCount: number;
	SelectAllText: string;
	SelectedGroupText: string;
	SelectedOptionsText: string;
	ShowDescription: boolean;
	ShowIcon: boolean;
}

interface ISapphireDropdownOption {
	Description: string;
	Icon: string;
	Label: string;
	Value: string;
}

interface ISapphireDropdownActions {
	OnChange: (selected: string) => void;
	OnChipClick: (value: string) => void;
	OnClear: () => void;
	OnScroll: (startIndex: number) => void;
	OnScrollEnded: () => void;
	OnSearch: (keyword: string) => void;
	OnSearchClear: () => void;
}

interface ISapphireDropdown extends BaseComponentInit {
	actions: ISapphireDropdownActions;
	config: ISapphireDropdownConfig;
	enabled: boolean;
	isSearching: boolean;
	isValid: boolean;
	optionsList: ISapphireDropdownOption[];
	selectedList: ISapphireDropdownOption[];
	theme: string;
	validationMessage: string;
	width: string;
}

const NAV_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', 'Escape', 'Esc', 'Tab', ' ', 'Spacebar']);

export default class SapphireDropdown extends BaseComponent {
	private actions!: ISapphireDropdownActions;
	private config!: ISapphireDropdownConfig;
	private enabled = true;
	private hasChips = false;
	private isValid = true;
	private isSearching = false;
	private noOptionsText = '';
	private noSearchResultsText = '';
	private optionsList: ISapphireDropdownOption[] = [];
	private placeholder = '';
	private searchKeyword = '';
	private searchMaxRecords = 0;
	private searchPlaceholder = '';
	private searchStartIndex = 0;
	private searchTotalCount = 0;
	// Start index the rows currently on screen belong to. SearchStartIndex can
	// move first; the rows stay put until optionsList for that index arrives.
	private pageStartIndex = 0;
	// A search refresh rebuilds the list from the top. The next options payload
	// is that fresh list, not a page pinned to the previous SearchStartIndex.
	private freshList = false;
	private appliedSearchKeyword = '';
	private selectAllText = '';
	private selectedList: ISapphireDropdownOption[] = [];
	private selectedGroupText = '';
	private selectedOptionsText = '';
	private theme = '';
	private validationMessage = '';

	private triggerEl!: HTMLDivElement;
	private valueEl!: HTMLElement;
	private clearEl: HTMLElement | null = null;
	private panelEl!: HTMLElement;
	private searchWrapEl: HTMLElement | null = null;
	private searchEl: HTMLInputElement | null = null;
	private searchClearEl: HTMLElement | null = null;
	private listEl!: HTMLUListElement;
	private spacerTopEl!: HTMLLIElement;
	private spacerBottomEl!: HTMLLIElement;
	private skeletonBeforeEl!: HTMLLIElement;
	private skeletonAfterEl!: HTMLLIElement;
	private selectAllEl: HTMLElement | null = null;
	// "Selected" heading and divider around the pinned group (selected options
	// we add because they are not in the incoming OptionsList).
	private pinnedHeaderEl: HTMLLIElement | null = null;
	private pinnedDividerEl: HTMLLIElement | null = null;
	// Heading + divider height, measured while they are on screen. A later
	// virtual page does not render them but still keeps their height above.
	private pinnedChromeHeight = 0;
	private emptyEl!: HTMLElement;
	private loadingEl!: HTMLElement;
	private chipsContainerEl: HTMLElement | null = null;
	private validationMessageCtrl!: ValidationMessage;

	private scrollEndEmitted = false;
	private avgLocked = false;
	private avgRowHeight = 0;
	private measureAttempts = 0;
	private requestedStartIndex: number | null = null;
	private skeletonKey = '';
	private suppressScroll = false;
	private virtualLayoutQueued = false;
	private optionTitlesFrame: number | null = null;
	private alignToRowsOnOpen = false;
	private tippyInstance: TippyInstance | null = null;
	private triggerResizeObserver?: ResizeObserver;
	private isOpen = false;
	private activeValue: string | null = null;
	private optionsListFocused = false;
	private typeahead = '';
	private typeaheadTimer: ReturnType<typeof setTimeout> | undefined;
	private emitSearchDebounced!: ((keyword: string) => void) & { cancel: () => void };
	private positionRafId: number | null = null;
	private lastTriggerTop = 0;
	private lastTriggerLeft = 0;
	// Server-side search clears the list before results arrive. Hold the open
	// panel's size and side so that empty gap cannot flip the overlay.
	private overlayHeld = false;
	private restoreFlipOnShow = false;

	private readonly syncPanelWidth = (): void => {
		const popper = this.tippyInstance?.popper;
		if (!popper) return;
		const width = this.triggerEl.getBoundingClientRect().width;
		popper.style.setProperty('--trigger-width', `${width}px`);
		this.tippyInstance?.popperInstance?.update?.();
	};

	// Popper repositions on scroll/resize but not on arbitrary layout shifts that
	// move the trigger (e.g. content above it growing). While open, poll the
	// trigger's viewport position and reposition the popper when it changes.
	private readonly watchTriggerPosition = (): void => {
		if (!this.isOpen) {
			this.positionRafId = null;
			return;
		}

		const rect = this.triggerEl.getBoundingClientRect();
		if (rect.top !== this.lastTriggerTop || rect.left !== this.lastTriggerLeft) {
			this.lastTriggerTop = rect.top;
			this.lastTriggerLeft = rect.left;
			this.tippyInstance?.popperInstance?.update?.();
		}

		this.positionRafId = window.requestAnimationFrame(this.watchTriggerPosition);
	};

	private startPositionWatch(): void {
		if (this.positionRafId !== null) return;
		const rect = this.triggerEl.getBoundingClientRect();
		this.lastTriggerTop = rect.top;
		this.lastTriggerLeft = rect.left;
		this.positionRafId = window.requestAnimationFrame(this.watchTriggerPosition);
	}

	private stopPositionWatch(): void {
		if (this.positionRafId === null) return;
		window.cancelAnimationFrame(this.positionRafId);
		this.positionRafId = null;
	}

	private preferredPlacement(): string {
		return window.SapphireRWALibrary?.State?.isRTL ? 'bottom-end' : 'bottom-start';
	}

	private applyOverlayFlip(enabled: boolean, placement: string): void {
		const popper = this.tippyInstance?.popperInstance;
		if (!popper?.setOptions) return;
		// Update the live popper so offset / preventOverflow stay intact.
		popper.setOptions((options: { modifiers?: { name?: string }[] }) => ({
			...options,
			placement,
			modifiers: [...(options.modifiers ?? []).filter((modifier) => modifier.name !== 'flip'), { name: 'flip', enabled }],
		}));
	}

	// Pin the current side and footprint. Later popper updates (loading spinner,
	// empty list, trigger tracking) keep that side until results land.
	private holdOverlayPlacement(): void {
		if (this.overlayHeld || !this.isOpen || !this.tippyInstance) return;

		const placement = this.tippyInstance.popperInstance?.state?.placement ?? this.preferredPlacement();
		const height = this.panelEl.getBoundingClientRect().height;
		this.overlayHeld = true;
		if (height > 0) this.panelEl.style.minHeight = `${height}px`;
		this.applyOverlayFlip(false, placement);
	}

	private releaseOverlayPlacement(): void {
		if (!this.overlayHeld) return;
		this.overlayHeld = false;
		this.panelEl.style.minHeight = '';
		this.applyOverlayFlip(true, this.preferredPlacement());
		this.tippyInstance?.popperInstance?.update?.();
	}

	// Clear the footprint hold without moving the panel. Flip is restored the
	// next time the overlay opens.
	private clearOverlayHold(): void {
		if (!this.overlayHeld) return;
		this.overlayHeld = false;
		this.restoreFlipOnShow = true;
		if (this.panelEl) this.panelEl.style.minHeight = '';
	}

	// An empty list while a server search is still outstanding is the gap before
	// results, not a final layout. Keep the hold through that payload.
	private settleSearchOverlay(optionsChanged: boolean, payload: ISapphireDropdown): void {
		if (!this.overlayHeld || this.isSearching) return;
		if (this.optionsList.length === 0 && !(optionsChanged && payload.isSearching === false)) return;
		if (optionsChanged || payload.isSearching === false) this.releaseOverlayPlacement();
	}

	private listId = '';
	private optionId(value: string): string {
		return `${this.runtimeId}-opt-${value}`;
	}

	private readonly onTriggerClick = (event: MouseEvent): void => {
		event.preventDefault();
		if (!this.enabled) return;
		this.toggle();
	};

	private readonly onTriggerKeyDown = (event: KeyboardEvent): void => {
		if (!this.enabled) return;

		if (!this.isOpen) {
			if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
				event.preventDefault();
				this.open();
				return;
			}
			// Type-ahead opening for the select-only pattern.
			if (!this.config.Search && this.isPrintableKey(event)) {
				this.open();
				this.handleTypeahead(event.key);
			}
			return;
		}

		this.handleOpenKeyDown(event, false);
	};

	private readonly onSearchInput = (): void => {
		this.optionsListFocused = false;
		this.clearActive();
		this.searchKeyword = this.searchEl?.value ?? '';
		this.updateSearchClearVisibility();
		// Capture side and height before the parent clears optionsList.
		if (this.config.SearchServerSide) {
			this.holdOverlayPlacement();
			this.resetVirtualScroll();
		}
		this.applySearch();
		// Emit regardless of mode; the implementation decides whether to use it.
		this.emitSearchDebounced(this.searchKeyword);
	};

	private readonly onSearchKeyDown = (event: KeyboardEvent): void => {
		this.handleOpenKeyDown(event, true);
	};

	private readonly onSearchClearClick = (event: MouseEvent): void => {
		event.preventDefault();
		event.stopPropagation();
		this.clearSearch();
	};

	private readonly onSearchClearKeyDown = (event: KeyboardEvent): void => {
		if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
		event.preventDefault();
		event.stopPropagation();
		this.clearSearch();
	};

	private readonly onListMouseDown = (event: MouseEvent): void => {
		// Prevent the trigger/search from losing focus when clicking an option.
		event.preventDefault();
	};

	// Title is read when the native tooltip opens, after this event. Measuring
	// here covers rows that were laid out at width 0 (closed panel, hidden list).
	private readonly onListMouseOver = (event: MouseEvent): void => {
		const target = event.target;
		if (!(target instanceof Element)) return;
		const label = target.closest('.sapphiredropdown-option-label');
		if (!(label instanceof HTMLElement) || !this.listEl.contains(label)) return;
		this.syncTruncatedTitle(label);
	};

	private readonly requestPageDebounced = Helpers.debounce((): void => {
		this.requestPageForScroll();
	}, 200);

	private readonly onListScroll = (): void => {
		if (this.suppressScroll) return;

		const el = this.listEl;
		const reachedEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
		if (reachedEnd && !this.scrollEndEmitted) {
			this.scrollEndEmitted = true;
			this.actions.OnScrollEnded();
		} else if (!reachedEnd && this.scrollEndEmitted) {
			this.scrollEndEmitted = false;
		}

		if (!this.isVirtualized()) return;

		this.syncSkeletons();
		this.requestPageDebounced();
	};

	private readonly onListClick = (event: MouseEvent): void => {
		if ((event.target as HTMLElement).closest('.sapphiredropdown-selectall')) {
			this.toggleSelectAll();
			return;
		}
		const optionEl = (event.target as HTMLElement).closest<HTMLElement>('.sapphiredropdown-option');
		if (!optionEl || optionEl.getAttribute('aria-disabled') === 'true') return;
		const value = optionEl.dataset.value ?? '';
		this.selectValue(value);
	};

	private readonly onClearClick = (event: MouseEvent): void => {
		event.preventDefault();
		event.stopPropagation();
		if (!this.enabled) return;
		this.clearSelection();
	};

	private readonly onClearKeyDown = (event: KeyboardEvent): void => {
		if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
		event.preventDefault();
		event.stopPropagation();
		if (!this.enabled) return;
		this.clearSelection();
	};

	private readonly onChipClearClick = (event: MouseEvent): void => {
		const clearBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('.chip-remove');
		if (!clearBtn) return;
		event.preventDefault();
		event.stopPropagation();
		if (!this.enabled) return;
		const chipEl = clearBtn.closest<HTMLElement>('.chip');
		const value = chipEl?.dataset.value ?? '';
		if (!value) return;
		this.removeChipValue(value);
	};

	private readonly onChipClearKeyDown = (event: KeyboardEvent): void => {
		if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
		const clearBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('.chip-remove');
		if (!clearBtn) return;
		event.preventDefault();
		event.stopPropagation();
		if (!this.enabled) return;
		const chipEl = clearBtn.closest<HTMLElement>('.chip');
		const value = chipEl?.dataset.value ?? '';
		if (!value) return;
		this.removeChipValue(value);
	};

	private readonly onChipClick = (event: MouseEvent): void => {
		if (!this.config.ChipClick || !this.enabled) return;
		const target = event.target as HTMLElement;
		if (target.closest('.chip-remove')) return;
		const chipEl = target.closest<HTMLElement>('.chip');
		if (!chipEl || !this.chipsContainerEl?.contains(chipEl)) return;
		const value = chipEl.dataset.value ?? '';
		if (!value) return;
		this.actions.OnChipClick(value);
	};

	private readonly onChipKeyDown = (event: KeyboardEvent): void => {
		if (!this.config.ChipClick || !this.enabled) return;
		if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
		const target = event.target as HTMLElement;
		if (target.closest('.chip-remove')) return;
		const chipEl = target.closest<HTMLElement>('.chip');
		if (!chipEl || !this.chipsContainerEl?.contains(chipEl)) return;
		event.preventDefault();
		const value = chipEl.dataset.value ?? '';
		if (!value) return;
		this.actions.OnChipClick(value);
	};

	constructor(init: ISapphireDropdown) {
		super(init);

		if (!this.widgetEl) {
			console.warn('SapphireDropdown: root element not found for runtimeId', init.runtimeId);
			return;
		}

		this.actions = init.actions;
		this.config = init.config;
		this.enabled = init.enabled;
		this.isValid = init.isValid;
		this.isSearching = init.isSearching;
		this.optionsList = init.optionsList ?? [];
		this.selectedList = init.selectedList ?? [];
		this.normalizeSelectedList();
		this.hydrateSelectedList();
		this.placeholder = this.config.Placeholder ?? '';
		this.searchPlaceholder = this.config.SearchPlaceholder ?? '';
		this.searchKeyword = this.config.SearchKeyword ?? '';
		this.appliedSearchKeyword = this.searchKeyword;
		this.searchMaxRecords = this.readCount(this.config.SearchMaxRecords);
		this.searchStartIndex = this.readCount(this.config.SearchStartIndex);
		this.searchTotalCount = this.readCount(this.config.SearchTotalCount);
		this.pageStartIndex = this.searchStartIndex;
		this.theme = init.theme ?? '';
		this.noOptionsText = this.config.NoOptionsText ?? '';
		this.noSearchResultsText = this.config.NoSearchResultsText ?? '';
		this.selectedGroupText = this.config.SelectedGroupText || 'Selected';
		this.selectedOptionsText = this.config.SelectedOptionsText ?? '';
		this.selectAllText = this.config.SelectAllText ?? '';
		this.hasChips = this.config.HasChips;
		this.validationMessage = init.validationMessage ?? '';

		this.emitSearchDebounced = Helpers.debounce((keyword: string) => this.actions.OnSearch(keyword), 300);

		this.listId = `${this.runtimeId}-listbox`;

		this.reflectStateAttributes();
		this.buildDom();
		this.validationMessageCtrl = new ValidationMessage(this.triggerEl);
		this.renderOptions();
		this.updateTriggerLabel();
		this.validationMessageCtrl.update(this.isValid, this.validationMessage);
		this.updateLoadingState();
		this.initTippy();
		this.bindEvents();

		// Keep the panel width matched to the trigger when it resizes while open,
		// and re-evaluate the multiple-select summary against the new width.
		this.triggerResizeObserver = new ResizeObserver(() => {
			if (this.isOpen) {
				this.syncPanelWidth();
				this.scheduleOptionTitles();
			}
			if (this.config.Multiple && this.selectedList.length > 0) this.renderTriggerValue();
		});
		this.triggerResizeObserver.observe(this.triggerEl);
	}

	private reflectStateAttributes(): void {
		this.widgetEl.dataset.clear = this.config.Clear ? 'true' : 'false';
		this.widgetEl.dataset.haschips = this.hasChips ? 'true' : 'false';
		this.widgetEl.dataset.multiple = this.config.Multiple ? 'true' : 'false';
		this.widgetEl.dataset.search = this.config.Search ? 'true' : 'false';
		this.widgetEl.dataset.enabled = this.enabled ? 'true' : 'false';
		this.widgetEl.dataset.isvalid = this.isValid ? 'true' : 'false';
		if (this.theme) {
			this.widgetEl.dataset.theme = this.theme;
		}
	}

	private buildDom(): void {
		this.widgetEl.replaceChildren();

		// Trigger (select-only combobox)
		this.triggerEl = document.createElement('div');
		this.triggerEl.className = 'sapphiredropdown-trigger';
		this.triggerEl.id = `${this.runtimeId}-trigger`;
		this.triggerEl.setAttribute('role', 'combobox');
		this.triggerEl.setAttribute('aria-haspopup', 'listbox');
		this.triggerEl.setAttribute('aria-expanded', 'false');
		this.triggerEl.setAttribute('aria-controls', this.listId);
		this.triggerEl.tabIndex = this.enabled ? 0 : -1;

		this.valueEl = document.createElement('span');
		this.valueEl.className = 'sapphiredropdown-value';
		this.triggerEl.appendChild(this.valueEl);

		const chevron = document.createElement('span');
		chevron.className = 'sapphiredropdown-chevron';
		chevron.setAttribute('aria-hidden', 'true');
		chevron.innerHTML = Helpers.placeIcon('caret-down', 's');
		this.triggerEl.appendChild(chevron);

		this.widgetEl.appendChild(this.triggerEl);

		if (this.hasChips) this.createChips();

		// Panel (tippy content) — rendered inside the popper (appended to body),
		// so it carries its own flags for styling instead of relying on the wrapper.
		const panelFragment = tmplPanel.content.cloneNode(true);
		this.panelEl = (panelFragment as DocumentFragment).querySelector('.sapphiredropdown-panel') as HTMLElement;
		this.panelEl.dataset.multiple = this.config.Multiple ? 'true' : 'false';

		this.listEl = this.panelEl.querySelector('.sapphiredropdown-list') as HTMLUListElement;
		this.listEl.id = this.listId;
		this.spacerTopEl = this.createSpacer();
		this.spacerBottomEl = this.createSpacer();
		this.skeletonBeforeEl = this.createSkeletonGroup();
		this.skeletonAfterEl = this.createSkeletonGroup();
		this.listEl.append(this.spacerTopEl, this.spacerBottomEl, this.skeletonBeforeEl, this.skeletonAfterEl);

		this.emptyEl = this.panelEl.querySelector('.sapphiredropdown-empty') as HTMLElement;
		this.loadingEl = this.panelEl.querySelector('.sapphiredropdown-loading') as HTMLElement;
		this.loadingEl.appendChild(createSpinner());

		// Listeners for these are bound in createClear / createSearch, so they can
		// also be added and removed later from parametersChanged.
		if (this.config.Clear) this.createClear();
		if (this.config.Search) this.createSearch();
	}

	private createClear(): void {
		if (this.clearEl) return;
		this.clearEl = document.createElement('span');
		this.clearEl.className = 'sapphiredropdown-clear';
		this.clearEl.setAttribute('role', 'button');
		this.clearEl.setAttribute('aria-label', 'Clear selection');
		this.clearEl.tabIndex = 0;
		this.clearEl.innerHTML = Helpers.placeIcon('x', 's');
		// Keep the clear control before the chevron.
		this.triggerEl.insertBefore(this.clearEl, this.triggerEl.querySelector('.sapphiredropdown-chevron'));
		this.clearEl.addEventListener('click', this.onClearClick);
		this.clearEl.addEventListener('keydown', this.onClearKeyDown);
	}

	private removeClear(): void {
		if (!this.clearEl) return;
		const hadFocus = this.clearEl.contains(document.activeElement);
		this.clearEl.removeEventListener('click', this.onClearClick);
		this.clearEl.removeEventListener('keydown', this.onClearKeyDown);
		this.clearEl.remove();
		this.clearEl = null;
		if (hadFocus) this.triggerEl.focus();
	}

	private createSearch(): void {
		if (this.searchWrapEl) return;
		const fragment = tmplSearch.content.cloneNode(true) as DocumentFragment;
		this.searchWrapEl = fragment.querySelector('.sapphiredropdown-search') as HTMLElement;

		const searchIcon = this.searchWrapEl.querySelector('.sapphiredropdown-search-icon') as HTMLElement;
		searchIcon.innerHTML = Helpers.placeIcon('magnifying-glass', 's');

		this.searchEl = this.searchWrapEl.querySelector('.sapphiredropdown-search-input') as HTMLInputElement;
		this.searchEl.placeholder = this.searchPlaceholder;
		this.searchEl.value = this.searchKeyword;
		this.searchEl.setAttribute('aria-controls', this.listId);

		this.searchClearEl = this.searchWrapEl.querySelector('.sapphiredropdown-search-clear') as HTMLElement;
		this.searchClearEl.innerHTML = Helpers.placeIcon('x', 's');
		this.updateSearchClearVisibility();

		this.panelEl.prepend(this.searchWrapEl);

		this.searchEl.addEventListener('input', this.onSearchInput);
		this.searchEl.addEventListener('keydown', this.onSearchKeyDown);
		this.searchClearEl.addEventListener('click', this.onSearchClearClick);
		this.searchClearEl.addEventListener('keydown', this.onSearchClearKeyDown);
	}

	private removeSearch(): void {
		if (!this.searchWrapEl) return;
		this.emitSearchDebounced.cancel();
		this.searchEl?.removeEventListener('input', this.onSearchInput);
		this.searchEl?.removeEventListener('keydown', this.onSearchKeyDown);
		this.searchClearEl?.removeEventListener('click', this.onSearchClearClick);
		this.searchClearEl?.removeEventListener('keydown', this.onSearchClearKeyDown);
		this.searchWrapEl.remove();
		this.searchWrapEl = null;
		this.searchEl = null;
		this.searchClearEl = null;
	}

	private createChips(): void {
		if (this.chipsContainerEl) return;
		this.chipsContainerEl = document.createElement('div');
		this.chipsContainerEl.className = 'sapphiredropdown-chips';
		// Last child: after the trigger and its validation message, as at init.
		this.widgetEl.appendChild(this.chipsContainerEl);
		this.chipsContainerEl.addEventListener('click', this.onChipClearClick);
		this.chipsContainerEl.addEventListener('keydown', this.onChipClearKeyDown);
		this.chipsContainerEl.addEventListener('click', this.onChipClick);
		this.chipsContainerEl.addEventListener('keydown', this.onChipKeyDown);
	}

	private removeChips(): void {
		if (!this.chipsContainerEl) return;
		const hadFocus = this.chipsContainerEl.contains(document.activeElement);
		this.chipsContainerEl.removeEventListener('click', this.onChipClearClick);
		this.chipsContainerEl.removeEventListener('keydown', this.onChipClearKeyDown);
		this.chipsContainerEl.removeEventListener('click', this.onChipClick);
		this.chipsContainerEl.removeEventListener('keydown', this.onChipKeyDown);
		this.chipsContainerEl.remove();
		this.chipsContainerEl = null;
		if (hadFocus && this.enabled) this.triggerEl.focus();
	}

	// Config flags toggled after init: Clear, Search, HasChips, Multiple, ShowIcon,
	// ShowDescription, HasSelectAll, ChipClick.
	private applyToggleConfig(config: Partial<ISapphireDropdownConfig>): { refilter: boolean; rerender: boolean; relabel: boolean } {
		let refilter = false;
		let rerender = false;
		let relabel = false;

		if (config.HasChips !== undefined && config.HasChips !== this.hasChips) {
			this.hasChips = config.HasChips;
			this.config.HasChips = config.HasChips;
			this.widgetEl.dataset.haschips = config.HasChips ? 'true' : 'false';
			if (config.HasChips) this.createChips();
			else this.removeChips();
			relabel = true;
		}

		if (config.Multiple !== undefined && config.Multiple !== this.config.Multiple) {
			this.config.Multiple = config.Multiple;
			const flag = config.Multiple ? 'true' : 'false';
			this.widgetEl.dataset.multiple = flag;
			this.panelEl.dataset.multiple = flag;
			// Switching to single keeps only the first selected entry. Tell the
			// parent, so its SelectedList matches what is shown.
			if (!config.Multiple && this.selectedList.length > 1) {
				this.selectedList = this.selectedList.slice(0, 1);
				this.emitChange();
			}
			rerender = true;
			relabel = true;
		}

		if (config.ShowIcon !== undefined && config.ShowIcon !== this.config.ShowIcon) {
			this.config.ShowIcon = config.ShowIcon;
			rerender = true;
			relabel = true;
		}

		if (config.ShowDescription !== undefined && config.ShowDescription !== this.config.ShowDescription) {
			this.config.ShowDescription = config.ShowDescription;
			rerender = true;
		}

		if (config.HasSelectAll !== undefined && config.HasSelectAll !== this.config.HasSelectAll) {
			this.config.HasSelectAll = config.HasSelectAll;
			rerender = true;
		}

		// Chip role, tabindex and clickable flag are set when chips are created.
		if (config.ChipClick !== undefined && config.ChipClick !== this.config.ChipClick) {
			this.config.ChipClick = config.ChipClick;
			relabel = true;
		}

		if (config.Clear !== undefined && config.Clear !== this.config.Clear) {
			this.config.Clear = config.Clear;
			this.widgetEl.dataset.clear = config.Clear ? 'true' : 'false';
			if (config.Clear) this.createClear();
			else this.removeClear();
		}

		if (config.Search !== undefined && config.Search !== this.config.Search) {
			this.config.Search = config.Search;
			this.widgetEl.dataset.search = config.Search ? 'true' : 'false';
			if (config.Search) {
				this.createSearch();
				if (this.isOpen) {
					this.optionsListFocused = false;
					this.clearActive();
					window.requestAnimationFrame(() => this.searchEl?.focus());
				}
			} else {
				const hadFocus = this.searchWrapEl?.contains(document.activeElement) ?? false;
				this.removeSearch();
				// Without a search field a leftover keyword would keep options hidden.
				if (this.searchKeyword !== '') {
					this.searchKeyword = '';
					refilter = true;
				}
				if (this.isOpen) {
					if (hadFocus) this.triggerEl.focus();
					const selectedValue = this.selectedList[0]?.Value ?? null;
					this.setActiveValue(selectedValue ?? this.firstNavigableValue());
				}
			}
			if (this.isOpen) this.tippyInstance?.popperInstance?.update?.();
		}

		return { refilter, rerender, relabel };
	}

	private renderOptions(): void {
		for (const child of [...this.listEl.children]) {
			if (this.isVirtualChrome(child)) continue;
			child.remove();
		}
		this.selectAllEl = null;
		this.pinnedHeaderEl = null;
		this.pinnedDividerEl = null;

		const pinned = this.pinnedForList();
		if (this.config.Multiple && this.config.HasSelectAll && pinned.length + this.optionsList.length > 0) {
			this.renderSelectAllRow();
		}

		// Pinned group first: "Selected" heading, the pinned rows, then a divider
		// before the organic rows from OptionsList.
		if (pinned.length > 0) {
			this.pinnedHeaderEl = this.createGroupChrome('sapphiredropdown-group-label');
			this.pinnedHeaderEl.textContent = this.selectedGroupText;
			this.spacerBottomEl.before(this.pinnedHeaderEl);
			for (const option of pinned) this.spacerBottomEl.before(this.createOptionEl(option, true));
			this.pinnedDividerEl = this.createGroupChrome('sapphiredropdown-group-divider');
			this.spacerBottomEl.before(this.pinnedDividerEl);
		}

		for (const option of this.optionsList) {
			this.spacerBottomEl.before(this.createOptionEl(option, false));
		}

		this.activeValue = null;
		this.scrollEndEmitted = false;
		this.updateActiveDescendant();
		this.updateSelectAllState();
		// Client-side: re-apply the active keyword to the freshly rendered list.
		if (!this.config.SearchServerSide && this.searchKeyword.trim().length > 0) {
			this.filterOptions(this.searchKeyword);
		} else {
			this.updateEmptyState();
		}
		// Place the new page and its spacer in the same frame. A deferred layout
		// let the previous rows sit in the new window for one paint.
		this.applyVirtualLayout();
		this.scheduleOptionTitles();
		if (this.isOpen && !this.overlayHeld) this.tippyInstance?.popperInstance?.update?.();
	}

	// Pinned rows are selected options we add because they are not in the
	// incoming OptionsList. Organic rows are the OptionsList itself.
	private createOptionEl(option: ISapphireDropdownOption, pinned: boolean): HTMLLIElement {
		const optionFragment = tmplOption.content.cloneNode(true);
		const optionEl = (optionFragment as DocumentFragment).querySelector('.sapphiredropdown-option') as HTMLLIElement;

		optionEl.id = this.optionId(option.Value);
		optionEl.dataset.value = option.Value;
		optionEl.setAttribute('aria-selected', this.isSelected(option.Value) ? 'true' : 'false');
		if (pinned) {
			optionEl.dataset.pinned = 'true';
			optionEl.classList.add('sapphiredropdown-option--pinned');
		}

		const checkbox = optionEl.querySelector('.sapphiredropdown-option-checkbox') as HTMLElement;
		if (this.config.Multiple) {
			checkbox.innerHTML = Helpers.placeIcon('check', 's');
		} else {
			checkbox.remove();
		}

		const icon = optionEl.querySelector('.sapphiredropdown-option-icon') as HTMLElement;
		if (this.config.ShowIcon && option.Icon) {
			icon.innerHTML = Helpers.placeIcon(option.Icon, 's');
		} else {
			icon.remove();
		}

		const label = optionEl.querySelector('.sapphiredropdown-option-label') as HTMLElement;
		label.textContent = option.Label;
		label.removeAttribute('title');

		const description = optionEl.querySelector('.sapphiredropdown-option-description') as HTMLElement;
		if (this.config.ShowDescription && option.Description) {
			description.textContent = option.Description;
		} else {
			description.remove();
		}

		return optionEl;
	}

	// Heading / divider rows of the pinned group. Not options, so they are
	// skipped by filtering, keyboard navigation and selection.
	private createGroupChrome(className: string): HTMLLIElement {
		const el = document.createElement('li');
		el.className = className;
		el.setAttribute('role', 'presentation');
		return el;
	}

	// Pinned row at the top of the list (Multiple + HasSelectAll) that toggles
	// every option on/off. Kept off the .sapphiredropdown-option class so it is
	// excluded from search filtering and keyboard navigation.
	private renderSelectAllRow(): void {
		const rowEl = document.createElement('li');
		rowEl.className = 'sapphiredropdown-selectall';
		rowEl.setAttribute('role', 'option');
		rowEl.setAttribute('aria-selected', 'false');

		const checkbox = document.createElement('span');
		checkbox.className = 'sapphiredropdown-option-checkbox';
		checkbox.setAttribute('aria-hidden', 'true');
		checkbox.innerHTML = Helpers.placeIcon('check', 's');
		rowEl.appendChild(checkbox);

		const label = document.createElement('span');
		label.className = 'sapphiredropdown-option-label';
		label.textContent = this.selectAllText;
		rowEl.appendChild(label);

		this.spacerTopEl.before(rowEl);
		this.selectAllEl = rowEl;
	}

	private toggleSelectAll(): void {
		const list = this.optionsForList();
		const allSelected = list.length > 0 && list.every((option) => this.isSelected(option.Value));
		if (this.isVirtualized()) {
			const pageValues = new Set(list.map((option) => option.Value));
			if (allSelected) {
				this.selectedList = this.selectedList.filter((option) => !pageValues.has(option.Value));
			} else {
				const existing = new Set(this.selectedList.map((option) => option.Value));
				this.selectedList = [...this.selectedList, ...list.filter((option) => !existing.has(option.Value))];
			}
		} else {
			this.selectedList = allSelected ? [] : [...list];
		}
		this.syncOverlayWithSelection();
		this.updateTriggerLabel();
		this.emitChange();
	}

	// Reflect the aggregate selection: fully checked when every option is
	// selected, indeterminate when only some are.
	private updateSelectAllState(): void {
		if (!this.selectAllEl) return;
		const list = this.optionsForList();
		const total = list.length;
		const selectedCount = list.reduce((count, option) => count + (this.isSelected(option.Value) ? 1 : 0), 0);
		const allSelected = total > 0 && selectedCount === total;
		this.selectAllEl.setAttribute('aria-selected', allSelected ? 'true' : 'false');
		this.selectAllEl.dataset.indeterminate = selectedCount > 0 && !allSelected ? 'true' : 'false';
	}

	// While searching, hide the list/empty message and show the loading spinner.
	// This includes later server fetches, once the list is virtualized. A held
	// overlay keeps its side until results arrive, so skip re-placement.
	private updateLoadingState(): void {
		this.loadingEl.hidden = !this.isSearching;
		if (this.isSearching) {
			this.listEl.hidden = true;
			this.emptyEl.hidden = true;
		} else {
			this.listEl.hidden = false;
			this.updateEmptyState();
			// Rows rendered while the list was hidden report height 0. Measure
			// again now that they are on screen.
			if (this.isVirtualized()) this.applyVirtualLayout();
			this.scheduleOptionTitles();
		}
		if (this.overlayHeld) return;
		this.tippyInstance?.popperInstance?.update?.();
	}

	// Client-side mode filters the existing options locally; server-side mode
	// relies on the parent updating optionsList from the emitted keyword.
	private applySearch(): void {
		if (this.config.SearchServerSide) {
			this.updateEmptyState();
		} else {
			this.filterOptions(this.searchKeyword);
		}
	}

	private filterOptions(query: string): void {
		const normalized = query.trim().toLowerCase();

		for (const optionEl of this.optionEls()) {
			// Pinned rows are the current selection, not results; keep them visible.
			if (optionEl.dataset.pinned === 'true') {
				optionEl.hidden = false;
				continue;
			}
			const option = this.optionByValue(optionEl.dataset.value ?? '');
			const matches = normalized === '' || (option?.Label?.toLowerCase().includes(normalized) ?? false) || (option?.Description?.toLowerCase().includes(normalized) ?? false);
			optionEl.hidden = !matches;
		}

		this.updateEmptyState();

		// Keep the active option valid after filtering, but only while navigating the list.
		if (this.optionsListFocused) {
			if (this.activeValue === null || !this.isValueVisible(this.activeValue)) {
				this.setActiveValue(this.firstNavigableValue());
			}
		} else {
			this.clearActive();
		}

		this.tippyInstance?.popperInstance?.update?.();
	}

	// Emptiness counts organic rows only; pinned selected rows never hide the
	// message. Client-side counts visible organic rows, server-side counts the
	// incoming list. A virtual list implies SearchTotalCount > 0, so it has
	// results. NoSearchResultsText shows while a keyword is active, NoOptionsText
	// otherwise.
	private updateEmptyState(): void {
		if (this.isVirtualized()) {
			this.emptyEl.hidden = true;
			return;
		}

		const hasResults = this.config.SearchServerSide ? this.optionsList.length > 0 : this.organicOptionEls().some((optionEl) => !optionEl.hidden);

		if (hasResults) {
			this.emptyEl.hidden = true;
			return;
		}

		const searching = this.config.Search && this.searchKeyword.trim().length > 0;
		this.emptyEl.textContent = searching ? this.noSearchResultsText : this.noOptionsText;
		this.emptyEl.hidden = false;
	}

	private initTippy(): void {
		if (typeof window.tippy !== 'function') {
			console.warn('SapphireDropdown: window.tippy is not available');
			return;
		}

		this.tippyInstance = window.tippy(this.triggerEl, {
			appendTo: () => document.body,
			arrow: false,
			content: this.panelEl,
			interactive: true,
			maxWidth: 'none',
			offset: [0, 4],
			placement: 'bottom-start',
			trigger: 'manual',
			onShow: (instance: TippyInstance) => {
				let placement = 'bottom-start';
				if (window.SapphireRWALibrary?.State?.isRTL) {
					placement = 'bottom-end';
				}
				instance.setProps({ placement });
				if (this.restoreFlipOnShow) {
					this.restoreFlipOnShow = false;
					this.applyOverlayFlip(true, placement);
				}

				this.syncPanelSize(instance);
				this.syncPanelWidth();
				this.alignToRowsOnOpen = true;
				this.scheduleVirtualLayout();
				this.scheduleOptionTitles();
			},
			onClickOutside: () => {
				this.close();
			},
		});
	}

	// The panel is mounted on <body>; mirror the field's Size (set on the widget
	// by the block) on the tippy root so the panel text follows it. A new size
	// changes the row height, so drop the locked virtual-list row measurement.
	private syncPanelSize(instance: TippyInstance): void {
		const size = resolveSapphireSize(this.widgetEl.dataset.size);
		if (instance.popper.dataset.size === size) return;
		instance.popper.dataset.size = size;
		this.avgLocked = false;
		this.avgRowHeight = 0;
		this.pinnedChromeHeight = 0;
		this.measureAttempts = 0;
	}

	private bindEvents(): void {
		this.triggerEl.addEventListener('click', this.onTriggerClick);
		this.triggerEl.addEventListener('keydown', this.onTriggerKeyDown);
		this.listEl.addEventListener('mousedown', this.onListMouseDown);
		this.listEl.addEventListener('mouseover', this.onListMouseOver);
		this.listEl.addEventListener('click', this.onListClick);
		this.listEl.addEventListener('scroll', this.onListScroll, { passive: true });
	}

	private toggle(): void {
		if (this.isOpen) {
			this.close();
		} else {
			this.open();
		}
	}

	private open(): void {
		if (this.isOpen || !this.enabled) return;
		this.isOpen = true;
		this.triggerEl.setAttribute('aria-expanded', 'true');
		this.tippyInstance?.show();
		this.startPositionWatch();

		if (this.searchEl) {
			this.optionsListFocused = false;
			this.clearActive();
			this.searchEl.value = this.searchKeyword;
			this.updateSearchClearVisibility();
			if (!this.config.SearchServerSide) this.filterOptions(this.searchKeyword);
			window.requestAnimationFrame(() => this.searchEl?.focus());
		} else {
			const selectedValue = this.selectedList[0]?.Value ?? null;
			this.setActiveValue(selectedValue ?? this.firstNavigableValue());
		}
	}

	private close(): void {
		if (!this.isOpen) return;
		this.isOpen = false;
		this.optionsListFocused = false;
		this.triggerEl.setAttribute('aria-expanded', 'false');
		this.stopPositionWatch();
		this.tippyInstance?.hide();
		this.clearOverlayHold();
		this.clearActive();
	}

	private handleOpenKeyDown(event: KeyboardEvent, fromSearch: boolean): void {
		if (!NAV_KEYS.has(event.key)) return;

		switch (event.key) {
			case 'ArrowDown':
				if (fromSearch && !this.optionsListFocused) {
					event.preventDefault();
					this.optionsListFocused = true;
					this.setActiveValue(this.firstNavigableValue());
					break;
				}
				event.preventDefault();
				this.moveActive(1);
				break;
			case 'ArrowUp':
				if (fromSearch && !this.optionsListFocused) return;
				event.preventDefault();
				this.moveActive(-1);
				break;
			case 'Home':
				if (fromSearch && !this.optionsListFocused) return;
				event.preventDefault();
				this.setActiveValue(this.firstNavigableValue());
				break;
			case 'End':
				if (fromSearch && !this.optionsListFocused) return;
				event.preventDefault();
				this.setActiveValue(this.lastNavigableValue());
				break;
			case 'Enter':
				if (fromSearch && !this.optionsListFocused) {
					event.preventDefault();
					break;
				}
				event.preventDefault();
				if (this.activeValue !== null) {
					this.selectValue(this.activeValue);
				}
				break;
			case ' ':
			case 'Spacebar':
				// Space selects only in the select-only pattern; in search it types.
				if (!fromSearch) {
					event.preventDefault();
					if (this.activeValue !== null) {
						this.selectValue(this.activeValue);
					}
				}
				break;
			case 'Escape':
			case 'Esc':
				event.preventDefault();
				this.close();
				this.triggerEl.focus();
				break;
			case 'Tab':
				this.close();
				break;
		}
	}

	private isPrintableKey(event: KeyboardEvent): boolean {
		return event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
	}

	private handleTypeahead(char: string): void {
		clearTimeout(this.typeaheadTimer);
		this.typeahead += char.toLowerCase();
		this.typeaheadTimer = setTimeout(() => {
			this.typeahead = '';
		}, 500);

		const match = this.navigableOptions().find((option) => option.Label?.toLowerCase().startsWith(this.typeahead));
		if (match) {
			this.setActiveValue(match.Value);
		}
	}

	private clearSearch(): void {
		// Cancel any pending OnSearch so a stale keyword doesn't fire after clearing.
		this.emitSearchDebounced.cancel();
		this.optionsListFocused = false;
		this.clearActive();
		this.searchKeyword = '';
		if (this.searchEl) this.searchEl.value = '';
		this.updateSearchClearVisibility();
		this.resetVirtualScroll();
		this.releaseOverlayPlacement();
		this.applySearch();
		this.actions.OnSearchClear();
		this.searchEl?.focus();
	}

	private updateSearchClearVisibility(): void {
		if (this.searchClearEl) this.searchClearEl.hidden = this.searchKeyword.length === 0;
	}

	private moveActive(direction: 1 | -1): void {
		const options = this.navigableOptions();
		if (options.length === 0) return;

		const currentIndex = options.findIndex((option) => option.Value === this.activeValue);
		let nextIndex = currentIndex + direction;

		if (nextIndex < 0) nextIndex = options.length - 1;
		if (nextIndex >= options.length) nextIndex = 0;

		this.setActiveValue(options[nextIndex].Value);
	}

	private setActiveValue(value: string | null): void {
		this.activeValue = value;
		for (const optionEl of this.optionEls()) {
			optionEl.dataset.active = optionEl.dataset.value === value ? 'true' : 'false';
		}
		this.updateActiveDescendant();

		if (value !== null) {
			const activeEl = this.listEl.querySelector<HTMLElement>(`.sapphiredropdown-option[data-value="${CSS.escape(value)}"]`);
			activeEl?.scrollIntoView({ block: 'nearest' });
		}
	}

	private clearActive(): void {
		this.activeValue = null;
		for (const optionEl of this.optionEls()) {
			optionEl.dataset.active = 'false';
		}
		this.updateActiveDescendant();
	}

	private updateActiveDescendant(): void {
		const owner = this.searchEl ?? this.triggerEl;
		if (this.activeValue !== null) {
			owner.setAttribute('aria-activedescendant', this.optionId(this.activeValue));
		} else {
			owner.removeAttribute('aria-activedescendant');
		}
	}

	private selectValue(value: string): void {
		const option = this.optionByValue(value);
		if (!option) return;

		if (this.config.Multiple) {
			const alreadySelected = this.isSelected(value);
			this.selectedList = alreadySelected ? this.selectedList.filter((item) => item.Value !== value) : [...this.selectedList, option];
			this.syncOverlayWithSelection();
			this.updateTriggerLabel();
			this.emitChange();
			return;
		}

		this.selectedList = [option];
		this.syncOverlayWithSelection();
		this.updateTriggerLabel();
		this.close();
		this.triggerEl.focus();
		this.emitChange();
	}

	private clearSelection(): void {
		this.selectedList = [];
		this.syncOverlayWithSelection();
		this.updateTriggerLabel();
		this.actions.OnClear();
		this.emitChange();
	}

	// Emits the full selected list (always an array, even for single select) as a
	// JSON string, mirroring the array-shaped init optionsList/selectedList.
	private emitChange(): void {
		this.actions.OnChange(JSON.stringify(this.selectedList));
	}

	private refreshSelectedState(): void {
		for (const optionEl of this.optionEls()) {
			optionEl.setAttribute('aria-selected', this.isSelected(optionEl.dataset.value ?? '') ? 'true' : 'false');
		}
		this.updateSelectAllState();
	}

	private updateTriggerLabel(): void {
		this.widgetEl.dataset.hasvalue = this.selectedList.length > 0 ? 'true' : 'false';
		this.renderTriggerValue();
		if (this.hasChips) {
			this.renderChips();
		}
	}

	private createChipElement(option: ISapphireDropdownOption): HTMLElement {
		const chipEl = document.createElement('div');
		chipEl.className = 'chip';
		chipEl.dataset.value = option.Value;
		chipEl.dataset.hasremove = 'true';
		chipEl.dataset.enabled = this.enabled ? 'true' : 'false';
		chipEl.dataset.isclickable = this.config.ChipClick ? 'true' : 'false';

		if (this.config.ChipClick) {
			chipEl.setAttribute('role', 'button');
			chipEl.tabIndex = this.enabled ? 0 : -1;
			chipEl.toggleAttribute('aria-disabled', !this.enabled);
		}

		if (this.config.ShowIcon && option.Icon) {
			const iconEl = document.createElement('div');
			iconEl.className = 'chip-icon';
			iconEl.innerHTML = Helpers.placeIcon(option.Icon, 's');
			iconEl.querySelector('.svg-icon')?.setAttribute('aria-hidden', 'true');
			chipEl.appendChild(iconEl);
		}

		const contentEl = document.createElement('div');
		contentEl.className = 'chip-content';
		contentEl.textContent = option.Label;
		chipEl.appendChild(contentEl);

		const clearBtn = document.createElement('button');
		clearBtn.type = 'button';
		clearBtn.className = 'chip-remove';
		clearBtn.setAttribute('aria-label', 'Remove');
		clearBtn.disabled = !this.enabled;
		clearBtn.innerHTML = Helpers.placeIcon('x', 's');
		clearBtn.querySelector('.svg-icon')?.setAttribute('aria-hidden', 'true');
		chipEl.appendChild(clearBtn);

		return chipEl;
	}

	private renderChips(): void {
		if (!this.chipsContainerEl) return;

		this.chipsContainerEl.replaceChildren();

		for (const option of this.selectedList) {
			this.chipsContainerEl.appendChild(this.createChipElement(option));
		}
	}

	private removeChipValue(value: string): void {
		if (!this.isSelected(value)) return;

		this.selectedList = this.selectedList.filter((item) => item.Value !== value);
		this.syncOverlayWithSelection();
		this.updateTriggerLabel();
		this.emitChange();
	}

	// Renders the trigger text. Single select shows the one label (CSS ellipsis
	// handles overflow). Multiple joins all labels and collapses to a count
	// summary ("{n} selected") with a full-list title when it would overflow.
	private renderTriggerValue(): void {
		if (this.selectedList.length === 0) {
			this.valueEl.textContent = this.placeholder;
			this.valueEl.dataset.placeholder = 'true';
			this.valueEl.removeAttribute('title');
			return;
		}

		this.valueEl.dataset.placeholder = 'false';

		if (!this.config.Multiple) {
			this.valueEl.textContent = this.selectedList[0].Label;
			this.valueEl.removeAttribute('title');
			return;
		}

		const fullText = this.selectedList.map((option) => option.Label).join(', ');
		this.valueEl.textContent = fullText;
		this.valueEl.removeAttribute('title');

		if (this.isValueOverflowing()) {
			this.valueEl.textContent = `${this.selectedList.length} ${this.selectedOptionsText}`.trim();
			this.valueEl.title = fullText;
		}
	}

	private isValueOverflowing(): boolean {
		if (this.valueEl.clientWidth === 0) return false;
		return this.valueEl.scrollWidth > this.valueEl.clientWidth;
	}

	// Option labels ellipsize. Expose the full text only when the label is
	// actually clipped, and only once it has a laid-out width.
	private scheduleOptionTitles(): void {
		if (this.optionTitlesFrame !== null) return;
		this.optionTitlesFrame = window.requestAnimationFrame(() => {
			this.optionTitlesFrame = null;
			this.syncOptionTitles();
		});
	}

	private syncOptionTitles(): void {
		if (!this.listEl || this.listEl.hidden) return;
		for (const label of this.listEl.querySelectorAll<HTMLElement>('.sapphiredropdown-option-label')) {
			this.syncTruncatedTitle(label);
		}
	}

	private syncTruncatedTitle(label: HTMLElement): void {
		const text = label.textContent ?? '';
		if (label.clientWidth <= 0) return;
		if (text.length > 0 && label.scrollWidth > label.clientWidth) {
			if (label.title !== text) label.title = text;
			return;
		}
		label.removeAttribute('title');
	}

	private isSelected(value: string): boolean {
		return this.selectedList.some((option) => option.Value === value);
	}

	// Single-select accepts at most one entry; discard extras from external payloads.
	private normalizeSelectedList(): void {
		// Drop entries with no Value; they can't be matched, rendered, or toggled.
		// Also drop placeholder-like "0" entries that carry no Label (empty selections
		// echoed back from OutSystems as Value="0").
		this.selectedList = this.selectedList.filter((item) => {
			const hasValue = item.Value !== null && item.Value !== undefined && item.Value !== '';
			if (!hasValue) return false;

			const hasLabel = item.Label !== null && item.Label !== undefined && item.Label !== '';
			if (item.Value === '0' && !hasLabel) return false;

			return true;
		});

		if (!this.config.Multiple && this.selectedList.length > 1) {
			this.selectedList = this.selectedList.slice(0, 1);
		}
	}

	// Selected items may arrive with empty fields (e.g. a payload that just echoes
	// the chosen values). Backfill any empty Label/Description/Icon per field from
	// the matching optionsList entry so the trigger and chips render full content.
	private hydrateSelectedList(): void {
		if (this.selectedList.length === 0 || this.optionsList.length === 0) return;

		this.selectedList = this.selectedList.map((selected) => {
			if (selected.Label && selected.Description && selected.Icon) return selected;

			const match = this.optionsList.find((option) => option.Value === selected.Value);
			if (!match) return selected;

			return {
				Value: selected.Value,
				Label: selected.Label || match.Label,
				Description: selected.Description || match.Description,
				Icon: selected.Icon || match.Icon,
			};
		});
	}

	private optionByValue(value: string): ISapphireDropdownOption | undefined {
		return this.optionsForList().find((option) => option.Value === value);
	}

	// Server-side results are one page. SearchTotalCount sizes the scroll;
	// scrolling asks for the page that covers the viewport.
	private isVirtualized(): boolean {
		return this.config.SearchServerSide && this.searchTotalCount > 0 && this.searchMaxRecords > 0;
	}

	private isVirtualChrome(el: Element): boolean {
		return el === this.spacerTopEl || el === this.spacerBottomEl || el === this.skeletonBeforeEl || el === this.skeletonAfterEl;
	}

	private createSpacer(): HTMLLIElement {
		const spacer = document.createElement('li');
		spacer.className = 'sapphiredropdown-spacer';
		spacer.setAttribute('role', 'presentation');
		spacer.setAttribute('aria-hidden', 'true');
		return spacer;
	}

	private createSkeletonGroup(): HTMLLIElement {
		const group = document.createElement('li');
		group.className = 'sapphiredropdown-skeletons';
		group.setAttribute('role', 'presentation');
		group.setAttribute('aria-hidden', 'true');
		group.hidden = true;
		return group;
	}

	private createSkeletonRow(): HTMLDivElement {
		const row = document.createElement('div');
		row.className = 'sapphiredropdown-skeleton';
		row.appendChild(document.createElement('span'));
		return row;
	}

	private scheduleVirtualLayout(): void {
		if (this.virtualLayoutQueued) return;
		this.virtualLayoutQueued = true;
		requestAnimationFrame(() => {
			this.virtualLayoutQueued = false;
			if (!this.listEl) return;
			this.applyVirtualLayout();
			if (this.isOpen && this.isVirtualized() && !this.isSearching) this.requestPageDebounced();
		});
	}

	private applyVirtualLayout(): void {
		if (!this.spacerTopEl || !this.spacerBottomEl) return;

		if (!this.isVirtualized()) {
			this.spacerTopEl.style.height = '0px';
			this.spacerBottomEl.style.height = '0px';
			this.clearSkeletons();
			this.alignToRowsOnOpen = false;
			return;
		}

		const serverRows = this.serverOptionEls();
		// The divider and heading would skew the stride, so measure server rows.
		this.captureAverage(serverRows.length > 0 ? serverRows : this.optionEls());
		this.measurePinnedChrome();
		const avg = this.rowHeight();
		const total = this.searchTotalCount;
		const start = Math.min(this.pageStartIndex, total);
		const serverRendered = Math.min(serverRows.length, Math.max(0, total - start));
		// The pinned group sits above the server page. On the first page it is in
		// the DOM; on a later page its height stays in the top spacer.
		const pinnedAbove = start > 0 ? this.pinnedBlockHeight() : 0;
		const below = Math.max(0, total - start - serverRendered);
		const scrollTop = this.listEl.scrollTop;

		this.suppressScroll = true;
		this.spacerTopEl.style.height = `${pinnedAbove + start * avg}px`;
		this.spacerBottomEl.style.height = `${below * avg}px`;
		if (this.listEl.scrollTop !== scrollTop) this.listEl.scrollTop = scrollTop;
		this.suppressScroll = false;

		this.syncSkeletons();
		if (!this.alignToRowsOnOpen) return;
		this.alignToRowsOnOpen = false;
		this.scrollToLoadedRows();
	}

	private captureAverage(rows: HTMLElement[]): void {
		if (this.avgLocked || rows.length === 0) return;
		const next = this.measureStride(rows);
		// A hidden list, or a panel Tippy has not shown yet, lays out at 0.
		// Keep the average unlocked and try once the rows are visible.
		if (next <= 0) {
			if (this.isOpen && !this.listEl.hidden && this.listEl.offsetParent !== null && this.measureAttempts < 5) {
				this.measureAttempts += 1;
				this.scheduleVirtualLayout();
			}
			return;
		}
		this.measureAttempts = 0;
		this.avgRowHeight = next;
		this.avgLocked = true;
	}

	private measureStride(rows: HTMLElement[]): number {
		const first = rows[0].getBoundingClientRect();
		if (first.height <= 0) return 0;
		if (rows.length === 1) return first.height;

		const last = rows[rows.length - 1].getBoundingClientRect();
		const span = last.top - first.top;
		if (span <= 0) return first.height;
		return span / (rows.length - 1);
	}

	private rowHeight(): number {
		return this.avgRowHeight > 0 ? this.avgRowHeight : 36;
	}

	private scrollToLoadedRows(): void {
		const rows = this.optionEls();
		if (!this.isVirtualized() || rows.length === 0) return;

		const anchor = this.pageStartIndex > 0 ? rows[0] : (this.selectAllEl ?? this.spacerTopEl);
		const target = Math.max(0, this.contentTop(anchor));
		this.suppressScroll = true;
		this.listEl.scrollTop = target;
		this.suppressScroll = false;
		this.skeletonKey = '';
		this.syncSkeletons();
	}

	private resetVirtualScroll(): void {
		this.requestedStartIndex = null;
		this.skeletonKey = '';
		this.requestPageDebounced.cancel();
		this.freshList = true;
		this.pageStartIndex = 0;
		if (!this.listEl) return;
		this.suppressScroll = true;
		this.listEl.scrollTop = 0;
		this.suppressScroll = false;
		if (this.isVirtualized()) this.syncSkeletons();
	}

	private requestPageForScroll(): void {
		if (!this.enabled || this.isSearching || !this.isVirtualized() || this.avgRowHeight <= 0) return;
		if (this.listEl.clientHeight <= 0) return;

		const avg = this.avgRowHeight;
		const total = this.searchTotalCount;
		const pageSize = this.searchMaxRecords;
		const loadedStart = this.pageStartIndex;
		const loadedEnd = loadedStart + this.optionsList.length;
		// Scroll offset into the server rows, below the pinned group.
		const serverTop = this.virtualScrollTop() - this.pinnedBlockHeight();
		const firstVisible = Math.max(0, Math.floor(serverTop / avg));
		const lastVisible = Math.max(0, Math.ceil((serverTop + this.listEl.clientHeight) / avg));

		if (loadedEnd > loadedStart && firstVisible >= loadedStart && lastVisible <= loadedEnd) return;

		const maxStart = Math.max(0, total - pageSize);
		const desired = Math.min(maxStart, firstVisible);
		if (desired === loadedStart || desired === this.requestedStartIndex) return;

		this.requestedStartIndex = desired;
		this.actions.OnScroll?.(desired);
	}

	private virtualScrollTop(): number {
		if (!this.spacerTopEl) return this.listEl.scrollTop;
		return Math.max(0, this.listEl.scrollTop - this.contentTop(this.spacerTopEl));
	}

	private syncSkeletons(): void {
		if (!this.skeletonBeforeEl || !this.skeletonAfterEl) return;
		if (!this.isVirtualized()) {
			this.clearSkeletons();
			return;
		}

		const avg = this.rowHeight();
		const total = this.searchTotalCount;
		const pinnedHeight = this.pinnedBlockHeight();
		const rows = this.serverOptionEls();
		const loadedStart = Math.min(this.pageStartIndex, total);
		const loadedEnd = Math.min(total, loadedStart + rows.length);
		const viewHeight = this.listEl.clientHeight || avg;
		const overscan = Math.max(1, Math.ceil(viewHeight / avg));
		// Server row 0 starts below the pinned group.
		const origin = (this.spacerTopEl ? this.contentTop(this.spacerTopEl) : 0) + pinnedHeight;
		const serverTop = this.listEl.scrollTop - origin;
		const viewStart = Math.max(0, Math.floor(serverTop / avg) - overscan);
		const viewEnd = Math.min(total, Math.max(0, Math.ceil((serverTop + viewHeight) / avg)) + overscan);

		let beforeCount = Math.max(0, Math.min(viewEnd, loadedStart) - viewStart);
		const afterFrom = Math.max(viewStart, loadedEnd);
		let afterCount = Math.max(0, viewEnd - afterFrom);
		const edges = this.renderedEdges(rows);
		const gap = this.visibleGap(edges);

		if (gap.below > 8 && loadedEnd < total) {
			afterCount = Math.max(afterCount, Math.min(Math.ceil(gap.below / avg), total - loadedEnd));
		}
		if (gap.above > 8 && loadedStart > 0) {
			beforeCount = Math.max(beforeCount, Math.min(Math.ceil(gap.above / avg), loadedStart));
		}

		const beforeTop = edges && beforeCount > 0 ? edges.top - beforeCount * avg : origin + viewStart * avg;
		const afterTop = edges && afterCount > 0 ? edges.bottom : origin + afterFrom * avg;
		const key = `${Math.round(beforeTop)}:${beforeCount}:${Math.round(afterTop)}:${afterCount}:${Math.round(avg)}`;
		if (key === this.skeletonKey) return;
		this.skeletonKey = key;

		this.renderSkeletonGroup(this.skeletonBeforeEl, beforeTop, beforeCount, avg);
		this.renderSkeletonGroup(this.skeletonAfterEl, afterTop, afterCount, avg);
	}

	private visibleGap(edges: { top: number; bottom: number } | null): { above: number; below: number } {
		const viewTop = this.listEl.scrollTop;
		const viewBottom = this.listEl.scrollTop + this.listEl.clientHeight;
		if (!edges) return { above: 0, below: Math.max(0, viewBottom - viewTop) };
		return {
			above: Math.max(0, edges.top - viewTop),
			below: Math.max(0, viewBottom - edges.bottom),
		};
	}

	private renderedEdges(rows: HTMLElement[]): { top: number; bottom: number } | null {
		if (rows.length === 0) return null;
		const firstTop = this.contentTop(rows[0]);
		const last = rows[rows.length - 1];
		return { top: firstTop, bottom: this.contentTop(last) + last.getBoundingClientRect().height };
	}

	private contentTop(el: HTMLElement): number {
		const scroller = this.listEl.getBoundingClientRect();
		return el.getBoundingClientRect().top - scroller.top + this.listEl.scrollTop;
	}

	private renderSkeletonGroup(group: HTMLLIElement, top: number, count: number, avg: number): void {
		if (count <= 0 || avg <= 0) {
			group.replaceChildren();
			group.hidden = true;
			return;
		}

		group.hidden = false;
		group.style.top = `${top}px`;

		while (group.childElementCount < count) group.appendChild(this.createSkeletonRow());
		while (group.childElementCount > count) group.lastElementChild?.remove();

		const height = `${avg}px`;
		for (const child of group.children) {
			const row = child as HTMLElement;
			if (row.style.height !== height) row.style.height = height;
		}
	}

	private clearSkeletons(): void {
		this.skeletonKey = '';
		this.renderSkeletonGroup(this.skeletonBeforeEl, 0, 0, 0);
		this.renderSkeletonGroup(this.skeletonAfterEl, 0, 0, 0);
	}

	private readCount(value: number | undefined): number {
		const parsed = Helpers.toNumber(value);
		if (parsed == null || !Number.isFinite(parsed) || parsed < 0) return 0;
		return Math.floor(parsed);
	}

	private applySearchConfig(config: Partial<ISapphireDropdownConfig>): boolean {
		let layoutChanged = false;

		if (config.SearchServerSide !== undefined && config.SearchServerSide !== this.config.SearchServerSide) {
			this.config.SearchServerSide = config.SearchServerSide;
			layoutChanged = true;
		}

		if (config.SearchMaxRecords !== undefined) {
			const next = this.readCount(config.SearchMaxRecords);
			if (next !== this.searchMaxRecords) {
				this.searchMaxRecords = next;
				this.config.SearchMaxRecords = next;
				layoutChanged = true;
			}
		}

		if (config.SearchStartIndex !== undefined) {
			const next = this.readCount(config.SearchStartIndex);
			if (next !== this.searchStartIndex) {
				this.searchStartIndex = next;
				this.config.SearchStartIndex = next;
			}
		}

		if (config.SearchTotalCount !== undefined) {
			const next = this.readCount(config.SearchTotalCount);
			if (next !== this.searchTotalCount) {
				this.searchTotalCount = next;
				this.config.SearchTotalCount = next;
				layoutChanged = true;
			}
		}

		if (config.SearchKeyword !== undefined && config.SearchKeyword !== this.appliedSearchKeyword) {
			this.appliedSearchKeyword = config.SearchKeyword;
			this.resetVirtualScroll();
			layoutChanged = true;
		}

		return layoutChanged;
	}

	// Overlay list is the incoming options, plus any current selection whose
	// Value is not in that list (e.g. a paged/filtered payload). Incoming
	// optionsList is left untouched so parent equality checks stay stable.
	private missingSelected(): ISapphireDropdownOption[] {
		const incomingValues = new Set(this.optionsList.map((option) => option.Value));
		return this.selectedList.filter((selected) => !incomingValues.has(selected.Value));
	}

	private pinnedCount(): number {
		return this.missingSelected().length;
	}

	// Height of the pinned group (heading + rows + divider) in front of server
	// row 0. Measured chrome when known, else one row height as an estimate.
	private pinnedBlockHeight(): number {
		const count = this.pinnedCount();
		if (count === 0) return 0;
		const avg = this.rowHeight();
		return count * avg + (this.pinnedChromeHeight > 0 ? this.pinnedChromeHeight : avg);
	}

	private measurePinnedChrome(): void {
		if (!this.pinnedHeaderEl?.isConnected || !this.pinnedDividerEl?.isConnected) return;
		const height = this.pinnedHeaderEl.getBoundingClientRect().height + this.pinnedDividerEl.getBoundingClientRect().height;
		if (height > 0) this.pinnedChromeHeight = height;
	}

	// Organic rows: the incoming OptionsList, without the pinned selection.
	private organicOptionEls(): HTMLElement[] {
		return this.optionEls().filter((optionEl) => optionEl.dataset.pinned !== 'true');
	}

	// Server rows only. The pinned group is not part of the virtual index.
	private serverOptionEls(): HTMLElement[] {
		return this.organicOptionEls();
	}

	// A later server page starts below the pinned group. Its height is in the
	// top spacer, so it is not rendered again in the middle.
	private pinnedForList(): ISapphireDropdownOption[] {
		if (this.isVirtualized() && this.pageStartIndex > 0) return [];
		return this.missingSelected();
	}

	private optionsForList(): ISapphireDropdownOption[] {
		const pinned = this.pinnedForList();
		return pinned.length === 0 ? this.optionsList : [...pinned, ...this.optionsList];
	}

	// Rebuild the overlay only when prepended (missing-from-incoming) items
	// changed; otherwise just refresh aria-selected. Avoids scroll jumps when
	// the parent echoes the same selection back.
	private syncOverlayWithSelection(): void {
		if (this.isVirtualized() && this.pageStartIndex > 0) {
			this.refreshSelectedState();
			return;
		}

		const renderedPrepended = this.optionEls().filter((optionEl) => optionEl.dataset.pinned === 'true');
		const missing = this.missingSelected();
		const samePrepended = renderedPrepended.length === missing.length && renderedPrepended.every((optionEl, index) => optionEl.dataset.value === missing[index].Value);

		if (samePrepended) {
			this.refreshSelectedState();
			return;
		}

		this.renderOptions();
	}

	private optionEls(): HTMLElement[] {
		return Array.from(this.listEl.querySelectorAll<HTMLElement>('.sapphiredropdown-option'));
	}

	private navigableOptions(): ISapphireDropdownOption[] {
		return this.optionsForList().filter((option) => this.isValueVisible(option.Value));
	}

	private isValueVisible(value: string): boolean {
		const optionEl = this.listEl.querySelector<HTMLElement>(`.sapphiredropdown-option[data-value="${CSS.escape(value)}"]`);
		return !!optionEl && !optionEl.hidden;
	}

	private firstNavigableValue(): string | null {
		return this.navigableOptions()[0]?.Value ?? null;
	}

	private lastNavigableValue(): string | null {
		const options = this.navigableOptions();
		return options[options.length - 1]?.Value ?? null;
	}

	parametersChanged(payload: ISapphireDropdown): void {
		if (!this.widgetEl) return;

		// Lock before options render so a cleared list cannot shrink the panel
		// and flip it before the next results arrive.
		if (this.config.SearchServerSide && this.isOpen && (payload.isSearching === true || (this.overlayHeld && payload.isSearching !== false))) {
			this.holdOverlayPlacement();
		}

		let needsLabelRefresh = false;
		let needsHydrate = false;
		let optionsChanged = false;
		let selectedChanged = false;
		const searchLayoutChanged = payload.config ? this.applySearchConfig(payload.config) : false;
		const toggles = payload.config ? this.applyToggleConfig(payload.config) : { refilter: false, rerender: false, relabel: false };
		if (toggles.relabel) needsLabelRefresh = true;
		if (payload.enabled !== undefined && payload.enabled !== this.enabled) {
			this.enabled = payload.enabled;
			this.widgetEl.dataset.enabled = this.enabled ? 'true' : 'false';
			this.triggerEl.tabIndex = this.enabled ? 0 : -1;
			if (!this.enabled) {
				this.close();
			}
			needsLabelRefresh = true;
		}

		if (payload.optionsList && !Helpers.areTheyEqual(payload.optionsList, this.optionsList)) {
			this.optionsList = payload.optionsList;
			optionsChanged = true;
			needsLabelRefresh = true;
			needsHydrate = true;
		}

		if (payload.selectedList && !Helpers.areTheyEqual(payload.selectedList, this.selectedList)) {
			this.selectedList = payload.selectedList;
			this.normalizeSelectedList();
			selectedChanged = true;
			needsLabelRefresh = true;
			needsHydrate = true;
		}

		// Backfill any value-only selected items against the current options before
		// the overlay/trigger/chips re-render.
		if (needsHydrate) {
			this.hydrateSelectedList();
		}

		let scrollToTop = false;
		if (optionsChanged && this.config.SearchServerSide) {
			if (this.freshList) {
				// Search results replace the list. Show them from the top, with
				// any missing selection in front, instead of the previous page.
				this.freshList = false;
				this.pageStartIndex = 0;
				this.requestedStartIndex = null;
				scrollToTop = true;
			} else {
				// Start index is already the requested page. Pin the new rows to it
				// only once they arrive, so the previous page never jumps into view.
				this.pageStartIndex = this.searchStartIndex;
				if (this.requestedStartIndex === this.pageStartIndex) this.requestedStartIndex = null;
			}
		}

		const searchingChanged = payload.isSearching !== undefined && payload.isSearching !== this.isSearching;
		if (searchingChanged) this.isSearching = payload.isSearching;

		if (optionsChanged || searchLayoutChanged || toggles.rerender) {
			this.renderOptions();
			// renderOptions drops the highlighted row; restore it if the panel is open.
			if (this.isOpen && !this.searchEl) {
				this.setActiveValue(this.selectedList[0]?.Value ?? this.firstNavigableValue());
			}
		} else if (selectedChanged) {
			this.syncOverlayWithSelection();
		} else if (toggles.refilter) {
			this.applySearch();
		}

		// Re-evaluate after the page lands. IsSearching hides the list and shows
		// the spinner, including when the list is already virtualized.
		if (searchingChanged || optionsChanged || searchLayoutChanged) this.updateLoadingState();

		if (scrollToTop && this.listEl) {
			this.suppressScroll = true;
			this.listEl.scrollTop = 0;
			this.suppressScroll = false;
		}

		if (this.config.SearchServerSide) this.settleSearchOverlay(optionsChanged, payload);
		if (this.isVirtualized() && !this.isSearching) this.requestPageDebounced();

		let needsValidationRefresh = false;
		if (payload.isValid !== undefined && payload.isValid !== this.isValid) {
			this.isValid = payload.isValid;
			this.widgetEl.dataset.isvalid = this.isValid ? 'true' : 'false';
			needsValidationRefresh = true;
		}

		if (payload.validationMessage !== undefined && payload.validationMessage !== this.validationMessage) {
			this.validationMessage = payload.validationMessage;
			needsValidationRefresh = true;
		}

		if (needsValidationRefresh) {
			this.validationMessageCtrl.update(this.isValid, this.validationMessage);
		}

		if (needsLabelRefresh) {
			this.updateTriggerLabel();
		}
	}

	destroy(): void {
		super.destroy();

		clearTimeout(this.typeaheadTimer);
		if (this.optionTitlesFrame !== null) {
			window.cancelAnimationFrame(this.optionTitlesFrame);
			this.optionTitlesFrame = null;
		}
		this.requestPageDebounced.cancel();
		this.stopPositionWatch();
		this.triggerResizeObserver?.disconnect();
		this.triggerEl?.removeEventListener('click', this.onTriggerClick);
		this.triggerEl?.removeEventListener('keydown', this.onTriggerKeyDown);
		this.listEl?.removeEventListener('mousedown', this.onListMouseDown);
		this.listEl?.removeEventListener('mouseover', this.onListMouseOver);
		this.listEl?.removeEventListener('click', this.onListClick);
		this.listEl?.removeEventListener('scroll', this.onListScroll);
		this.emitSearchDebounced?.cancel();
		this.removeSearch();
		this.removeClear();
		this.removeChips();

		this.clearOverlayHold();
		this.tippyInstance?.destroy();
		this.tippyInstance = null;
		this.validationMessageCtrl.destroy();
	}
}
