import { BaseComponent, type BaseComponentInit } from '@core/base';
import Helpers from '@utils/helpers';
import { ValidationMessage } from '@utils/validation-message';

interface SapphireInputNumericOptions {
	DecimalScale: number;
	Max: string;
	Min: string;
	Step: number;
}

interface SapphireInputInit extends BaseComponentInit {
	actions: {
		OnChange: (value: string) => void;
		OnClear: () => void;
		OnEnterKey: (value: string) => void;
	};
	debounceChange: number;
	enabled: boolean;
	hasSteps: boolean;
	isValid: boolean;
	maxLength: number;
	numericOptions: SapphireInputNumericOptions;
	placeholder: string;
	theme: string;
	type: 'text' | 'integer' | 'decimal';
	validationMessage: string;
	value: string;
}

export default class SapphireInput extends BaseComponent {
	private actions!: SapphireInputInit['actions'];
	private commitValueDebounced!: (() => void) & { cancel: () => void };
	private debounceChange!: number;
	private decimalScale!: number;
	private enabled = true;
	private enabledObserver?: MutationObserver;
	private inputEl!: HTMLInputElement;
	private isOutOfBounds = false;
	private isValid = true;
	private lastStepWarning = '';
	private max: number | null = null;
	private maxLength = 0;
	private min: number | null = null;
	private placeholder = '';
	private step!: number;
	private type!: SapphireInputInit['type'];
	private validationMessage = '';
	private validationMessageCtrl!: ValidationMessage;
	private value!: string;

	// Without a fractional part, "." and "," would only be stripped and the
	// digits on both sides joined ("1.5" -> "15"), so refuse the keystroke.
	private readonly handleBeforeInput = (event: InputEvent): void => {
		if (event.inputType !== 'insertText' || !event.data || this.allowsFraction()) {
			return;
		}
		if (this.type !== 'text' && /[.,]/.test(event.data)) {
			event.preventDefault();
		}
	};

	private readonly handleInput = (event: Event): void => {
		const caret = this.inputEl.selectionStart ?? this.inputEl.value.length;
		const previousDisplay = this.inputEl.value;

		// Pasted / dropped text may carry thousands separators; typed text does not.
		const inputType = event instanceof InputEvent ? event.inputType : '';
		const mode = inputType === 'insertFromPaste' || inputType === 'insertFromDrop' ? 'paste' : 'type';

		const masked = this.maskValue(previousDisplay, mode);
		const display = this.toDisplay(masked);

		if (display !== previousDisplay) {
			this.inputEl.value = display;
			const adjustedCaret = Math.max(0, Math.min(caret + (display.length - previousDisplay.length), display.length));
			try {
				this.inputEl.setSelectionRange(adjustedCaret, adjustedCaret);
			} catch {
				// setSelectionRange throws on inputs that don't support it; safe to ignore
			}
		}

		this.updateHasContent();

		// Masking/caret above must stay synchronous for typing to feel right.
		// Only the change emission (commitValue) is debounced.
		if (this.debounceChange > 0) {
			this.commitValueDebounced();
		} else {
			this.commitValue();
		}
	};

	private readonly handleBlur = (): void => {
		this.commitValueDebounced.cancel();
		this.commitValue();
	};

	// The clear and stepper controls sit inside If widgets bound to HasClear /
	// HasSteps, so OutSystems creates and removes them when those parameters
	// change. Listening on the root keeps them working whenever they appear.
	private readonly handleRootClick = (event: MouseEvent): void => {
		this.dispatchControl(event);
	};

	private readonly handleRootKeyDown = (event: KeyboardEvent): void => {
		if (event.key !== 'Enter') {
			return;
		}
		this.dispatchControl(event);
	};

