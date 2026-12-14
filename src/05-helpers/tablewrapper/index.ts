import { BaseComponent, type BaseComponentInit } from '@core/base';
import Helpers from '@utils/helpers';
import { createLoadingOverlay } from '@utils/loader';
import { clearStickyBand, pinTopFor, setStickyBand, subscribeStickyOffset } from '@utils/sticky-offset';

interface TableWrapperConfigOptions extends BaseComponentInit {
	actions: {
		OnReorder: (rowIds: string) => void;
		OnReorderInput: (rowIds: string, newOrders: string) => void;
		OnRowClick: (rowId: string) => void;
	};
	checkboxColumnMaxWidth: number;
	clickableRows: boolean;
	columnFixedWidths: boolean;
	disableSort: boolean;
	height: number;
	isLoading: boolean;
	isPristine: boolean;
	isStickyHeader: boolean;
	maxHeight: number;
	pageCount: number;
	reorderColumn: number;
	reorderColumnMaxWidth: number;
	reorderImmediately: boolean;
	reorderInputs: boolean;
	reorderableRows: boolean;
}

export default class TableWrapper extends BaseComponent {
	private actions!: TableWrapperConfigOptions['actions'];
	private clickableRows = false;
	private columnFixedWidths = false;
	private configOptions!: TableWrapperConfigOptions;
	private disableSort = false;
	private dragActive = false;
	private dragPointerId: number | null = null;
	private dragRow: HTMLTableRowElement | null = null;
	private dragStartOrder: string[] = [];
	private dragStartY = 0;
	private hasMaxHeight = false;
	private headerResizeObserver?: ResizeObserver;
	private ignoreNextClick = false;
	private isLoading = false;
	private isPristine = true;
	private isStickyHeader = false;
	private loadingEl?: HTMLDivElement;
	private pageCount = 0;
	private pendingEditOrder: HTMLTableRowElement[] = [];
	private pendingTargetByRow = new WeakMap<HTMLTableRowElement, number>();
	private reorderColumn = 1;
	private reorderCommitEl?: HTMLButtonElement;
	private reorderImmediately = true;
	private reorderInputs = true;
	private reorderOriginByRow = new WeakMap<HTMLTableRowElement, number>();
	private reorderValueOnFocus = new WeakMap<HTMLInputElement, string>();
	private reorderPanelEl?: HTMLDivElement;
	private reorderableRows;
	private stickyFrame = 0;
	private stickyListening = false;
	private stickyShellEl?: HTMLDivElement;
	private tableEl!: HTMLTableElement;
	private tableHeaderCloneEl?: HTMLElement;
	private tableHeaderEl?: HTMLElement;
	private unsubscribeStickyOffset?: () => void;

	private static readonly CHECKBOX_COLUMN_CLASS = 'tablewrapper-checkbox-column';
	private static readonly CHECKBOX_SELECTOR = 'input[type="checkbox"]';
	private static readonly HEADER_MIN_WIDTH_VAR = '--tablewrapper-header-min-width';
	private static readonly DEFAULT_REORDER_COLUMN_MAX_WIDTH = 110;
	private static readonly REORDER_COLUMN_CLASS = 'tablewrapper-reorder-column';
	private static readonly SORT_DISABLED_CLASS = 'sort-disabled';
	private static readonly SORT_DISABLED_ATTR = 'tablewrappersortdisabled';
	private static readonly CONTENT_SELECTOR = 'img, svg, picture, video, audio, canvas, iframe, object, embed, input, select, textarea, button, progress, meter, [data-iconname], [role="img"]';
	private static readonly DRAG_THRESHOLD_PX = 2;
	private static readonly EMPTY_COLUMN_CLASS = 'tablewrapper-empty-column';
	// Kill switch: a header cell with this class opts its column out of the
	// automatic rules (empty, checkbox, single item and numeric columns).
	private static readonly IGNORE_RULES_CLASS = 'ignore-component-rules';
	private static readonly INHERITED_WIDTH_ATTR = 'inheritedwidth';
	private static readonly OWN_WIDTH_ATTR = 'ownwidth';
	private static readonly WIDTH_CLASS_PATTERN = /^(?:min-|max-)?width-/;
	private static readonly INTERACTIVE_SELECTOR = 'a, button, input, select, textarea, label, [role="button"], [role="link"], [contenteditable="true"]';
	private static readonly GRIP_CLASS = 'dots-six-vertical';
	private static readonly POSITION_CLASS = 'tablewrapper-reorder-position';
	private static readonly REORDER_CELL_CLASS = 'tablewrapper-reorder-cell';
	private static readonly ROW_SELECTOR = ':scope > tbody > tr';
	private static readonly STASH_CLASS = 'tablewrapper-reorder-stashed';
	private static readonly SINGLE_ITEM_COLUMN_CLASS = 'tablewrapper-single-item-column';
	// An empty data-iconname is not an icon: wrappers such as InputWrapper carry
	// it (data-iconname="") around a field.
	private static readonly SINGLE_ITEM_SELECTOR = 'button, .btn, [role="button"], [data-iconname]:not([data-iconname=""]), svg, img, [role="img"]';
	// A cell with a visible form field never counts as one button or one icon.
	private static readonly FORM_FIELD_SELECTOR = 'input:not([type="hidden"]), select, textarea, [contenteditable="true"], [role="combobox"], [role="textbox"]';
	private static readonly NUMERIC_COLUMN_CLASS = 'tablewrapper-numeric-column';
	// One number: an integer or decimal, with optional sign, thousands
	// separators (`,` `.` `'` or a space) and decimal part (`.` or `,`), and an
	// optional currency symbol or 3-letter code before or after it. Accounting
	// negatives in parentheses count too. E.g. 42, -3.5, 1,234.56, 1 234,56,
	// €12.50, 12,50 €, USD 1,000, (250.00).
	private static readonly NUMBER_PATTERN = (() => {
		const sign = String.raw`[+\-−]?`;
		const currency = String.raw`(?:\p{Sc}|[A-Z]{3})`;
		const digits = String.raw`(?:\d{1,3}(?:[.,'   ]\d{3})+|\d+)(?:[.,]\d+)?|[.,]\d+`;
		const amount = String.raw`${sign}\s*(?:${currency}\s*)?${sign}\s*(?:${digits})(?:\s*${currency})?`;
		return new RegExp(String.raw`^(?:${amount}|\(\s*${amount}\s*\))$`, 'u');
	})();

	private handleRowClick = (event: Event): void => {
		if (this.ignoreNextClick) return;

		const target = event.target as HTMLElement | null;
		if (target?.closest(TableWrapper.INTERACTIVE_SELECTOR)) return;

		const row = event.currentTarget as HTMLElement;
		const rowId = row?.dataset.rowid ?? 'missing rowid';

		this.actions.OnRowClick(rowId);
	};

	private handleCaptureClick = (event: Event): void => {
		if (!this.ignoreNextClick) return;
		this.ignoreNextClick = false;
		event.preventDefault();
		event.stopPropagation();
	};

	private handleTargetKeyDown = (event: KeyboardEvent): void => {
		if (event.key !== 'Enter' && event.key !== 'Escape') return;

		event.preventDefault();
		event.stopPropagation();

		const targetEl = event.currentTarget as HTMLInputElement;
		if (event.key === 'Escape') {
			this.revertTargetPosition(targetEl);
			if (this.isStagedReorder()) this.syncStagedTarget(targetEl);
			return;
		}

		targetEl.blur();
	};

	private handleTargetBlur = (event: FocusEvent): void => {
		const targetEl = event.currentTarget as HTMLInputElement;
		if (this.isStagedReorder()) {
			this.syncStagedTarget(targetEl);
			return;
		}

		this.applyTargetPosition(targetEl);
	};

	private handleTargetInput = (): void => {
		if (!this.isStagedReorder()) return;
		this.updateCommitButton();
	};

	private handleTargetPointerDown = (event: PointerEvent): void => {
		event.stopPropagation();
	};

	private handleTargetFocus = (event: FocusEvent): void => {
		const targetEl = event.currentTarget as HTMLInputElement;
		this.reorderValueOnFocus.set(targetEl, targetEl.value);
		targetEl.select();
	};

