// OpenRouter model ids used by the AI features. Keep them in one place:
// OpenRouter retires models (gpt-3.5-turbo and claude-3-haiku both started
// returning 404 in 2026 and silently broke the virtual interview), and a
// retirement should be a one-line change here.
export const AI_MODEL_PRIMARY = 'openai/gpt-4o-mini';
export const AI_MODEL_FALLBACK = 'mistralai/mistral-small-3.2-24b-instruct';