	private dispatchControl(event: Event): void {
		if (!this.enabled) {
			return;
		}

		const target = event.target instanceof Element ? event.target : null;
		const control = target?.closest('.sapphireinput-clear, .sapphireinput-minus, .sapphireinput-plus');
		if (!control || !this.widgetEl.contains(control)) {
			return;
		}

		if (control.classList.contains('sapphireinput-clear')) {
			this.handleClearClick(event);
		} else if (control.classList.contains('sapphireinput-plus')) {
			this.handlePlusClick(event);
		} else {
			this.handleMinusClick(event);
		}
	}

	private readonly handleClearClick = (event: Event): void => {
		event.preventDefault();
		this.actions?.OnClear();
	};

	private readonly handleKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Enter') {
			// Flush any pending debounced change so OnEnterKey consumers
			// observe the latest value, not the previous keystroke's.
			this.commitValueDebounced.cancel();
			this.commitValue();
			this.actions?.OnEnterKey(this.value);
			return;
		}
		// Text inputs keep the native ArrowUp / ArrowDown caret behaviour.
		if (this.type === 'text') {
			return;
		}
		if (event.key === 'ArrowUp' && this.plusEl) {
			this.handlePlusClick(event);
			return;
		}
		if (event.key === 'ArrowDown' && this.minusEl) {
			this.handleMinusClick(event);
		}
	};

	private readonly handlePlusClick = (event: Event): void => {
		event.preventDefault();
		event.stopPropagation();
		this.stepBy(1);
	};

	private readonly handleMinusClick = (event: Event): void => {
		event.preventDefault();
		event.stopPropagation();
		this.stepBy(-1);
	};

	// Adds or subtracts one Step. Steps only apply to numeric types and to a
	// value that parses as a number; an empty field counts as 0.
	private stepBy(direction: 1 | -1): void {
		if (!this.enabled || this.type === 'text') {
			return;
		}

		// Commit what is typed first, so a step during the debounce window
		// builds on the visible value instead of the last committed one.
		this.commitValueDebounced.cancel();
		this.commitValue();

		const raw = String(this.value).trim().replace(',', '.');
		const current = raw === '' ? 0 : Number(raw);
		const step = this.effectiveStep();
		if (!Number.isFinite(current) || step === 0) {
			return;
		}

		// Round to the precision of the operands to drop float noise
		// (0.1 + 0.2 must give 0.3, not 0.30000000000000004).
		const precision = Math.max(SapphireInput.countDecimals(current), SapphireInput.countDecimals(step));
		let next = Number((current + direction * step).toFixed(precision));

		// A step that would pass a bound lands on the bound; a value already
		// at (or beyond) that bound does not move further out.
		if (direction > 0 && this.max !== null && next > this.max) {
			if (current >= this.max) {
				return;
			}
			next = this.max;
		}
		if (direction < 0 && this.min !== null && next < this.min) {
			if (current <= this.min) {
				return;
			}
			next = this.min;
		}

		this.value = String(next);
		this.updateDisplayValue();
		this.updateHasContent();
		this.updateStepsButtons();
		this.checkOutOfBounds();
		this.actions?.OnChange(this.value);
	}

	// True when the type keeps a fractional part (decimal with a scale above 0).
	private allowsFraction(): boolean {
		return this.type === 'decimal' && this.decimalScale > 0;
	}

	// The configured Step snapped to what the type can hold: whole numbers for
	// integer (and decimal with scale 0), multiples of 10^-DecimalScale for
	// decimal. Never smaller than one unit, so a step always moves the value.
	// Returns 0 when Step is missing or not a number.
	private effectiveStep(): number {
		const step = Number(this.step);
		if (!Number.isFinite(step) || step === 0) {
			return 0;
		}

		const scale = this.allowsFraction() ? this.decimalScale : 0;
		const unit = 10 ** -scale;
		const magnitude = Math.max(unit, Math.round(Math.abs(step) / unit) * unit);
		return Math.sign(step) * Number(magnitude.toFixed(scale));
	}

	// Tells the developer once per configuration when Step does not fit the type.
	private warnIfStepAdjusted(): void {
		if (this.type === 'text') {
			return;
		}
		const effective = this.effectiveStep();
		const configured = Number(this.step);
		if (effective === 0 || effective === configured) {
			return;
		}
		const key = `${configured}|${this.type}|${this.decimalScale}`;
		if (key === this.lastStepWarning) {
			return;
		}
		this.lastStepWarning = key;
		const precision = this.type === 'integer' ? 'Type integer' : `DecimalScale ${this.decimalScale}`;
		console.warn(`SapphireInput: Step ${configured} does not fit ${precision}; stepping by ${effective} instead.`, this.identifier || this.runtimeId);
	}

	private static countDecimals(value: number): number {
		const text = String(value);
		if (text.includes('e-')) {
			const [mantissa, exponent] = text.split('e-');
			return (mantissa.split('.')[1]?.length ?? 0) + Number(exponent);
		}
		return text.split('.')[1]?.length ?? 0;
	}

	// Looked up on demand: these elements come and go with HasSteps.
	private get minusEl(): HTMLElement | null {
		return this.widgetEl.querySelector<HTMLElement>('.sapphireinput-minus');
	}

	private get plusEl(): HTMLElement | null {
		return this.widgetEl.querySelector<HTMLElement>('.sapphireinput-plus');
	}

	constructor(init: SapphireInputInit) {
		super(init);

		if (!this.widgetEl) {
			console.warn('SapphireInput: root element not found for runtimeId', init.runtimeId);
			return;
		}

		this.actions = init.actions;
		this.debounceChange = init.debounceChange;
		this.commitValueDebounced = Helpers.debounce(() => this.commitValue(), this.debounceChange);
		this.decimalScale = init.numericOptions.DecimalScale;
		this.max = SapphireInput.parseBound(init.numericOptions?.Max);
		this.min = SapphireInput.parseBound(init.numericOptions?.Min);
		this.step = init.numericOptions.Step;
		this.type = init.type;
		this.maxLength = init.maxLength ?? 0;
		this.isValid = init.isValid ?? true;
		this.validationMessage = init.validationMessage ?? '';
		this.validationMessageCtrl = new ValidationMessage(this.widgetEl, 'append');
		this.widgetEl.dataset.isvalid = this.isValid ? 'true' : 'false';
		this.widgetEl.dataset.isoutofbounds = 'false';
		this.widgetEl.dataset.type = this.type;

		// Initial value is "external" — accept it verbatim (only capped to maxLength).
		// Out-of-bounds is checked at the end of the constructor; user typing later
		// will mask/clamp on the fly.
		this.value = this.truncateToMaxLength(init.value ?? '');

		this.inputEl = this.widgetEl.querySelector<HTMLInputElement>('input[data-input]')!;

		this.inputEl.autocapitalize = 'off';
		this.inputEl.autocomplete = 'off';
		this.inputEl.autocorrect = false;
		this.inputEl.name = `input-${init.runtimeId}`;
		this.placeholder = init.placeholder ?? '';
		this.inputEl.placeholder = this.placeholder;
		this.inputEl.spellcheck = false;
		this.applyMaxLength();

		this.widgetEl.addEventListener('click', this.handleRootClick);
		this.widgetEl.addEventListener('keydown', this.handleRootKeyDown);
		this.inputEl.addEventListener('blur', this.handleBlur);
		this.inputEl.addEventListener('beforeinput', this.handleBeforeInput);
		this.inputEl.addEventListener('input', this.handleInput);
		this.inputEl.addEventListener('keydown', this.handleKeyDown);

		// The block binds Enabled to data-enabled on the root and does not pass
		// it to parametersChanged, so the attribute is the source of truth.
		// The observer also catches the clear / stepper controls re-rendering.
		const enabledAttr = this.widgetEl.dataset.enabled;
		this.enabled = enabledAttr !== undefined ? enabledAttr !== 'false' : (init.enabled ?? true);
		this.applyEnabled();
		this.enabledObserver = new MutationObserver((mutations) => {
			if (mutations.some((m) => m.type === 'childList' || m.target === this.widgetEl)) {
				this.syncEnabled();
			}
		});
		this.enabledObserver.observe(this.widgetEl, { attributeFilter: ['data-enabled'], childList: true, subtree: true });

		this.updateDisplayValue();
		this.updateHasContent();
		this.updateStepsButtons();
		this.validationMessageCtrl.update(this.isValid, this.validationMessage);
		this.checkOutOfBounds();
		this.warnIfStepAdjusted();
	}

	// The CSS only blocks pointer events, so a disabled field also needs the
	// native disabled state (no focus, typing or arrow keys) and its controls
	// taken out of the tab order. Called again whenever the controls re-render.
	private syncEnabled(): void {
		const next = this.widgetEl.dataset.enabled !== 'false';
		if (next !== this.enabled && !next) {
			// Don't leave a pending change to fire after the field is disabled.
			this.commitValueDebounced.cancel();
			this.commitValue();
		}
		this.enabled = next;
		this.applyEnabled();
	}

	private applyEnabled(): void {
		this.inputEl.disabled = !this.enabled;

		const controls = this.widgetEl.querySelectorAll<HTMLElement>('.sapphireinput-clear, .sapphireinput-minus, .sapphireinput-plus');
		controls.forEach((control) => {
			control.tabIndex = this.enabled ? 0 : -1;
			if (this.enabled) {
				control.removeAttribute('aria-disabled');
			} else {
				control.setAttribute('aria-disabled', 'true');
			}
		});
	}

	// Sets the native maxlength when a positive limit is provided; a value of 0
	// (or less) means "no limit" and clears any previously set attribute.
	private applyMaxLength(): void {
		if (this.maxLength > 0) {
			this.inputEl.maxLength = this.maxLength;
		} else {
			this.inputEl.removeAttribute('maxlength');
		}
	}

	// Native maxlength only caps user typing/paste; externally-set values must be
	// truncated explicitly. A limit of 0 (or less) means "no limit".
	private truncateToMaxLength(value: string): string {
		if (this.maxLength > 0 && value.length > this.maxLength) {
			return value.slice(0, this.maxLength);
		}
		return value;
	}

	private updateDisplayValue(): void {
		this.inputEl.value = this.toDisplay(this.value);
	}

	private updateHasContent(): void {
		const hasContent = this.inputEl.value.trim().length > 0;
		if (hasContent) {
			this.widgetEl.dataset.hascontent = 'true';
		} else {
			this.widgetEl.dataset.hascontent = 'false';
		}
	}

	private updateStepsButtons(): void {
		if (this.minusEl) {
			this.minusEl.dataset.enabled = this.min === null || Number(this.value) > this.min ? 'true' : 'false';
		}

		if (this.plusEl) {
			this.plusEl.dataset.enabled = this.max === null || Number(this.value) < this.max ? 'true' : 'false';
		}
	}

	parametersChanged(payload: SapphireInputInit): void {
		// Type and precision first: masking, display format and the out-of-bounds
		// check below all depend on them.
		let needsDisplayRefresh = false;
		if (payload.type !== undefined && payload.type !== this.type) {
			this.type = payload.type;
			this.widgetEl.dataset.type = this.type;
			needsDisplayRefresh = true;
		}

		const nextDecimalScale = payload.numericOptions?.DecimalScale;
		if (nextDecimalScale !== undefined && nextDecimalScale !== this.decimalScale) {
			this.decimalScale = nextDecimalScale;
		}

		const nextStep = payload.numericOptions?.Step;
		if (nextStep !== undefined && nextStep !== this.step) {
			this.step = nextStep;
		}
		this.warnIfStepAdjusted();

		// Bounds — out-of-bounds check below depends on min/max being current.
		const nextMin = SapphireInput.parseBound(payload.numericOptions?.Min);
		if (nextMin !== this.min) {
			this.min = nextMin;
		}

		const nextMax = SapphireInput.parseBound(payload.numericOptions?.Max);
		if (nextMax !== this.max) {
			this.max = nextMax;
		}

		if (payload.placeholder !== undefined && payload.placeholder !== this.placeholder) {
			this.placeholder = payload.placeholder ?? '';
			this.inputEl.placeholder = this.placeholder;
		}

		if (payload.debounceChange !== undefined && payload.debounceChange !== this.debounceChange) {
			// Drop the old timer; the next input, blur or Enter commits with the new delay.
			this.commitValueDebounced.cancel();
			this.debounceChange = payload.debounceChange;
			this.commitValueDebounced = Helpers.debounce(() => this.commitValue(), this.debounceChange);
		}

		// Apply maxLength before the value so the incoming value is truncated
		// against the current limit.
		if (payload.maxLength !== undefined && payload.maxLength !== this.maxLength) {
			this.maxLength = payload.maxLength;
			this.applyMaxLength();
		}

		// External value: accept verbatim, only capped to maxLength. We don't mask
		// or clamp — out-of-bounds is evaluated below if it doesn't fit the rules.
		const incoming = this.truncateToMaxLength(payload.value ?? '');
		if (!Helpers.areTheyEqual(incoming, this.value)) {
			this.value = incoming;
			needsDisplayRefresh = true;
		}

		if (needsDisplayRefresh) {
			this.updateDisplayValue();
			this.updateHasContent();
		}

		// Steppers may have just been rendered (HasSteps turned on) or the
		// bounds may have moved, so always resync their enabled state.
		this.updateStepsButtons();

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

		this.checkOutOfBounds();
	}

	destroy(): void {
		super.destroy();
		this.commitValueDebounced.cancel();
		this.enabledObserver?.disconnect();
		this.inputEl.removeEventListener('beforeinput', this.handleBeforeInput);
		this.inputEl.removeEventListener('input', this.handleInput);
		this.inputEl.removeEventListener('blur', this.handleBlur);
		this.inputEl.removeEventListener('keydown', this.handleKeyDown);
		this.widgetEl.removeEventListener('click', this.handleRootClick);
		this.widgetEl.removeEventListener('keydown', this.handleRootKeyDown);
		this.validationMessageCtrl.destroy();
	}

	private checkOutOfBounds(): void {
		this.setOutOfBounds(this.computeOutOfBounds());
	}

	// True when `this.value` is outside type/bounds rules.
	// Empty is treated as in-bounds (required-field semantics live elsewhere).
	private computeOutOfBounds(): boolean {
		if (this.type === 'text') {
			return false;
		}

		const trimmed = String(this.value).trim();
		if (trimmed === '') {
			return false;
		}

		const numeric = Number(trimmed.replace(',', '.'));
		if (!Number.isFinite(numeric)) {
			return true;
		}

		// Round-trip integrity: masking the raw value must not change its
		// numeric meaning. Catches integer-with-decimals and over-scale decimals.
		const masked = this.maskValue(trimmed);
		const maskedNumeric = masked === '' ? NaN : Number(masked);
		if (!Number.isFinite(maskedNumeric) || maskedNumeric !== numeric) {
			return true;
		}

		if (this.min !== null && numeric < this.min) {
			return true;
		}
		if (this.max !== null && numeric > this.max) {
			return true;
		}

		return false;
	}

	private setOutOfBounds(next: boolean): void {
		if (next === this.isOutOfBounds) {
			return;
		}
		this.isOutOfBounds = next;
		this.widgetEl.dataset.isoutofbounds = next ? 'true' : 'false';
	}

	// Parses an inbound bound string. Empty / whitespace / non-numeric => null (no constraint).
	private static parseBound(raw: string | null | undefined): number | null {
		if (raw === null || raw === undefined) {
			return null;
		}
		const trimmed = String(raw).trim();
		if (trimmed === '') {
			return null;
		}
		const num = Number(trimmed.replace(',', '.'));
		return Number.isFinite(num) ? num : null;
	}

	// Strips disallowed characters and normalizes the value to internal format ("." separator).
	// Does not enforce min/max — that happens on debounce/blur via commitValue().
	// mode 'paste' reads thousands separators (see normalizePastedSeparators);
	// mode 'type' treats the first "." or "," as the decimal mark.
	private maskValue(raw: string, mode: 'type' | 'paste' = 'type'): string {
		if (this.type === 'text') {
			return raw;
		}

		let v = String(raw);

		// Capture sign (only a single leading minus is meaningful)
		const negative = v.trimStart().startsWith('-');
		v = v.replace(/[^0-9.,]/g, '');

		// Leaves digits and at most one "." as the decimal mark.
		v = mode === 'paste' ? SapphireInput.normalizePastedSeparators(v) : SapphireInput.normalizeTypedSeparators(v);

		const dot = v.indexOf('.');
		if (dot !== -1) {
			if (this.allowsFraction()) {
				v = v.slice(0, dot + 1) + v.slice(dot + 1, dot + 1 + this.decimalScale);
			} else {
				// No fractional part allowed: drop it rather than join the digits.
				v = v.slice(0, dot);
			}
		}

		if (v === '' && !negative) {
			return '';
		}
		return (negative ? '-' : '') + v;
	}

	// Typing: the first "." or "," is the decimal mark, later ones are dropped.
	private static normalizeTypedSeparators(v: string): string {
		const unified = v.replace(/,/g, '.');
		const first = unified.indexOf('.');
		if (first === -1) {
			return unified;
		}
		return unified.slice(0, first + 1) + unified.slice(first + 1).replace(/\./g, '');
	}

	// Paste / drop: text from elsewhere may use either convention.
	// - both "." and "," present: the last separator is the decimal mark and the
	//   others group thousands ("1.234,56" and "1,234.56" both give 1234.56);
	// - one kind, more than once: all group thousands ("1.234.567" gives 1234567);
	// - a single separator: it is the decimal mark ("1,5" and "1.5" give 1.5).
	private static normalizePastedSeparators(v: string): string {
		const positions = [...v.matchAll(/[.,]/g)].map((m) => m.index ?? 0);
		if (positions.length === 0) {
			return v;
		}

		const mixed = v.includes('.') && v.includes(',');
		let decimalAt = -1;
		if (mixed || positions.length === 1) {
			decimalAt = positions[positions.length - 1];
		}

		let out = '';
		for (let i = 0; i < v.length; i++) {
			const ch = v[i];
			if (ch !== '.' && ch !== ',') {
				out += ch;
			} else if (i === decimalAt) {
				out += '.';
			}
		}
		return out;
	}

	// Applies min/max constraints. Assumes input is already in internal format.
	private clampValue(internal: string): string {
		if (this.type === 'text' || internal === '') {
			return internal;
		}

		const num = Number(internal);
		if (!Number.isFinite(num)) {
			// Transient values like "-" or "." — leave untouched, they'll be re-evaluated next pass
			return internal;
		}

		let clamped = num;
		if (this.max !== null && clamped > this.max) {
			clamped = this.max;
		}
		if (this.min !== null && clamped < this.min) {
			clamped = this.min;
		}

		if (clamped === num) {
			return internal;
		}

		if (this.type === 'decimal' && this.decimalScale > 0) {
			return clamped.toFixed(this.decimalScale);
		}
		return String(Math.trunc(clamped));
	}

	// Re-masks the current display, clamps it, syncs both display + emitted value, and notifies.
	private commitValue(): void {
		const internal = this.maskValue(this.inputEl.value);
		const next = this.clampValue(internal);

		const nextDisplay = this.toDisplay(next);

		if (nextDisplay !== this.inputEl.value) {
			this.inputEl.value = nextDisplay;
			this.updateHasContent();
		}

		if (next !== this.value) {
			this.value = next;
			this.actions?.OnChange(this.value);
		}

		// User-typed path: maskValue + clampValue guarantee the stored value is
		// well-formed and within bounds, so it is in-bounds by construction.
		this.setOutOfBounds(false);
	}

	private toDisplay(internal: string): string {
		if (this.type === 'text') {
			return internal;
		}
		return internal.replace('.', ',');
	}
}