	private handlePointerDown = (event: PointerEvent): void => {
		if (!this.reorderableRows || this.isLoading || event.button !== 0) return;
		if ((event.target as HTMLElement | null)?.closest(TableWrapper.INTERACTIVE_SELECTOR)) return;

		const row = this.getBodyRowFromEvent(event);
		if (!row) return;

		const cell = this.getReorderCell(row);
		const target = event.target as Node | null;
		if (!cell || !target || !cell.contains(target) || !this.isRowReorderable(row)) return;

		this.dragRow = row;
		this.dragPointerId = event.pointerId;
		this.dragStartY = event.clientY;
		this.dragActive = false;
		this.dragStartOrder = this.getRowIds();

		document.addEventListener('pointermove', this.handlePointerMove);
		document.addEventListener('pointerup', this.handlePointerUp);
		document.addEventListener('pointercancel', this.handlePointerUp);
	};

	private handlePointerMove = (event: PointerEvent): void => {
		if (event.pointerId !== this.dragPointerId || !this.dragRow) return;

		if (!this.dragActive) {
			if (Math.abs(event.clientY - this.dragStartY) < TableWrapper.DRAG_THRESHOLD_PX) return;
			this.dragActive = true;
			this.dragRow.classList.add('is-dragging');
			document.body.style.cursor = 'grabbing';
			document.body.style.userSelect = 'none';
		}

		event.preventDefault();
		this.reorderToPointer(event.clientY);
		this.updateReorderPositions();
	};

	private handlePointerUp = (event: PointerEvent): void => {
		if (event.pointerId !== this.dragPointerId) return;
		this.finishPointerDrag();
	};

	constructor(configOptions: TableWrapperConfigOptions) {
		super(configOptions);

		if (!this.widgetEl) {
			console.warn('TableWrapper: root element not found for runtimeId', configOptions.runtimeId);
			return;
		}

		this.configOptions = configOptions;

		this.actions = this.configOptions.actions;
		this.clickableRows = this.configOptions.clickableRows;
		this.columnFixedWidths = Boolean(this.configOptions.columnFixedWidths);
		this.disableSort = Boolean(this.configOptions.disableSort);
		this.isLoading = this.configOptions.isLoading;
		this.isPristine = this.configOptions.isPristine;
		this.isStickyHeader = this.configOptions.isStickyHeader && !this.configOptions.maxHeight;
		this.pageCount = this.configOptions.pageCount;
		this.reorderColumn = this.resolveReorderColumn(this.configOptions.reorderColumn);
		this.reorderImmediately = this.configOptions.reorderImmediately;
		this.reorderInputs = this.resolveReorderInputs(this.configOptions.reorderInputs);
		this.reorderableRows = this.configOptions.reorderableRows;

		this.applyColumnMaxWidths();

		this.tableEl = this.widgetEl.querySelector<HTMLTableElement>('table')!;
		this.bindTableElements();
		this.applyDisableSort();

		this.reflectStateAttributes();
		this.reflectPageCount();
		this.updateLoadingState();

		this.setWidgetRect();

		this.observeLayoutResize(this.handleLayoutResize);

		if (this.isStickyHeader) {
			this.enableStickyHeader();
		}

		this.augmentRows();

		this.handleClickableRows();

		this.handleReorderableRows();

		this.tableEl.addEventListener('pointerdown', this.handlePointerDown);
		this.tableEl.addEventListener('click', this.handleCaptureClick, true);
	}

	augmentRows(): void {
		setTimeout(() => {
			this.getBodyRows().forEach((row) => {
				const firstTdWithRowId = row.querySelector<HTMLTableCellElement>('td[data-rowid]');
				if (firstTdWithRowId) {
					row.dataset.rowid = firstTdWithRowId.dataset.rowid;
				} else {
					row.dataset.rowid = '';
				}

				const explicitOrder = this.getExplicitRowOrder(row);
				if (explicitOrder === null) {
					delete row.dataset.roworder;
				} else {
					row.dataset.roworder = explicitOrder;
				}
			});
			this.applyColumnWidths();
			this.syncReorderUi();
			this.hideEmptyColumns();
			this.markCheckboxColumns();
			this.markSingleItemColumns();
			this.markNumericColumns();
			this.markReorderHeaderCell();
			this.scheduleStickyUpdate();
		}, 0);
	}

	handleClickableRows(): void {
		setTimeout(() => {
			this.tableEl.querySelectorAll<HTMLElement>('tbody .table-row').forEach((row) => {
				if (this.clickableRows) {
					if (!row.classList.contains('is-clickable')) {
						row.classList.add('is-clickable');
						row.addEventListener('click', this.handleRowClick);
					}
				} else if (row.classList.contains('is-clickable')) {
					row.classList.remove('is-clickable');
					row.removeEventListener('click', this.handleRowClick);
				}
			});
		}, 0);
	}

	handleReorderableRows(): void {
		this.widgetEl.dataset.reorderablerows = this.reorderableRows ? 'true' : 'false';
		this.widgetEl.dataset.reorderinputs = this.reorderInputs ? 'true' : 'false';
		this.widgetEl.dataset.reorderondrop = this.reorderImmediately ? 'true' : 'false';
		this.syncReorderUi();
		this.markReorderHeaderCell();
	}

	private bindTableElements(): void {
		this.tableEl = this.widgetEl.querySelector<HTMLTableElement>('table') ?? this.tableEl;
		const thead = this.tableEl?.querySelector<HTMLTableSectionElement>('thead');
		this.tableHeaderEl = thead?.querySelector<HTMLElement>('.table-header:not(.table-header-clone)') ?? undefined;
	}

	private enableStickyHeader(): void {
		this.bindStickyListeners();
		this.refreshStickyHeader();
	}

	private disableStickyHeader(): void {
		this.stickyListening = false;
		document.removeEventListener('scroll', this.scheduleStickyUpdate, true);
		window.removeEventListener('resize', this.scheduleStickyUpdate);
		this.widgetEl?.removeEventListener('scroll', this.onWrapperScroll);
		this.unsubscribeStickyOffset?.();
		this.unsubscribeStickyOffset = undefined;
		this.headerResizeObserver?.disconnect();
		this.headerResizeObserver = undefined;
		cancelAnimationFrame(this.stickyFrame);
		this.stickyFrame = 0;
		this.releaseStickyHeader();
		this.stickyShellEl?.remove();
		this.stickyShellEl = undefined;
		this.tableHeaderCloneEl = undefined;
	}

	private bindStickyListeners(): void {
		if (this.stickyListening) {
			return;
		}

		this.stickyListening = true;
		document.addEventListener('scroll', this.scheduleStickyUpdate, { capture: true, passive: true });
		window.addEventListener('resize', this.scheduleStickyUpdate, { passive: true });
		this.widgetEl.addEventListener('scroll', this.onWrapperScroll, { passive: true });
		this.unsubscribeStickyOffset = subscribeStickyOffset(this.scheduleStickyUpdate);
		this.headerResizeObserver = new ResizeObserver(() => this.scheduleStickyUpdate());
		this.headerResizeObserver.observe(this.widgetEl);
	}

	private refreshStickyHeader(): void {
		if (!this.isStickyHeader) {
			return;
		}

		this.bindTableElements();
		this.rebuildHeaderClone();
		if (this.tableHeaderEl) {
			this.headerResizeObserver?.observe(this.tableHeaderEl);
		}
		this.scheduleStickyUpdate();
	}

	private rebuildHeaderClone(): void {
		const wasFixed = this.stickyShellEl?.dataset.isfixed === 'true';
		const top = this.stickyShellEl?.style.top ?? '';
		const left = this.stickyShellEl?.style.left ?? '';
		const width = this.stickyShellEl?.style.width ?? '';
		const height = this.stickyShellEl?.style.height ?? '';

		this.stickyShellEl?.remove();
		this.stickyShellEl = undefined;
		this.tableHeaderCloneEl = undefined;

		if (!this.tableHeaderEl || !this.tableEl) {
			return;
		}

		const shell = document.createElement('div');
		shell.className = 'tablewrapper-sticky-header';
		shell.setAttribute('aria-hidden', 'true');
		if (this.widgetEl.dataset.density) {
			shell.dataset.density = this.widgetEl.dataset.density;
		}

		const table = document.createElement('table');
		table.className = this.tableEl.className;
		const thead = document.createElement('thead');
		const clone = this.tableHeaderEl.cloneNode(true) as HTMLElement;
		clone.classList.add('table-header-clone');
		clone.querySelectorAll<HTMLElement>('.sortable-icon').forEach((icon) => {
			icon.style.opacity = '0';
		});
		thead.appendChild(clone);
		table.appendChild(thead);
		shell.appendChild(table);

		if (wasFixed) {
			shell.dataset.isfixed = 'true';
			shell.style.top = top;
			shell.style.left = left;
			shell.style.width = width;
			shell.style.height = height;
		}

		document.body.appendChild(shell);
		this.stickyShellEl = shell;
		this.tableHeaderCloneEl = clone;
	}

