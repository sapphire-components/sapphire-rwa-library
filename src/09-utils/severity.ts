/** `SapphireSeverity` static entity ids. `Default` means no severity. */
export const SapphireSeverities = {
	Default: 'default',
	Info: 'info',
	Success: 'success',
	Warning: 'warning',
	Error: 'error',
} as const;

export type SapphireSeverity = (typeof SapphireSeverities)[keyof typeof SapphireSeverities];

/** Severities that carry a semantic meaning, so they always show an icon. */
export type SemanticSeverity = Exclude<SapphireSeverity, typeof SapphireSeverities.Default>;

const SEMANTIC_SEVERITIES: readonly SemanticSeverity[] = [
	SapphireSeverities.Info,
	SapphireSeverities.Success,
	SapphireSeverities.Warning,
	SapphireSeverities.Error,
];

const SEVERITY_ICONS: Record<SemanticSeverity, string> = {
	[SapphireSeverities.Info]: 'info-bold',
	[SapphireSeverities.Success]: 'check-circle-bold',
	[SapphireSeverities.Warning]: 'warning-bold',
	[SapphireSeverities.Error]: 'x-circle-bold',
};

function normalize(value: string | null | undefined): string {
	return (value ?? '').trim().toLowerCase();
}

export function isSapphireSeverity(value: string): value is SapphireSeverity {
	return (Object.values(SapphireSeverities) as string[]).includes(value);
}

/** Resolves any `SapphireSeverity` id. Unknown values fall back to `default`. */
export function resolveSapphireSeverity(value: string | null | undefined): SapphireSeverity {
	const normalized = normalize(value);
	return isSapphireSeverity(normalized) ? normalized : SapphireSeverities.Default;
}

/** Resolves a severity for components that always need one. `default` and unknown values fall back to `info`. */
export function resolveSemanticSeverity(value: string | null | undefined): SemanticSeverity {
	const normalized = normalize(value) as SemanticSeverity;
	return SEMANTIC_SEVERITIES.includes(normalized) ? normalized : SapphireSeverities.Info;
}

export function getSeverityIcon(severity: SemanticSeverity): string {
	return SEVERITY_ICONS[severity];
}
