import { BaseComponent, type BaseComponentInit } from '@core/base';

interface IDisplaySVG extends BaseComponentInit {
	color: string;
	height: string;
	keepOriginalColors: boolean;
	svgContent: string;
	width: string;
}

const UNSAFE_ELEMENTS = 'script, foreignObject';
const SHAPE_ELEMENTS = 'circle, ellipse, line, path, polygon, polyline, rect, text, textPath, tspan, use';

export default class DisplaySVG extends BaseComponent {
	private color = '';
	private height = '';
	private keepOriginalColors = false;
	private svgContent = '';
	private width = '';

	constructor(init: IDisplaySVG) {
		super(init);

		if (!this.widgetEl) {
			console.warn('DisplaySVG: root element not found for runtimeId', init.runtimeId);
			return;
		}

		this.applyConfig(init);
		this.render();
	}

	parametersChanged(payload: IDisplaySVG): void {
		const liveEl = document.getElementById(this.runtimeId);
		if (!liveEl) return;

		this.setWidgetEl(liveEl);
		this.applyConfig(payload);
		this.render();
	}

	destroy(): void {
		this.widgetEl?.replaceChildren();
		super.destroy();
	}

	private applyConfig(payload: Partial<IDisplaySVG>): void {
		if (payload.color !== undefined) this.color = (payload.color ?? '').trim();
		if (payload.height !== undefined) this.height = this.toSize(payload.height);
		if (payload.keepOriginalColors !== undefined) this.keepOriginalColors = Boolean(payload.keepOriginalColors);
		if (payload.svgContent !== undefined) this.svgContent = (payload.svgContent ?? '').trim();
		if (payload.width !== undefined) this.width = this.toSize(payload.width);
	}

	private render(): void {
		const root = this.widgetEl;
		if (!root) return;

		root.replaceChildren();
		// Empty Color removes the inline value, so the CSS fallback (--color-primary) applies.
		// With KeepOriginalColors it still sets currentColor for SVGs that use it.
		root.style.color = this.color;

		const svg = this.parse(this.svgContent);
		if (!svg) return;

		const elements = [svg, ...Array.from(svg.querySelectorAll<SVGElement>('*'))];
		this.sanitize(svg, elements);
		this.applySize(svg);

		root.append(svg);

		// Runs after append: the resolved fill and stroke include the SVG's own <style> rules.
		if (!this.keepOriginalColors) this.applyColor(svg);
	}

	// Parsed as XML, so nothing in the markup runs while parsing.
	private parse(content: string): SVGSVGElement | null {
		if (!content) return null;

		const doc = new DOMParser().parseFromString(content, 'image/svg+xml');
		const rootEl = doc.documentElement;
		if (doc.getElementsByTagName('parsererror').length || !rootEl || rootEl.nodeName.toLowerCase() !== 'svg') {
			console.warn('DisplaySVG: SVGContent is not valid SVG markup.');
			return null;
		}

		return document.importNode(rootEl, true) as unknown as SVGSVGElement;
	}

	// Drops scripts, foreignObject, event handler attributes and javascript: links.
	private sanitize(svg: SVGSVGElement, elements: SVGElement[]): void {
		svg.querySelectorAll(UNSAFE_ELEMENTS).forEach((node) => node.remove());

		for (const el of elements) {
			for (const attr of Array.from(el.attributes)) {
				const name = attr.name.toLowerCase();
				const value = (attr.value || '').replace(/\s/g, '').toLowerCase();
				const isHandler = name.startsWith('on');
				const isScriptLink = (name === 'href' || name === 'xlink:href') && value.startsWith('javascript:');
				if (isHandler || isScriptLink) el.removeAttribute(attr.name);
			}
		}
	}

	// When only one side is set, the other follows the aspect ratio.
	private applySize(svg: SVGSVGElement): void {
		const w = this.width;
		const h = this.height;

		if ((w || h) && !svg.getAttribute('viewBox')) {
			// Without a viewBox the drawing would not scale with the new size.
			const aw = parseFloat(svg.getAttribute('width') ?? '');
			const ah = parseFloat(svg.getAttribute('height') ?? '');
			if (aw > 0 && ah > 0) svg.setAttribute('viewBox', `0 0 ${aw} ${ah}`);
		}

		if (w) {
			svg.removeAttribute('width');
			svg.style.width = w;
			if (!h) {
				svg.removeAttribute('height');
				svg.style.height = 'auto';
			}
		}

		if (h) {
			svg.removeAttribute('height');
			svg.style.height = h;
			if (!w) {
				svg.removeAttribute('width');
				svg.style.width = 'auto';
			}
		}
	}

	// Recolours every painted fill and stroke to currentColor, keeping none and gradients / patterns.
	// Reads the computed value, so fills set by attributes, inline styles, inheritance or the SVG's
	// own <style> classes are all caught. Shapes inside masks are skipped: their colour is the mask.
	private applyColor(svg: SVGSVGElement): void {
		const recolor = (value: string): boolean => Boolean(value) && value !== 'none' && !value.startsWith('url(');

		for (const el of Array.from(svg.querySelectorAll<SVGElement>(SHAPE_ELEMENTS))) {
			if (el.closest('mask')) continue;

			const computed = getComputedStyle(el);
			const fill = computed.getPropertyValue('fill');
			const stroke = computed.getPropertyValue('stroke');

			if (recolor(fill)) el.style.setProperty('fill', 'currentColor', 'important');
			if (recolor(stroke)) el.style.setProperty('stroke', 'currentColor', 'important');

			// A shape that paints nothing only because it inherits fill="none" (e.g. from the <svg>)
			// would stay invisible: fill it. A shape that sets fill="none" itself is left alone.
			if (fill === 'none' && stroke === 'none' && !this.hasOwnFill(el)) {
				el.style.setProperty('fill', 'currentColor', 'important');
			}
		}
	}

	private hasOwnFill(el: SVGElement): boolean {
		return el.hasAttribute('fill') || el.style.getPropertyValue('fill') !== '';
	}

	// Plain numbers are read as pixels.
	private toSize(value: string | null | undefined): string {
		const size = (value ?? '').trim();
		if (!size) return '';
		return /^\d+(\.\d+)?$/.test(size) ? `${size}px` : size;
	}
}
