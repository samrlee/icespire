// Shared by the DM form and the checkpoint reader. Conditions are reminders
// only, including Invisible, which never changes the token's visibility.
export const MAX_HP = 9999;

export function privateStats(token: { hp?: { current: number; max: number }; conditions?: string[] }) {
  const { hp, conditions } = token;
  return [hp && hp.current + '/' + hp.max + ' HP', ...(conditions ?? [])].filter(Boolean).join(' · ');
}

export const CONDITIONS = [
  'Concentrating', 'Blinded', 'Charmed', 'Deafened',
  'Exhaustion', 'Frightened', 'Grappled', 'Incapacitated',
  'Invisible', 'Paralyzed', 'Petrified', 'Poisoned',
  'Prone', 'Restrained', 'Stunned', 'Unconscious',
];
