import { compactFog } from './battle-camera';
import { paintPlayerRooms, type Exterior } from './battle-exterior';
import { extent } from './battle-fog-controls';
import { drawBoard, visible, type Scene } from './battle-scene';
import type { PartyIcon } from './battle-token-labels';

const dialog = document.querySelector<HTMLDialogElement>('#battle-outside-dialog')!;
const preview = document.querySelector<HTMLCanvasElement>('#battle-outside-preview')!;
const roof = document.querySelector<HTMLInputElement>('#battle-roof')!;
const apply = document.getElementById('battle-outside-apply')!;
const tokens = document.getElementById('battle-outside-tokens')!;

export function closeOutside() {
  dialog.close();
}

dialog.onclose = () => {
  if (dialog.open) return;
  apply.onclick = roof.onchange = null;
  preview.width = preview.height = 1;
};

export function previewOutside(exterior: Exterior, player: ImageBitmap, scene: Scene,
  party: Map<string, PartyIcon>, commit: (draft: Scene) => void) {
  const { width, height } = player;
  const fog = compactFog(scene.fog.concat(exterior.grounds), width, height);
  const draft = { ...scene, fog, lastReveal: extent(exterior.grounds) };
  const newlyVisible = scene.tokens.filter(t => !visible(t, scene.fog) && visible(t, fog));
  const enemies = newlyVisible.filter(t => t.enemy).length;
  const heroes = newlyVisible.length - enemies;
  const counts = [];
  if (enemies) counts.push(enemies === 1 ? '1 enemy' : enemies + ' enemies');
  if (heroes) counts.push(heroes === 1 ? '1 hero' : heroes + ' heroes');
  tokens.textContent = counts.length ? counts.join(' and ') + ' will become visible.' : '';
  document.getElementById('battle-roof-option')!.hidden = !exterior.roofs;
  roof.checked = !!exterior.roofs && (scene.roof ?? true);

  // Never paint a draft into the monitor or the shared presentation buffer.
  // Show the whole discovery, including any tokens outside a held TV frame.
  const bounds = extent(fog);
  const rooms = document.createElement('canvas');
  rooms.width = width;
  rooms.height = height;
  preview.width = bounds.width;
  preview.height = bounds.height;
  function paint() {
    if (exterior.roofs) draft.roof = roof.checked;
    const hint = document.getElementById('battle-roof-hint')!;
    hint.hidden = !exterior.roofs;
    hint.textContent = roof.checked ? 'Reveal lifts the roof where you paint. Cover puts it back.'
      : 'Hidden rooms stay dark. Turn roofs back on anytime in Reveal.';
    paintPlayerRooms(rooms, player, draft, exterior);
    drawBoard(preview, rooms, draft, { x: bounds.x, y: bounds.y, zoom: width / bounds.width }, party);
  }
  roof.onchange = paint;
  apply.onclick = () => commit(draft);
  paint();
  dialog.showModal();
}
