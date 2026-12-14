import { getEntry } from 'astro:content';
import { isSessionPublished } from '../../lib/session-publication';
import { recapScenes } from '../../lib/recap-scenes';
import { url } from '../../utils/url';

export async function sourceScene(sessionId: string, sceneId: string) {
  const session = await getEntry('sessions', sessionId);
  if (!session || !isSessionPublished(session)) return;
  const scene = recapScenes(session.body ?? '').find(scene => scene.id === sceneId);
  if (!scene) throw new Error(`Missing illustration source ${sessionId}#${sceneId}`);
  return {
    ...scene,
    sessionNumber: session.data.sessionNumber,
    href: url(`/sessions/${session.id}/#${scene.id}`),
  };
}
