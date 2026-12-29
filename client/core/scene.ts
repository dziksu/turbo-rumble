import { bindTranslations } from '../i18n.ts';
import { toast } from './dom.ts';
import type { StageId } from '../stage.ts';
/** `stage` avoids building the desert first when the room is already set to another place. */
export async function getScene(container: HTMLElement, stage?: Promise<StageId | undefined>) {
  try {
    const [{ GameScene }, first] = await Promise.all([import('../scene.ts'), stage]);
    const s = new GameScene(container, toast, first);
    await s.ready;
    return s;
  } catch (error) {
    container.innerHTML =
      '<div class="webgl-error"><b>Nie udało się uruchomić grafiki 3D.</b><p>Włącz akcelerację sprzętową i odśwież stronę w aktualnej przeglądarce.</p></div>';
    bindTranslations(container);
    throw error;
  }
}
