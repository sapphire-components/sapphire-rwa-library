/** `SapphireIntent` static entity ids. `None` means no intent. */
export const SapphireIntents = {
	None: 'none',
	Info: 'info',
	Success: 'success',
	Warning: 'warning',
	Error: 'error',
} as const;

export type SapphireIntent = (typeof SapphireIntents)[keyof typeof SapphireIntents];

/** Intents that carry a semantic meaning, so they always show an icon. */
export type SemanticIntent = Exclude<SapphireIntent, typeof SapphireIntents.None>;

const SEMANTIC_INTENTS: readonly SemanticIntent[] = [SapphireIntents.Info, SapphireIntents.Success, SapphireIntents.Warning, SapphireIntents.Error];

const INTENT_ICONS: Record<SemanticIntent, string> = {
	[SapphireIntents.Info]: 'info-bold',
	[SapphireIntents.Success]: 'check-circle-bold',
	[SapphireIntents.Warning]: 'warning-bold',
	[SapphireIntents.Error]: 'x-circle-bold',
};

function normalize(value: string | null | undefined): string {
	return (value ?? '').trim().toLowerCase();
}

export function isSapphireIntent(value: string): value is SapphireIntent {
	return (Object.values(SapphireIntents) as string[]).includes(value);
}

/** Resolves any `SapphireIntent` id. Unknown values fall back to `none`. */
export function resolveSapphireIntent(value: string | null | undefined): SapphireIntent {
	const normalized = normalize(value);
	return isSapphireIntent(normalized) ? normalized : SapphireIntents.None;
}

/** Resolves an intent for components that always need one. `none` and unknown values fall back to `info`. */
export function resolveSemanticIntent(value: string | null | undefined): SemanticIntent {
	const normalized = normalize(value) as SemanticIntent;
	return SEMANTIC_INTENTS.includes(normalized) ? normalized : SapphireIntents.Info;
}

export function getIntentIcon(intent: SemanticIntent): string {
	return INTENT_ICONS[intent];
}
