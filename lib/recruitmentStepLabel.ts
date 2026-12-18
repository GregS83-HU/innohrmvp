// The recruitment stages are stored in English in the recruitment_steps table.
// Known stages are shown in the user's language; any other name is shown as stored.
const STEP_KEYS: Record<string, string> = {
  'rejected': 'rejected',
  'round 1 interview': 'round1Interview',
  'technical/language test': 'technicalTest',
  'team fit interview': 'teamFitInterview',
  'sending offer': 'sendingOffer',
}

export function stepLabel(stepName: string, t: (key: string) => string): string {
  const key = STEP_KEYS[stepName.trim().toLowerCase()]
  return key ? t(`trelloBoard.stage.${key}`) : stepName
}