	private scheduleStickyUpdate = (): void => {
		if (!this.isStickyHeader || !this.stickyListening || this.stickyFrame) {
			return;
		}

		this.stickyFrame = requestAnimationFrame(() => {
			this.stickyFrame = 0;
			this.updateStickyHeader();
		});
	};

	private updateStickyHeader = (): void => {
		if (!this.isStickyHeader || !this.tableEl || !this.tableHeaderEl || !this.stickyShellEl || !this.tableHeaderCloneEl) {
			return;
		}

		const pinTop = pinTopFor(this.widgetEl);
		const tableRect = this.tableEl.getBoundingClientRect();
		const headerHeight = this.tableHeaderEl.getBoundingClientRect().height;
		const shouldPin = headerHeight > 0 && tableRect.top < pinTop && tableRect.bottom > pinTop + headerHeight;

		this.stickyShellEl.dataset.isfixed = shouldPin ? 'true' : 'false';

		if (!shouldPin) {
			this.clearCloneWidths();
			clearStickyBand(this.runtimeId);
			return;
		}

		const rect = this.widgetEl.getBoundingClientRect();
		const scrollbar = rect.width - this.widgetEl.clientWidth;
		const left = getComputedStyle(this.widgetEl).direction === 'rtl' ? rect.left + scrollbar : rect.left;
		const innerTable = this.stickyShellEl.querySelector<HTMLTableElement>('table');

		this.stickyShellEl.style.top = `${pinTop}px`;
		this.stickyShellEl.style.left = `${left}px`;
		this.stickyShellEl.style.width = `${this.widgetEl.clientWidth}px`;
		this.stickyShellEl.style.height = `${headerHeight}px`;
		if (innerTable) {
			innerTable.style.width = `${this.tableEl.scrollWidth}px`;
		}
		this.copyHeaderWidths();
		this.onWrapperScroll();
		setStickyBand(this.runtimeId, this.widgetEl, Math.round(headerHeight));
	};

	private releaseStickyHeader(): void {
		clearStickyBand(this.runtimeId);
		this.clearCloneWidths();
		if (!this.stickyShellEl) {
			return;
		}

		this.stickyShellEl.dataset.isfixed = 'false';
		this.stickyShellEl.style.top = '';
		this.stickyShellEl.style.left = '';
		this.stickyShellEl.style.width = '';
		this.stickyShellEl.style.height = '';
	}

	private copyHeaderWidths(): void {
		if (!this.tableHeaderEl || !this.tableHeaderCloneEl) {
			return;
		}

		const source = this.tableHeaderEl.querySelectorAll<HTMLTableCellElement>('th');
		const target = this.tableHeaderCloneEl.querySelectorAll<HTMLTableCellElement>('th');
		const count = Math.min(source.length, target.length);

		for (let i = 0; i < count; i++) {
			const width = source[i].getBoundingClientRect().width;
			target[i].style.width = `${width}px`;
			target[i].style.minWidth = `${width}px`;
			target[i].style.maxWidth = `${width}px`;
		}
	}

	private clearCloneWidths(): void {
		this.tableHeaderCloneEl?.querySelectorAll<HTMLTableCellElement>('th').forEach((cell) => {
			cell.style.width = '';
			cell.style.minWidth = '';
			cell.style.maxWidth = '';
		});
	}

	private onWrapperScroll = (): void => {
		if (!this.stickyShellEl) {
			return;
		}

		this.stickyShellEl.scrollLeft = this.widgetEl.scrollLeft;
	};

	setWidgetRect(): void {
		if (this.configOptions.height) {
			this.widgetEl.style.setProperty('--tablewrapper-height', `${this.configOptions.height}px`);
		}

		if (this.configOptions.maxHeight) {
			this.hasMaxHeight = true;
			this.widgetEl.style.setProperty('--tablewrapper-max-height', `${this.configOptions.maxHeight}px`);
		} else {
			this.hasMaxHeight = false;
		}

		this.widgetEl.dataset.hasmaxheight = this.hasMaxHeight ? 'true' : 'false';

		this.widgetEl.style.setProperty('--tablewrapper-top', `${this.widgetEl.offsetTop}px`);
		this.widgetEl.style.setProperty('--tablewrapper-width', `${this.widgetEl.clientWidth}px`);
	}

	private reflectStateAttributes(): void {
		this.widgetEl.dataset.isloading = this.isLoading ? 'true' : 'false';
		this.widgetEl.dataset.ispristine = this.isPristine ? 'true' : 'false';
		this.widgetEl.dataset.isstickyheader = this.isStickyHeader ? 'true' : 'false';
		this.widgetEl.dataset.columnfixedwidths = this.columnFixedWidths ? 'true' : 'false';
	}

	// The header sets the rule: each body cell gets the width-* classes of the
	// header cell in its column, replacing its own. Where there is no header, or
	// the header cell has no width class, the cell's own width classes apply.
	// Changes are recorded on the cell so they can be undone when the rule changes.
	private applyColumnWidths(): void {
		const headerCells = this.tableHeaderEl ? Array.from(this.tableHeaderEl.querySelectorAll<HTMLTableCellElement>(':scope > th, :scope > td')) : [];
		const columnClasses: string[][] = [];
		headerCells.forEach((cell) => {
			const classes = this.columnFixedWidths ? this.getOwnWidthClasses(cell) : [];
			for (let span = 0; span < Math.max(cell.colSpan, 1); span++) {
				columnClasses.push(classes);
			}
		});

		this.getBodyRows().forEach((row) => {
			let column = 0;
			Array.from(row.cells).forEach((cell) => {
				// A cell spanning several columns only inherits when every spanned column agrees.
				const span = Math.max(cell.colSpan, 1);
				const first = columnClasses[column] ?? [];
				const agrees = columnClasses.slice(column, column + span).every((classes) => classes.join(' ') === first.join(' '));
				column += span;
				this.setInheritedWidthClasses(cell, agrees ? first : []);
			});
		});
	}

	// Hides a column when its header cell and every body cell in it are empty.
	// A column with a title stays visible even with no data. With no body rows
	// nothing is hidden, so the header stays visible next to the empty state.
	private hideEmptyColumns(): void {
		const rows = this.getBodyRows();
		const filled: boolean[] = [];
		const layout = rows.map((row) => this.getCellColumns(row));
		const headerCells = this.tableHeaderEl ? this.getCellColumns(this.tableHeaderEl) : [];
		[headerCells, ...layout].forEach((cells) =>
			cells.forEach(({ cell, columns }) => {
				if (this.cellHasContent(cell)) columns.forEach((column) => (filled[column] = true));
			}),
		);

		const ignored = this.getIgnoredColumns();
		const isEmpty = (columns: number[]) => rows.length > 0 && columns.every((column) => !filled[column] && !ignored[column]);
		layout.forEach((cells) => cells.forEach(({ cell, columns }) => cell.classList.toggle(TableWrapper.EMPTY_COLUMN_CLASS, isEmpty(columns))));

		[this.tableHeaderEl, this.tableHeaderCloneEl].forEach((header) => {
			if (!header) return;
			this.getCellColumns(header).forEach(({ cell, columns }) => cell.classList.toggle(TableWrapper.EMPTY_COLUMN_CLASS, isEmpty(columns)));
		});
	}

	// Marks a column whose body cells hold only a checkbox, so CSS can cap its
	// width. Body cells decide: each one is either empty or holds only a
	// checkbox, and at least one has a checkbox. The header cell follows.
	private markCheckboxColumns(): void {
		const layout = this.getBodyRows().map((row) => this.getCellColumns(row));
		const hasCheckbox: boolean[] = [];
		const disqualified: boolean[] = [];
		layout.forEach((cells) =>
			cells.forEach(({ cell, columns }) => {
				const kind = this.getCheckboxCellKind(cell);
				columns.forEach((column) => {
					if (columns.length > 1 || kind === 'other') disqualified[column] = true;
					else if (kind === 'checkbox') hasCheckbox[column] = true;
				});
			}),
		);

		const ignored = this.getIgnoredColumns();
		const isCheckboxColumn = (columns: number[]) => columns.length === 1 && hasCheckbox[columns[0]] === true && !disqualified[columns[0]] && !ignored[columns[0]];
		const headers = [this.tableHeaderEl, this.tableHeaderCloneEl].filter((header): header is HTMLElement => Boolean(header));
		const allRows = [...layout, ...headers.map((header) => this.getCellColumns(header))];
		allRows.forEach((cells) => cells.forEach(({ cell, columns }) => cell.classList.toggle(TableWrapper.CHECKBOX_COLUMN_CLASS, isCheckboxColumn(columns))));

		// The cap must not be narrower than the header's longest word, or the
		// header text spills into the next column. Measured on the real header.
		const headerMinWidths: number[] = [];
		if (this.tableHeaderEl) {
			this.getCellColumns(this.tableHeaderEl).forEach(({ cell, columns }) => {
				if (isCheckboxColumn(columns)) headerMinWidths[columns[0]] = this.measureHeaderMinWidth(cell);
			});
		}
		allRows.forEach((cells) =>
			cells.forEach(({ cell, columns }) => {
				const width = isCheckboxColumn(columns) ? headerMinWidths[columns[0]] : undefined;
				if (width) cell.style.setProperty(TableWrapper.HEADER_MIN_WIDTH_VAR, `${width}px`);
				else cell.style.removeProperty(TableWrapper.HEADER_MIN_WIDTH_VAR);
			}),
		);
	}

