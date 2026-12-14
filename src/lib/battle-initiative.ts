import { visible, type Scene, type Token } from './battle-scene';
import { advanceTurn, setOrder, tokenId, type TurnEntry, type Turns } from './battle-turns';
import type { PartyIcon } from './battle-token-labels';
import { privateStats } from './battle-vitals-data';

const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById('battle-' + id) as T;
const dialog = get<HTMLDialogElement>('order');
const template = get<HTMLTemplateElement>('initiative-row');

export function setupInitiative(party: Map<string, PartyIcon>, currentScene: () => Scene,
  change: (turns?: Turns) => void, locate: (token: Token) => void) {
  const name = (token: Token) => token.party ? party.get(token.party)?.name ?? token.party : 'Enemy ' + token.enemy;
  function finder(button: HTMLButtonElement, token: Token | undefined, text: string) {
    button.hidden = !token;
    button.textContent = text;
    button.title = token ? 'Find ' + name(token) + ' on the DM map' : '';
    button.setAttribute('aria-label', button.title);
    button.onclick = token ? () => {
      if (dialog.open) dialog.close();
      locate(token);
    } : null;
  }

  function open() {
    const scene = currentScene();
    const turns = scene.turns;
    const fields = get('order-fields');
    fields.replaceChildren();
    get('order-scroll').hidden = !scene.tokens.length;
    get('order-note').textContent = scene.tokens.length
      ? 'Enter rolls from the table. Highest goes first. Leave a roll blank to skip that token.'
      : 'Place a hero or an enemy on the map, then come back to set the turn order.';
    get('end').hidden = !turns;
    const apply = get<HTMLButtonElement>('start-order');
    apply.textContent = turns ? 'Save changes' : 'Start encounter';

    // Keep inputs in place while typing. Only the rank changes. The saved
    // order determines ties until the DM explicitly moves a tied entry up.
    const saved = turns?.order ?? [];
    const entries = scene.tokens.map(token => {
      const id = tokenId(token);
      const previous = saved.find(entry => entry.id === id);
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
      const label = name(token);
      const find = row.querySelector<HTMLButtonElement>('.battle-locate')!;
      finder(find, token, label);
      row.querySelector('small')!.textContent = token.hidden ? 'Hidden' : visible(token, scene.fog) ? '' : 'In fog';
      const badge = row.querySelector<HTMLElement>('.battle-piece')!;
      const portrait = token.party && party.get(token.party)?.portrait;
      if (portrait) badge.append(portrait.cloneNode());
      else badge.textContent = token.party ? label[0] : String(token.enemy);
      if (token.enemy) badge.classList.add('battle-hostile');
      const [roll, note] = row.querySelectorAll('input');
      roll.setAttribute('aria-label', label + ' initiative');
      note.setAttribute('aria-label', label + ' private note');
      roll.value = previous ? String(previous.score) : '';
      note.value = previous?.note ?? '';
      const rank = row.querySelector<HTMLButtonElement>('.battle-rank')!;
      roll.oninput = () => { editing(); updateRanks(); };
      note.oninput = editing;
      return { id, label, row, roll, note, rank, find, position: previous ? saved.indexOf(previous) : Infinity };
    }).sort((a, b) => a.position - b.position);
    for (const entry of entries) fields.append(entry.row);

    // Locating a combatant closes the dialog. Don't discard unfinished edits.
    function editing() {
      for (const { find } of entries) {
        find.disabled = true;
        find.title = 'Save or cancel your edits before finding a token.';
      }
    }

    function scores(): TurnEntry[] {
      return entries.filter(({ roll }) => Number.isFinite(roll.valueAsNumber)).map(({ id, roll, note }) =>
        ({ id, score: roll.valueAsNumber, note: note.value.trim().replaceAll('\t', ' ') || undefined }));
    }

    function updateRanks() {
      const order = setOrder(scores())?.order ?? [];
      let ties = false;
      for (const entry of entries) {
        const { rank, id } = entry;
        const index = order.findIndex(item => item.id === id);
        const tied = index > 0 && order[index - 1].score === order[index].score;
        ties ||= tied;
        rank.disabled = !tied;
        rank.textContent = index < 0 ? '—' : (tied ? '↑ ' : '') + (index + 1);
        rank.title = tied ? 'Move ' + entry.label + ' ahead in the tie' : '';
        rank.setAttribute('aria-label', rank.title || (index < 0 ? 'Skipped' : 'Turn ' + (index + 1)));
        entry.note.disabled = index < 0;
        rank.onclick = () => {
          editing();
          const before = entries.findIndex(item => item.id === order[index - 1].id);
          entries.splice(entries.indexOf(entry), 1);
          entries.splice(before, 0, entry);
          updateRanks();
        };
      }
      apply.disabled = !order.length;
      get('order-tip').textContent = ties ? 'Use ↑ to move a tied combatant ahead.' :
        order.length ? order.length + (order.length === 1 ? ' combatant' : ' combatants') + ' · Only you see this order.' : '';
    }

    updateRanks();
    get<HTMLFormElement>('order-form').onsubmit = event => {
      event.preventDefault();
      const next = setOrder(scores(), turns);
      if (!next) return;
      dialog.close();
      change(next);
    };
    dialog.showModal();
    get('order-scroll').scrollTop = 0;
    entries[0]?.roll.focus({ preventScroll: true });
  }

  get('initiative').onclick = get('edit-turns').onclick = open;
  dialog.onclose = () => {
    if (dialog.open) return;
    get('order-fields').replaceChildren();
    get<HTMLFormElement>('order-form').onsubmit = null;
  };
  get('cancel-order').onclick = () => dialog.close();
  get('end').onclick = () => {
    dialog.close();
    change();
  };

  function step(delta: 1 | -1) {
    const { turns } = currentScene();
    if (turns) change(advanceTurn(turns, delta));
  }
  get('previous').onclick = () => step(-1);
  get('next').onclick = () => step(1);

  return function sync(scene: Scene, preview: boolean) {
    const turns = scene.turns;
    get('turns').hidden = !turns || preview;
    if (!turns || preview) return;
    const { current, order, round } = turns;
    const index = order.findIndex(entry => entry.id === current);
    const active = scene.tokens.find(token => tokenId(token) === current);
    const nextId = order[(index + 1) % order.length].id;
    const next = scene.tokens.find(token => tokenId(token) === nextId);
    get('round').textContent = 'Round ' + round;
    finder(get('active'), active, active ? name(active) + ' · ' + order[index].score : '');
    const note = get('active-note');
    note.title = note.textContent = [active && privateStats(active), order[index]?.note].filter(Boolean).join(' · ');
    finder(get('upcoming'), order.length > 1 ? next : undefined, next ? 'Next · ' + name(next) : '');
    get<HTMLButtonElement>('previous').disabled = round === 1 && index === 0;
  };
}
