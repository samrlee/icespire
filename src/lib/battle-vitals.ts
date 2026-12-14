import type { Token } from './battle-scene';
import { MAX_HP } from './battle-vitals-data';

const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById('battle-vitals-' + id) as T;
const dialog = get<HTMLDialogElement>('dialog');
const form = get<HTMLFormElement>('form');
const maximum = get<HTMLInputElement>('max');
const current = get<HTMLInputElement>('current');
const amount = get<HTMLInputElement>('amount');
const bar = get<HTMLProgressElement>('bar');
const damage = get<HTMLButtonElement>('damage');
const heal = get<HTMLButtonElement>('heal');
const clear = get<HTMLButtonElement>('clear');
const reset = get<HTMLButtonElement>('reset');
const boxes = [...form.querySelectorAll<HTMLInputElement>('input[name=condition]')];

// Until Save, even damage and healing change only the draft in the form.
function hitPoints() {
  if (!maximum.value || !maximum.validity.valid || !current.validity.valid) return;
  const max = maximum.valueAsNumber;
  return { max, current: current.value ? current.valueAsNumber : max };
}

function refresh() {
  for (const field of [maximum, current, amount]) {
    field.setCustomValidity(field.value && !Number.isSafeInteger(field.valueAsNumber) ? 'Use a whole number.' : '');
  }
  maximum.required = !!current.value;
  current.max = maximum.value && maximum.validity.valid ? maximum.value : String(MAX_HP);
  const hp = hitPoints();
  bar.hidden = !hp;
  if (hp) {
    bar.max = hp.max;
    bar.value = hp.current;
    bar.toggleAttribute('data-low', hp.current * 2 <= hp.max);
  }
  clear.disabled = !maximum.value && !current.value;
  reset.disabled = !boxes.some(box => box.checked);
  amount.disabled = !hp;
  damage.disabled = heal.disabled = !hp || !amount.value || !amount.validity.valid;
  get('status').textContent = hp ? hp.current + ' / ' + hp.max + ' HP' :
    current.validity.rangeOverflow ? 'Current HP cannot exceed maximum HP.' :
    'Enter maximum HP to start tracking. Leave current HP blank to start at full health.';
}

function adjust(direction: number) {
  const hp = hitPoints();
  amount.setCustomValidity('');
  if (!hp || !amount.value || !amount.validity.valid) return;
  current.valueAsNumber = Math.min(hp.max, Math.max(0, hp.current + direction * amount.valueAsNumber));
  amount.value = '';
  refresh();
  amount.focus();
}

form.oninput = refresh;
damage.onclick = () => adjust(-1);
heal.onclick = () => adjust(1);
clear.onclick = () => {
  current.value = maximum.value = amount.value = '';
  refresh();
  maximum.focus();
};
reset.onclick = () => {
  for (const box of boxes) box.checked = false;
  refresh();
};

export function closeVitals() {
  dialog.close();
}

get('close').onclick = get('cancel').onclick = closeVitals;
dialog.onclose = () => {
  if (dialog.open) return;
  form.onsubmit = null;
  form.reset();
  get('name').textContent = '';
  refresh();
};

export function openVitals(token: Token, name: string, apply: (changes: Pick<Token, 'hp' | 'conditions'>) => void) {
  form.reset();
  get('name').textContent = name;
  if (token.hp) {
    maximum.valueAsNumber = token.hp.max;
    current.valueAsNumber = token.hp.current;
  }
  for (const box of boxes) box.checked = token.conditions?.includes(box.value) ?? false;
  refresh();
  form.onsubmit = event => {
    event.preventDefault();
    if (!dialog.open) return;
    if (amount.value && !amount.disabled) {
      amount.setCustomValidity('Choose Damage or Heal, or clear the amount.');
      amount.reportValidity();
      return;
    }
    const hp = hitPoints();
    const conditions = boxes.filter(box => box.checked).map(box => box.value);
    closeVitals();
    if (hp?.current !== token.hp?.current || hp?.max !== token.hp?.max ||
        conditions.length !== (token.conditions?.length ?? 0) ||
        conditions.some(name => !token.conditions?.includes(name))) {
      apply({ hp, conditions: conditions.length ? conditions : undefined });
    }
  };
  dialog.showModal();
  (token.hp ? amount : maximum).focus();
}