	// Narrowest width the header cell can take without breaking inside a word:
	// the min-content width of its content plus horizontal padding and borders.
	// The content is cloned into a hidden, out-of-flow box inside the cell, so it
	// keeps the cell's font, and removed right after. 0 when nothing renders.
	private measureHeaderMinWidth(cell: HTMLTableCellElement): number {
		if (!cell.textContent?.trim()) return 0;

		const probe = document.createElement('div');
		probe.setAttribute('aria-hidden', 'true');
		probe.style.cssText = 'position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;width:min-content;white-space:normal;word-break:normal;overflow-wrap:normal;padding:0;margin:0;border:0;';
		cell.childNodes.forEach((node) => probe.appendChild(node.cloneNode(true)));
		probe.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
		cell.appendChild(probe);
		const contentWidth = probe.getBoundingClientRect().width;
		probe.remove();
		if (!contentWidth) return 0;

		return Math.ceil(contentWidth + this.getHorizontalBox(cell));
	}

	// 'checkbox' when the cell holds checkboxes and nothing else visible,
	// 'empty' when it holds nothing, 'other' for any other content.
	private getCheckboxCellKind(cell: HTMLTableCellElement): 'checkbox' | 'empty' | 'other' {
		if (cell.classList.contains(TableWrapper.REORDER_CELL_CLASS)) return 'other';
		if (cell.textContent?.trim()) return 'other';

		const content = Array.from(cell.querySelectorAll(TableWrapper.CONTENT_SELECTOR));
		if (content.length === 0) return 'empty';
		return content.every((el) => el.matches(TableWrapper.CHECKBOX_SELECTOR)) ? 'checkbox' : 'other';
	}

	// Marks a column whose body cells each hold one button or one icon, or
	// nothing, so CSS can center it and cap its width like a checkbox column.
	// At least one body cell must hold the item.
	// Hidden content (e.g. an icon with display:none) counts as nothing. The
	// header cell follows. Checkbox and reorder columns are left to their rules.
	private markSingleItemColumns(): void {
		const layout = this.getBodyRows().map((row) => this.getCellColumns(row));
		const hasItem: boolean[] = [];
		const disqualified: boolean[] = [];
		layout.forEach((cells) =>
			cells.forEach(({ cell, columns }) => {
				const kind = this.getSingleItemCellKind(cell);
				columns.forEach((column) => {
					if (columns.length > 1 || kind === 'other') disqualified[column] = true;
					else if (kind === 'item') hasItem[column] = true;
				});
			}),
		);

		const ignored = this.getIgnoredColumns();
		const isSingleItemColumn = (columns: number[]) => columns.length === 1 && hasItem[columns[0]] === true && !disqualified[columns[0]] && !ignored[columns[0]];
		const headers = [this.tableHeaderEl, this.tableHeaderCloneEl].filter((header): header is HTMLElement => Boolean(header));
		const allRows = [...layout, ...headers.map((header) => this.getCellColumns(header))];
		allRows.forEach((cells) => cells.forEach(({ cell, columns }) => cell.classList.toggle(TableWrapper.SINGLE_ITEM_COLUMN_CLASS, isSingleItemColumn(columns))));

		// Like the checkbox cap, the cap must not be narrower than the header's
		// longest word. Nor narrower than the widest item, so a button with a long
		// label is not cut.
		const minWidths: number[] = [];
		const widen = (column: number, width: number) => (minWidths[column] = Math.max(minWidths[column] ?? 0, width));
		if (this.tableHeaderEl) {
			this.getCellColumns(this.tableHeaderEl).forEach(({ cell, columns }) => {
				if (isSingleItemColumn(columns)) widen(columns[0], this.measureHeaderMinWidth(cell));
			});
		}
		layout.forEach((cells) =>
			cells.forEach(({ cell, columns }) => {
				if (isSingleItemColumn(columns)) widen(columns[0], this.measureSingleItemWidth(cell));
			}),
		);
		// Checkbox cells keep the value markCheckboxColumns set on them.
		allRows.forEach((cells) =>
			cells.forEach(({ cell, columns }) => {
				if (cell.classList.contains(TableWrapper.CHECKBOX_COLUMN_CLASS)) return;
				const width = isSingleItemColumn(columns) ? minWidths[columns[0]] : undefined;
				if (width) cell.style.setProperty(TableWrapper.HEADER_MIN_WIDTH_VAR, `${width}px`);
				else cell.style.removeProperty(TableWrapper.HEADER_MIN_WIDTH_VAR);
			}),
		);
	}

	// Width of the cell's visible item plus horizontal padding and borders.
	// 0 when nothing renders (e.g. the table is in a hidden tab).
	private measureSingleItemWidth(cell: HTMLTableCellElement): number {
		const items = Array.from(cell.querySelectorAll<Element>(TableWrapper.SINGLE_ITEM_SELECTOR)).filter((el) => {
			const outer = el.parentElement?.closest(TableWrapper.SINGLE_ITEM_SELECTOR);
			return !(outer && cell.contains(outer));
		});
		const itemWidth = Math.max(0, ...items.map((el) => el.getBoundingClientRect().width));
		return itemWidth ? Math.ceil(itemWidth + this.getHorizontalBox(cell)) : 0;
	}

	// Horizontal padding plus borders of a cell, in pixels.
	private getHorizontalBox(cell: HTMLTableCellElement): number {
		const style = getComputedStyle(cell);
		return ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((sum, prop) => sum + (parseFloat(style[prop as keyof CSSStyleDeclaration] as string) || 0), 0);
	}

	// 'item' when the cell's only visible content is one button or one icon
	// (whatever is inside that button, label included), 'empty' when nothing in
	// it is visible, 'other' for anything else.
	private getSingleItemCellKind(cell: HTMLTableCellElement): 'item' | 'empty' | 'other' {
		if (cell.classList.contains(TableWrapper.REORDER_CELL_CLASS)) return 'other';

		const isShown = this.createVisibilityCheck(cell);
		if (Array.from(cell.querySelectorAll(TableWrapper.FORM_FIELD_SELECTOR)).some(isShown)) return 'other';

		const items = Array.from(cell.querySelectorAll<Element>(TableWrapper.SINGLE_ITEM_SELECTOR)).filter((el) => {
			const outer = el.parentElement?.closest(TableWrapper.SINGLE_ITEM_SELECTOR);
			return !(outer && cell.contains(outer)) && isShown(el);
		});
		const insideItem = (node: Node) => items.some((item) => item.contains(node));

		const otherContent = Array.from(cell.querySelectorAll(TableWrapper.CONTENT_SELECTOR)).some((el) => !insideItem(el) && !el.matches(TableWrapper.SINGLE_ITEM_SELECTOR) && isShown(el));
		if (otherContent) return 'other';

		const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			if (node.textContent?.trim() && !insideItem(node) && node.parentElement && isShown(node.parentElement)) return 'other';
		}

