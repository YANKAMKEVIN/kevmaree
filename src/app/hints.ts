import { CFG } from '../config';
import { t } from '../i18n/fr';
import { keyLabel, P1_KEYS, P2_KEYS, soloKeys } from '../input/bindings';
import type { InputManager } from '../input/manager';
import type { HintProvider } from '../render/renderer';
import { contextAction } from '../sim/actions';
import type { GameState, Player } from '../sim/types';

/** Bulles d'indice : texte de l'action possible et touche à presser selon l'appareil utilisé. */
export function createHints(input: InputManager, getState: () => GameState | null): HintProvider {
  return {
    hint: (p: Player) => {
      const s = getState();
      if (!s) return null;
      if (p.task) {
        const total = p.task.kind === 'fish' ? CFG.fishing.time : CFG.player.reviveTime;
        return { key: '', text: t(p.task.kind === 'fish' ? 'hint.fishing' : 'hint.reviving'), progress: p.task.t / total };
      }
      if (!p.hint) return null;
      if (p.ai && !s.coop) return null;
      const keys = !s.coop ? soloKeys() : p.id === 0 ? P1_KEYS : P2_KEYS;
      const ctx = contextAction(s, p);
      const label = input.lastDevice === 'pad' ? 'A' : input.touch?.active && p.id === 0 ? '' : keyLabel(keys.action[0]!);
      return { key: ctx?.run ? label : '', text: t(`hint.${p.hint}`) };
    },
  };
}
