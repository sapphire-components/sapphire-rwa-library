import { BaseComponent, type BaseComponentInit } from '@core/base';
import { getAlertAppearance } from '@utils/alert';
import Helpers from '@utils/helpers';

/** `SapphireSeverity` ids with an alert appearance. `default` and unknown values fall back to `info`. */
type StatusSeverity = 'info' | 'success' | 'warning' | 'error';

const SEVERITIES: readonly StatusSeverity[] = ['info', 'success', 'warning', 'error'];

function resolveSeverity(value: string | null | undefined): StatusSeverity {
	const normalized = (value ?? '').trim().toLowerCase() as StatusSeverity;
	return SEVERITIES.includes(normalized) ? normalized : 'info';
}

export interface IStatus extends BaseComponentInit {
	label: string;
	severity: string;
	size: string;
}

export default class Status extends BaseComponent {
	#label = '';
	#severity: StatusSeverity = 'info';
	#size: string = 'm';

	constructor(config: IStatus) {
		super(config);

		if (!this.widgetEl) {
			console.warn('Status: root element not found for runtimeId', config.runtimeId);
			return;
		}

		this.applyConfig(config);
		this.render();
	}

	parametersChanged(payload: IStatus): void {
		const liveEl = document.getElementById(this.runtimeId);
		if (!liveEl) return;

		if (this.widgetEl !== liveEl) {
			this.widgetEl = liveEl;
		}

		this.applyConfig(payload);
		this.render();
	}

	destroy(): void {
		this.widgetEl?.replaceChildren();
		super.destroy();
	}

	private applyConfig(payload: Partial<IStatus>): void {
		if (payload.label !== undefined) {
			this.#label = payload.label ?? '';
		}
		if (payload.severity !== undefined) {
			this.#severity = resolveSeverity(payload.severity);
		}
		if (payload.size !== undefined) {
			this.#size = payload.size ?? 'm';
		}
	}

	private render(): void {
		if (!this.widgetEl) return;

		const appearance = getAlertAppearance(`alert-${this.#severity}`);

		this.widgetEl.classList.add('status');
		this.widgetEl.dataset.severity = this.#severity;
		this.widgetEl.dataset.size = this.#size;
		this.widgetEl.replaceChildren();

		const iconEl = document.createElement('span');
		iconEl.className = 'status-icon';
		iconEl.setAttribute('aria-hidden', 'true');
		iconEl.innerHTML = Helpers.placeIcon(appearance.icon, this.#size);
		iconEl.querySelector('.svg-icon')?.setAttribute('aria-hidden', 'true');

		const labelEl = document.createElement('span');
		labelEl.className = 'status-label';
		labelEl.textContent = this.#label;

		this.widgetEl.append(iconEl, labelEl);
	}
}