		if (items.length === 0) return 'empty';
		return items.length === 1 ? 'item' : 'other';
	}

	// Marks a column whose body cells each hold only a number, or nothing, so CSS
	// can right-align it. At least one body cell must hold a number. Integers,
	// decimals and currency amounts count. The header cell follows.
	private markNumericColumns(): void {
		const layout = this.getBodyRows().map((row) => this.getCellColumns(row));
		const hasNumber: boolean[] = [];
		const disqualified: boolean[] = [];
		layout.forEach((cells) =>
			cells.forEach(({ cell, columns }) => {
				const kind = this.getNumericCellKind(cell);
				columns.forEach((column) => {
					if (columns.length > 1 || kind === 'other') disqualified[column] = true;
					else if (kind === 'number') hasNumber[column] = true;
				});
			}),
		);

		const ignored = this.getIgnoredColumns();
		const isNumericColumn = (columns: number[]) => columns.length === 1 && hasNumber[columns[0]] === true && !disqualified[columns[0]] && !ignored[columns[0]];
		const headers = [this.tableHeaderEl, this.tableHeaderCloneEl].filter((header): header is HTMLElement => Boolean(header));
		[...layout, ...headers.map((header) => this.getCellColumns(header))].forEach((cells) =>
			cells.forEach(({ cell, columns }) => cell.classList.toggle(TableWrapper.NUMERIC_COLUMN_CLASS, isNumericColumn(columns))),
		);
	}

	// 'number' when the cell's visible text is one number (see NUMBER_PATTERN)
	// and it holds no icon, image or control, 'empty' when nothing in it is
	// visible, 'other' for anything else.
	private getNumericCellKind(cell: HTMLTableCellElement): 'number' | 'empty' | 'other' {
		if (cell.classList.contains(TableWrapper.REORDER_CELL_CLASS)) return 'other';

		const isShown = this.createVisibilityCheck(cell);
		if (Array.from(cell.querySelectorAll(TableWrapper.CONTENT_SELECTOR)).some(isShown)) return 'other';

		let text = '';
		const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			if (node.parentElement && isShown(node.parentElement)) text += node.textContent ?? '';
		}
		text = text.trim();
		if (!text) return 'empty';
		return TableWrapper.NUMBER_PATTERN.test(text) ? 'number' : 'other';
	}

	// Whether an element inside the cell renders. When the table itself is not
	// rendered (e.g. in a hidden tab), layout says nothing, so only the
	// `hidden` attribute and the platform's `.hidden` class are trusted.
	private createVisibilityCheck(cell: HTMLTableCellElement): (el: Element) => boolean {
		if (cell.getClientRects().length > 0) return (el) => el.getClientRects().length > 0;
		return (el) => {
			const hidden = el.closest('[hidden], .hidden');
			return !hidden || !cell.contains(hidden);
		};
	}

	// Adds `sort-disabled` to every header cell while DisableSort is on, and
	// takes it off again when it goes off. Cells that already had the class
	// (set by the developer on one column) are left alone: only cells this
	// helper marked are cleared.
	private applyDisableSort(): void {
		[this.tableHeaderEl, this.tableHeaderCloneEl].forEach((header) => {
			if (!header) return;
			header.querySelectorAll<HTMLTableCellElement>(':scope > th, :scope > td').forEach((cell) => {
				const markedByHelper = cell.dataset[TableWrapper.SORT_DISABLED_ATTR] === 'true';
				if (this.disableSort) {
					if (!cell.classList.contains(TableWrapper.SORT_DISABLED_CLASS)) {
						cell.classList.add(TableWrapper.SORT_DISABLED_CLASS);
						cell.dataset[TableWrapper.SORT_DISABLED_ATTR] = 'true';
					}
				} else if (markedByHelper) {
					cell.classList.remove(TableWrapper.SORT_DISABLED_CLASS);
					delete cell.dataset[TableWrapper.SORT_DISABLED_ATTR];
				}
			});
		});
	}

	// Gives the header cell above the reorder column the same width cap as the
	// reorder cells. Counts cells the same way as getReorderCell.
	private markReorderHeaderCell(): void {
		[this.tableHeaderEl, this.tableHeaderCloneEl].forEach((header) => {
			if (!header) return;
			const cells = Array.from(header.children).filter((cell): cell is HTMLTableCellElement => cell instanceof HTMLTableCellElement);
			cells.forEach((cell, index) => cell.classList.toggle(TableWrapper.REORDER_COLUMN_CLASS, Boolean(this.reorderableRows) && index === this.reorderColumn - 1));
		});
	}

	// Publishes the width caps as CSS variables. Missing, zero or negative
	// values fall back to the defaults. The checkbox cap is only set when given:
	// its default depends on density, so CSS supplies it.
	private applyColumnMaxWidths(): void {
		const isSet = (value: number | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
		const { checkboxColumnMaxWidth, reorderColumnMaxWidth } = this.configOptions;
		if (isSet(checkboxColumnMaxWidth)) this.widgetEl.style.setProperty('--tablewrapper-checkbox-column-max-width', `${checkboxColumnMaxWidth}px`);
		else this.widgetEl.style.removeProperty('--tablewrapper-checkbox-column-max-width');
		const reorder = isSet(reorderColumnMaxWidth) ? reorderColumnMaxWidth : TableWrapper.DEFAULT_REORDER_COLUMN_MAX_WIDTH;
		this.widgetEl.style.setProperty('--tablewrapper-reorder-column-max-width', `${reorder}px`);
	}

	// Columns whose header cell has the kill-switch class, following colspan.
	private getIgnoredColumns(): boolean[] {
		const ignored: boolean[] = [];
		if (!this.tableHeaderEl) return ignored;
		this.getCellColumns(this.tableHeaderEl).forEach(({ cell, columns }) => {
			if (cell.classList.contains(TableWrapper.IGNORE_RULES_CLASS)) columns.forEach((column) => (ignored[column] = true));
		});
		return ignored;
	}

	// Maps each cell of a row to the column indexes it covers, following colspan.
	private getCellColumns(row: HTMLElement): { cell: HTMLTableCellElement; columns: number[] }[] {
		let column = 0;
		return Array.from(row.children)
			.filter((cell): cell is HTMLTableCellElement => cell instanceof HTMLTableCellElement)
			.map((cell) => {
				const span = Math.max(cell.colSpan, 1);
				const columns = Array.from({ length: span }, (_, i) => column + i);
				column += span;
				return { cell, columns };
			});
	}

	// A cell has content when it shows text or holds a media, icon or form element.
	// Empty wrappers left by the platform (spans, containers, &nbsp;) do not count.
	private cellHasContent(cell: HTMLTableCellElement): boolean {
		if (cell.classList.contains(TableWrapper.REORDER_CELL_CLASS)) return true;
		if (cell.textContent?.trim()) return true;
		return cell.querySelector(TableWrapper.CONTENT_SELECTOR) !== null;
	}

	private getOwnWidthClasses(cell: HTMLElement): string[] {
		return Array.from(cell.classList).filter((name) => TableWrapper.WIDTH_CLASS_PATTERN.test(name));
	}

	// Puts the header's width classes on the cell and takes off any width class
	// of the cell's own that the header does not have. With no header rule
	// (empty `classes`), the cell keeps its own width classes.
	private setInheritedWidthClasses(cell: HTMLTableCellElement, classes: string[]): void {
		this.restoreOwnWidthClasses(cell);
		if (!classes.length) return;

		const removed = this.getOwnWidthClasses(cell).filter((name) => !classes.includes(name));
		const added = classes.filter((name) => !cell.classList.contains(name));
		cell.classList.remove(...removed);
		cell.classList.add(...added);

		if (added.length) cell.dataset[TableWrapper.INHERITED_WIDTH_ATTR] = added.join(' ');
		if (removed.length) cell.dataset[TableWrapper.OWN_WIDTH_ATTR] = removed.join(' ');
	}

	// Undoes what setInheritedWidthClasses did, so the cell is back to its own classes.
	private restoreOwnWidthClasses(cell: HTMLTableCellElement): void {
		const added = cell.dataset[TableWrapper.INHERITED_WIDTH_ATTR]?.split(' ').filter(Boolean) ?? [];
		const removed = cell.dataset[TableWrapper.OWN_WIDTH_ATTR]?.split(' ').filter(Boolean) ?? [];
		cell.classList.remove(...added);
		cell.classList.add(...removed);
		delete cell.dataset[TableWrapper.INHERITED_WIDTH_ATTR];
		delete cell.dataset[TableWrapper.OWN_WIDTH_ATTR];
	}

	private handleLayoutResize = (_entries: ResizeObserverEntry[]): void => {
		this.setWidgetRect();
		this.scheduleStickyUpdate();
	};

	parametersChanged(payload: TableWrapperConfigOptions): void {
		if (!this.widgetEl) return;

		if (payload.height !== undefined) {
			this.configOptions.height = payload.height;
		}
		if (payload.maxHeight !== undefined) {
			this.configOptions.maxHeight = payload.maxHeight;
		}
		if (payload.isStickyHeader !== undefined) {
			this.configOptions.isStickyHeader = payload.isStickyHeader;
		}
		if (payload.height !== undefined || payload.maxHeight !== undefined) {
			this.setWidgetRect();
		}
		if (payload.checkboxColumnMaxWidth !== undefined || payload.reorderColumnMaxWidth !== undefined) {
			if (payload.checkboxColumnMaxWidth !== undefined) this.configOptions.checkboxColumnMaxWidth = payload.checkboxColumnMaxWidth;
			if (payload.reorderColumnMaxWidth !== undefined) this.configOptions.reorderColumnMaxWidth = payload.reorderColumnMaxWidth;
			this.applyColumnMaxWidths();
		}

		const nextSticky = Boolean(this.configOptions.isStickyHeader) && !this.configOptions.maxHeight;
		if (nextSticky !== this.isStickyHeader) {
			this.isStickyHeader = nextSticky;
			this.reflectStateAttributes();
			if (nextSticky) {
				this.enableStickyHeader();
			} else {
				this.disableStickyHeader();
			}
		}

		if (payload.disableSort !== undefined) {
			this.disableSort = Boolean(payload.disableSort);
		}

		this.bindTableElements();
		this.applyDisableSort();
		this.augmentRows();
		this.refreshStickyHeader();

		if (payload.columnFixedWidths !== undefined && Boolean(payload.columnFixedWidths) !== this.columnFixedWidths) {
			this.columnFixedWidths = Boolean(payload.columnFixedWidths);
			this.reflectStateAttributes();
		}

		if (payload.clickableRows !== undefined && payload.clickableRows !== this.clickableRows) {
			this.clickableRows = payload.clickableRows;
			this.handleClickableRows();
		}

		if (payload.reorderableRows !== undefined && payload.reorderableRows !== this.reorderableRows) {
			this.reorderableRows = payload.reorderableRows;
			this.handleReorderableRows();
		}

		if (payload.reorderImmediately !== undefined && payload.reorderImmediately !== this.reorderImmediately) {
			this.reorderImmediately = payload.reorderImmediately;
			this.handleReorderableRows();
		}

		if (payload.reorderInputs !== undefined && payload.reorderInputs !== this.reorderInputs) {
			this.reorderInputs = payload.reorderInputs;
			if (!this.reorderInputs) this.clearPendingTargets();
			this.handleReorderableRows();
		}

		if (payload.reorderColumn !== undefined) {
			const nextColumn = this.resolveReorderColumn(payload.reorderColumn);
			if (nextColumn !== this.reorderColumn) {
				this.reorderColumn = nextColumn;
				this.syncReorderUi();
				this.markReorderHeaderCell();
			}
		}

		if (payload.isLoading !== undefined && payload.isLoading !== this.isLoading) {
			this.isPristine = false;
			this.isLoading = payload.isLoading;
			this.reflectStateAttributes();
			this.updateLoadingState();
			if (!payload.isLoading) {
				this.reflectPageCount();
			}
			this.handleClickableRows();
			this.updateCommitButton();
		}

		if (payload.pageCount !== undefined && payload.pageCount !== this.pageCount) {
			this.isPristine = false;
			this.pageCount = payload.pageCount;
			this.reflectPageCount();
			this.handleClickableRows();
		}

		if (payload.isPristine !== undefined && payload.isPristine !== this.isPristine) {
			this.isPristine = payload.isPristine;
			this.reflectStateAttributes();
			this.reflectPageCount();
			this.handleClickableRows();
		}
	}

	// Floats a centered spinner over the whole wrapper while loading, and tears
	// it down when loading ends. The wrapper is already `position: relative`.
	private updateLoadingState(): void {
		if (this.isLoading) {
			if (!this.loadingEl) {
				this.loadingEl = createLoadingOverlay();
				this.widgetEl.appendChild(this.loadingEl);
			}
			return;
		}

		this.loadingEl?.remove();
		this.loadingEl = undefined;
	}

	private reflectPageCount(): void {
		if (this.pageCount === 0 && !this.isPristine) {
			this.widgetEl.dataset.norecords = 'true';
		} else {
			this.widgetEl.dataset.norecords = 'false';
		}
	}

	destroy() {
		this.finishPointerDrag();
		this.removeReorderUi();
		this.disableStickyHeader();
		this.tableEl?.removeEventListener('pointerdown', this.handlePointerDown);
		this.tableEl?.removeEventListener('click', this.handleCaptureClick, true);
		this.loadingEl?.remove();
		this.loadingEl = undefined;
		super.destroy();
	}

	private getBodyRows(): HTMLTableRowElement[] {
		return Array.from(this.tableEl.querySelectorAll<HTMLTableRowElement>(TableWrapper.ROW_SELECTOR));
	}

	private getBodyRowFromEvent(event: Event): HTMLTableRowElement | null {
		const target = event.target as HTMLElement | null;
		const row = target?.closest('tr');
		if (!row || row.parentElement?.tagName !== 'TBODY') return null;
		if (row.closest('table') !== this.tableEl) return null;
		return row as HTMLTableRowElement;
	}

	private getRowId(row: HTMLTableRowElement): string {
		return row.dataset.rowid ?? 'missing rowid';
	}

	private isRowReorderable(row: HTMLTableRowElement): boolean {
		const cell = row.querySelector<HTMLElement>('td[data-rowisreorderable]');
		const raw = cell?.dataset.rowisreorderable?.trim().toLowerCase() ?? '';
		return raw !== 'false';
	}

	private getExplicitRowOrder(row: HTMLTableRowElement): string | null {
		const cell = row.querySelector<HTMLElement>('td[data-roworder]');
		const raw = cell?.dataset.roworder;
		if (raw === undefined) return null;

		const trimmed = raw.trim();
		return trimmed === '' ? null : trimmed;
	}

	// The order numbers the rows on this page hold, ascending. Reordering only
	// shuffles these among the rows: on page 2 of a 25-row list they stay
	// 26..50, and the row at index i gets slots[i]. null when any row has no
	// numeric explicit order or two rows share one; positions are then 1..n.
	private getOrderSlots(rows = this.getBodyRows()): number[] | null {
		if (rows.length === 0) return null;

		const orders: number[] = [];
		for (const row of rows) {
			const raw = this.getExplicitRowOrder(row);
			const order = raw === null ? NaN : Number(raw);
			if (!Number.isSafeInteger(order)) return null;
			orders.push(order);
		}
		orders.sort((a, b) => a - b);
		return orders.every((order, i) => i === 0 || order > orders[i - 1]) ? orders : null;
	}

	// The order number shown for the row at this index on the page.
	private orderAt(index: number, slots: number[] | null): number {
		return slots?.[index] ?? index + 1;
	}

	// The page index that holds this order number, or -1 when it is not on this page.
	private indexForOrder(order: number, rows: HTMLTableRowElement[], slots: number[] | null): number {
		const index = slots ? slots.indexOf(order) : order - 1;
		return index >= 0 && index < rows.length ? index : -1;
	}

	private syncExplicitOrdersToVisual(): void {
		const rows = this.getBodyRows();
		const slots = this.getOrderSlots(rows);
		rows.forEach((row, index) => {
			const cell = row.querySelector<HTMLElement>('td[data-roworder]');
			if (!cell) {
				delete row.dataset.roworder;
				return;
			}

			const order = String(this.orderAt(index, slots));
			cell.dataset.roworder = order;
			row.dataset.roworder = order;
		});
	}

	private getRowIds(): string[] {
		const rowIds = this.getBodyRows().map((row) => this.getRowId(row));
		if (rowIds.length === 0) {
			console.warn('TableWrapper: No row IDs found.');
		} else if (rowIds.some((id) => id == null || id === '')) {
			console.warn('TableWrapper: Some rows have invalid IDs.', rowIds);
		}
		return rowIds;
	}

	private reorderToPointer(clientY: number): void {
		if (!this.dragRow) return;

		const rows = this.getBodyRows().filter((row) => row !== this.dragRow);
		let insertBefore: HTMLTableRowElement | null = null;
		for (const row of rows) {
			const rect = row.getBoundingClientRect();
			if (clientY < rect.top + rect.height / 2) {
				insertBefore = row;
				break;
			}
		}

		if (insertBefore) {
			if (this.dragRow.nextElementSibling === insertBefore) return;
			insertBefore.parentElement?.insertBefore(this.dragRow, insertBefore);
			return;
		}

		const lastTbody = this.tableEl.querySelector(':scope > tbody:last-of-type');
		if (!lastTbody) return;
		if (this.dragRow.parentElement === lastTbody && !this.dragRow.nextElementSibling) return;
		lastTbody.appendChild(this.dragRow);
	}

	private finishPointerDrag(): void {
		document.removeEventListener('pointermove', this.handlePointerMove);
		document.removeEventListener('pointerup', this.handlePointerUp);
		document.removeEventListener('pointercancel', this.handlePointerUp);
		document.body.style.cursor = '';
		document.body.style.userSelect = '';

		this.dragRow?.classList.remove('is-dragging');

		if (this.dragActive) {
			this.ignoreNextClick = true;
			window.setTimeout(() => {
				this.ignoreNextClick = false;
			}, 300);

			const newOrder = this.getRowIds();
			const orderChanged = newOrder.join('\0') !== this.dragStartOrder.join('\0');
			if (orderChanged) this.syncExplicitOrdersToVisual();
			if (this.reorderImmediately && orderChanged) {
				this.actions.OnReorder?.(JSON.stringify(newOrder));
			}
			this.dragActive = false;
			this.updateReorderPositions();
			this.updateCommitButton();
		}

		this.dragActive = false;
		this.dragPointerId = null;
		this.dragRow = null;
		this.dragStartOrder = [];
		this.dragStartY = 0;
	}

	private isStagedReorder(): boolean {
		return Boolean(this.reorderableRows && !this.reorderImmediately);
	}

	private syncReorderUi(): void {
		if (!this.tableEl) return;

		if (!this.reorderableRows) {
			this.removeReorderUi();
			return;
		}

		if (this.reorderImmediately) {
			this.removeReorderPanel();
		} else if (!this.reorderPanelEl) {
			this.ensureReorderPanel();
			this.captureReorderOrigins();
		}

		this.updateReorderPositions();
		this.updateCommitButton();
	}

	private ensureReorderPanel(): void {
		if (this.reorderPanelEl) return;

		const panel = document.createElement('div');
		panel.className = 'tablewrapper-reorder-panel';

		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'btn btn-primary btn-small tablewrapper-reorder-commit';
		button.textContent = 'Apply order';
		button.addEventListener('click', this.handleCommitReorder);

		panel.appendChild(button);
		this.tableEl.before(panel);

		this.reorderPanelEl = panel;
		this.reorderCommitEl = button;
	}

	private handleCommitReorder = (event: Event): void => {
		event.preventDefault();
		event.stopPropagation();
		if (!this.isStagedReorder() || this.isLoading) return;

		const active = document.activeElement;
		if (this.reorderInputs && active instanceof HTMLInputElement && active.classList.contains('tablewrapper-reorder-target') && this.tableEl.contains(active)) {
			this.syncStagedTarget(active);
		}
		if (!this.isStagedDirty()) return;

		const inputCommits = this.pendingInputCommits();
		this.applyPendingTargetPositions();
		if (inputCommits.length > 0) {
			this.emitReorderInput(inputCommits);
		} else {
			this.actions.OnReorder?.(JSON.stringify(this.getRowIds()));
		}
		this.captureReorderOrigins();
		this.clearPendingTargets();
		this.updateReorderPositions();
		this.updateCommitButton();
	};

	private removeReorderPanel(): void {
		this.reorderCommitEl?.removeEventListener('click', this.handleCommitReorder);
		this.reorderPanelEl?.remove();
		this.reorderPanelEl = undefined;
		this.reorderCommitEl = undefined;
	}

	private removeReorderUi(): void {
		this.removeReorderPanel();
		this.tableEl?.querySelectorAll<HTMLTableCellElement>(`${TableWrapper.ROW_SELECTOR} > td`).forEach((cell) => {
			if (cell.querySelector(`:scope > .${TableWrapper.POSITION_CLASS}, :scope > .${TableWrapper.STASH_CLASS}`)) {
				this.restoreCell(cell);
			}
		});
		this.reorderOriginByRow = new WeakMap();
		this.clearPendingTargets();
	}

	private resolveReorderColumn(value: number | undefined): number {
		if (value === undefined || !Number.isInteger(value) || value < 1) return 1;
		return value;
	}

	private resolveReorderInputs(value: boolean | undefined): boolean {
		return value !== false;
	}

	private getReorderCell(row: HTMLTableRowElement): HTMLTableCellElement | null {
		const cells = row.querySelectorAll<HTMLTableCellElement>(':scope > td');
		return cells[this.reorderColumn - 1] ?? null;
	}

	private stashCell(cell: HTMLTableCellElement): void {
		Array.from(cell.childNodes).forEach((node) => {
			if (node instanceof HTMLElement) {
				if (node.classList.contains(TableWrapper.POSITION_CLASS) || node.classList.contains(TableWrapper.STASH_CLASS)) return;
				node.classList.add(TableWrapper.STASH_CLASS);
				return;
			}

			if (node.nodeType !== Node.TEXT_NODE || !(node.textContent ?? '').trim()) return;

			const wrap = document.createElement('span');
			wrap.className = TableWrapper.STASH_CLASS;
			wrap.dataset.reorderTextWrap = 'true';
			node.replaceWith(wrap);
			wrap.appendChild(node);
		});
	}

	private restoreCell(cell: HTMLTableCellElement): void {
		cell.classList.remove(TableWrapper.REORDER_CELL_CLASS);
		cell.querySelector(`:scope > .${TableWrapper.POSITION_CLASS}`)?.remove();
		cell.querySelectorAll<HTMLElement>(`:scope > .${TableWrapper.STASH_CLASS}`).forEach((node) => {
			node.classList.remove(TableWrapper.STASH_CLASS);
			if (node.dataset.reorderTextWrap === 'true') {
				node.replaceWith(...Array.from(node.childNodes));
			}
		});
	}

	private ensureRowPosition(row: HTMLTableRowElement): HTMLElement | null {
		const cell = this.getReorderCell(row);
		const existingPosition = row.querySelector<HTMLElement>(`:scope > td > .${TableWrapper.POSITION_CLASS}`);
		if (existingPosition) {
			const host = existingPosition.parentElement as HTMLTableCellElement | null;
			if (host && host !== cell) {
				this.restoreCell(host);
			} else if (cell && host === cell) {
				this.prepareReorderCell(cell, existingPosition);
				return existingPosition;
			}
		}

		if (!cell) return null;

		this.stashCell(cell);

		const existing = cell.querySelector<HTMLElement>(`:scope > .${TableWrapper.POSITION_CLASS}`);
		if (existing) {
			this.prepareReorderCell(cell, existing);
			return existing;
		}

		const position = document.createElement('div');
		position.className = TableWrapper.POSITION_CLASS;

		const originEl = document.createElement('span');
		originEl.className = 'tablewrapper-reorder-origin';

		const arrowEl = document.createElement('span');
		arrowEl.className = 'tablewrapper-reorder-arrow';
		arrowEl.textContent = '→';

		const targetEl = document.createElement('input');
		targetEl.type = 'text';
		targetEl.inputMode = 'numeric';
		targetEl.autocomplete = 'off';
		targetEl.spellcheck = false;
		targetEl.className = 'tablewrapper-reorder-target';
		targetEl.setAttribute('aria-label', 'Move row to position');
		targetEl.addEventListener('keydown', this.handleTargetKeyDown);
		targetEl.addEventListener('pointerdown', this.handleTargetPointerDown);
		targetEl.addEventListener('focus', this.handleTargetFocus);
		targetEl.addEventListener('input', this.handleTargetInput);
		targetEl.addEventListener('blur', this.handleTargetBlur);

		position.append(originEl, arrowEl, targetEl);
		cell.appendChild(position);
		this.prepareReorderCell(cell, position);

		return position;
	}

	private prepareReorderCell(cell: HTMLTableCellElement, position: HTMLElement): void {
		cell.classList.add(TableWrapper.REORDER_CELL_CLASS);
		if (position.querySelector(`:scope > .${TableWrapper.GRIP_CLASS}`)) return;

		const holder = document.createElement('div');
		holder.innerHTML = Helpers.placeIcon('dots-six-vertical', 'm');
		const grip = holder.firstElementChild as HTMLElement;
		grip.classList.add(TableWrapper.GRIP_CLASS, 'tablewrapper-reorder-grip');
		grip.dataset.iconname = 'dots-six-vertical';
		grip.setAttribute('aria-hidden', 'true');
		position.prepend(grip);
	}

	private getRowOrigin(row: HTMLTableRowElement, index: number): number {
		const existing = this.reorderOriginByRow.get(row);
		if (existing !== undefined) return existing;

		const origin = index + 1;
		this.reorderOriginByRow.set(row, origin);
		return origin;
	}

	private captureReorderOrigins(): void {
		this.getBodyRows().forEach((row, index) => {
			this.reorderOriginByRow.set(row, index + 1);
		});
	}

	private isStagedDirty(): boolean {
		const rows = this.getBodyRows();
		if (rows.some((row, index) => this.getRowOrigin(row, index) !== index + 1)) return true;

		return rows.some((row, index) => this.stagedTargetPosition(row, index) !== null);
	}

	private stagedTargetPosition(row: HTMLTableRowElement, index: number): number | null {
		if (!this.reorderInputs) return null;

		const targetEl = row.querySelector<HTMLInputElement>('.tablewrapper-reorder-target');
		if (!targetEl) return null;

		const current = this.orderAt(index, this.getOrderSlots());
		const position = this.parseTargetPosition(targetEl.value);
		if (position === null || position === current) return null;

		if (document.activeElement === targetEl) {
			const snapshot = this.reorderValueOnFocus.get(targetEl);
			if (snapshot !== undefined && targetEl.value.trim() === snapshot.trim()) return null;
			return position;
		}

		const pending = this.pendingTargetByRow.get(row);
		if (pending === undefined || pending === current) return null;
		return pending;
	}

	private clearPendingTarget(row: HTMLTableRowElement): void {
		this.pendingTargetByRow.delete(row);
		this.pendingEditOrder = this.pendingEditOrder.filter((entry) => entry !== row);
	}

	private clearPendingTargets(): void {
		this.pendingTargetByRow = new WeakMap();
		this.pendingEditOrder = [];
	}

	private rememberPendingTarget(row: HTMLTableRowElement, position: number): void {
		this.pendingTargetByRow.set(row, position);
		this.pendingEditOrder = this.pendingEditOrder.filter((entry) => entry !== row);
		this.pendingEditOrder.push(row);
	}

	private rowFromTarget(targetEl: HTMLInputElement): HTMLTableRowElement | null {
		const row = targetEl.closest('tr');
		if (!row || row.parentElement?.tagName !== 'TBODY') return null;
		return row as HTMLTableRowElement;
	}

	// Keeps a typed position on the input until Apply order. Does not move the row.
	private syncStagedTarget(targetEl: HTMLInputElement): void {
		if (!this.reorderInputs) return;

		const row = this.rowFromTarget(targetEl);
		if (!row || !this.isRowReorderable(row)) return;

		const rows = this.getBodyRows();
		const index = rows.indexOf(row);
		let position = this.parseTargetPosition(targetEl.value);
		if (position === null) {
			this.revertTargetPosition(targetEl);
			position = this.parseTargetPosition(targetEl.value);
		}

		const snapshot = this.reorderValueOnFocus.get(targetEl);
		const unchanged = snapshot !== undefined && targetEl.value.trim() === snapshot.trim();
		if (index < 0 || position === null || position === this.orderAt(index, this.getOrderSlots(rows))) {
			this.clearPendingTarget(row);
		} else if (!unchanged) {
			this.rememberPendingTarget(row, position);
		}

		this.updateReorderPositions();
		this.updateCommitButton();
	}

	private pendingInputCommits(): { rowId: string; order: number }[] {
		return this.pendingEditOrder.flatMap((row) => {
			const order = this.pendingTargetByRow.get(row);
			return order === undefined ? [] : [{ rowId: this.getRowId(row), order }];
		});
	}

	private emitReorderInput(commits: { rowId: string; order: number }[]): void {
		if (commits.length === 0) return;
		this.actions.OnReorderInput?.(JSON.stringify(commits.map((commit) => commit.rowId)), JSON.stringify(commits.map((commit) => commit.order)));
	}

	private applyPendingTargetPositions(): void {
		const moves = this.pendingEditOrder.flatMap((row) => {
			const position = this.pendingTargetByRow.get(row);
			return position === undefined ? [] : [{ row, position }];
		});

		let moved = false;
		for (const move of moves) {
			if (this.moveRowToPosition(move.row, move.position)) moved = true;
		}
		if (moved) this.syncExplicitOrdersToVisual();
	}

	private parseTargetPosition(raw: string): number | null {
		const trimmed = raw.trim();
		if (!/^\d+$/.test(trimmed)) return null;

		const position = Number(trimmed);
		if (!Number.isSafeInteger(position) || position < 1) return null;
		return position;
	}

	private revertTargetPosition(targetEl: HTMLInputElement): void {
		const snapshot = this.reorderValueOnFocus.get(targetEl);
		if (snapshot !== undefined) {
			targetEl.value = snapshot;
			return;
		}

		const row = targetEl.closest('tr');
		if (!row || row.parentElement?.tagName !== 'TBODY') return;

		const rows = this.getBodyRows();
		const index = rows.indexOf(row as HTMLTableRowElement);
		if (index >= 0) targetEl.value = String(this.orderAt(index, this.getOrderSlots(rows)));
	}

	// Moves the row to the page index that holds this order number.
	private moveRowToPosition(row: HTMLTableRowElement, position: number): boolean {
		const rows = this.getBodyRows();
		const fromIndex = rows.indexOf(row);
		const toIndex = this.indexForOrder(position, rows, this.getOrderSlots(rows));
		if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) {
			return false;
		}

		if (fromIndex < toIndex) {
			rows[toIndex].after(row);
		} else {
			rows[toIndex].before(row);
		}
		return true;
	}

	private applyTargetPosition(targetEl: HTMLInputElement): void {
		if (this.isLoading || !this.reorderableRows || !this.reorderImmediately || !this.reorderInputs) return;

		const row = targetEl.closest('tr');
		if (!row || row.parentElement?.tagName !== 'TBODY') return;

		const tableRow = row as HTMLTableRowElement;
		if (!this.isRowReorderable(tableRow)) return;

		const explicitOrder = this.getExplicitRowOrder(tableRow);
		if (explicitOrder !== null && targetEl.value.trim() === explicitOrder) return;

		const rows = this.getBodyRows();
		const position = this.parseTargetPosition(targetEl.value);
		if (position === null) {
			this.revertTargetPosition(targetEl);
			return;
		}

		// A position outside this page cannot be applied in the DOM. Still commit
		// it so the parent can reorder the row outside the current page.
		const withinPage = this.indexForOrder(position, rows, this.getOrderSlots(rows)) >= 0;
		const moved = withinPage && this.moveRowToPosition(tableRow, position);
		if (moved) this.syncExplicitOrdersToVisual();
		if (withinPage) {
			this.updateReorderPositions();
			if (!moved) return;
		} else {
			targetEl.value = String(position);
		}

		this.emitReorderInput([{ rowId: this.getRowId(tableRow), order: position }]);
	}

	private updateReorderPositions(): void {
		if (!this.reorderableRows) return;

		const rows = this.getBodyRows();
		const slots = this.getOrderSlots(rows);
		const staged = this.isStagedReorder();
		const dirty = staged && this.isStagedDirty();

		rows.forEach((row, index) => {
			const position = this.ensureRowPosition(row);
			if (!position) return;

			const originEl = position.querySelector('.tablewrapper-reorder-origin');
			const targetEl = position.querySelector<HTMLInputElement>('.tablewrapper-reorder-target');
			if (!originEl || !targetEl) return;

			const reorderable = this.isRowReorderable(row);
			position.parentElement?.classList.toggle('is-inactive', !reorderable);

			// While dragging, rows keep their old explicit orders until the drop, so
			// show the slot of the row's current place instead.
			const explicitOrder = this.dragActive ? null : this.getExplicitRowOrder(row);
			const inputValue = explicitOrder ?? String(this.orderAt(index, slots));
			const pending = this.pendingTargetByRow.get(row);
			if (staged) {
				const origin = this.getRowOrigin(row, index);
				originEl.textContent = origin === index + 1 ? inputValue : String(this.orderAt(origin - 1, slots));
			}
			if (document.activeElement !== targetEl) {
				targetEl.value = pending !== undefined ? String(pending) : inputValue;
			}
			targetEl.disabled = this.isLoading || !reorderable || !this.reorderInputs;
			if (reorderable && this.reorderInputs) targetEl.removeAttribute('tabindex');
			else targetEl.tabIndex = -1;
			position.dataset.hasTarget = dirty ? 'true' : 'false';
		});
	}

	private updateCommitButton(): void {
		if (!this.reorderCommitEl) return;
		this.reorderCommitEl.disabled = this.isLoading || !this.isStagedDirty();
	}
}
