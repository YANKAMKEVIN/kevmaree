import { CFG } from '../config';
import { dist } from '../core/vec';
import { partnerOf } from '../sim/actions';
import { OFFERINGS } from '../sim/items';
import { chooseConsumable } from '../sim/players';
import { plateOccupied } from '../sim/scenes';
import type { ItemId } from '../sim/types';
import { goTo, harvestFor, harvestNear, type Ctx } from './nav';

export function islandBrain(c: Ctx): void {
  const { s, p, m } = c;
  const sc = s.scene!;
  const partner = partnerOf(s, p);
  m.islandT += CFG.step;
  if (partner.state === 'down') {
    if (dist(partner.pos, p.pos) < 50) {
      if (!p.task && p.hint === 'revive') c.it.action = true;
    } else goTo(c, partner.pos, 40);
    return;
  }
  if ((p.thirst < 45 || p.hunger < 45) && chooseConsumable(s, p)) {
    c.it.consume = true;
    return;
  }
  if (p.task) return;
  const canSolve = !sc.solved && (sc.islandId !== 'phare' || s.fragments.length >= 3);
  const humanPartner = !partner.ai;
  const cost = OFFERINGS[sc.islandId];
  const missing = (Object.keys(cost) as ItemId[]).filter((k) => s.inv[k] < (cost[k] ?? 0));
  if (canSolve && !sc.offered) {
    if (missing.length === 0) {
      if (m.role === 'lead' || humanPartner) {
        if (goTo(c, sc.altar, 60) && p.hint === 'altar.offer') c.it.action = true;
        return;
      }
    } else if (m.islandT < 240) {
      harvestFor(c, missing);
      return;
    }
  }
  if (canSolve && sc.offered) {
    // Choisir une dalle : celle qui n'est pas occupée par l'équipier.
    let plate = m.role === 'lead' ? 0 : 1;
    if (humanPartner) {
      const partnerOn = [0, 1].find((i) => dist(partner.pos, sc.plates[i]!) < CFG.island.plateRadius);
      if (partnerOn === undefined) {
        // L'humain ne s'est pas encore placé : on l'attend près de l'autel en récoltant.
        const far = dist(partner.pos, sc.altar) > 260;
        if (far) {
          harvestNear(c, partner.pos);
          return;
        }
        plate = dist(p.pos, sc.plates[0]!) < dist(p.pos, sc.plates[1]!) ? 0 : 1;
        if (plateOccupied(s, plate) && dist(p.pos, sc.plates[plate]!) > CFG.island.plateRadius) plate = 1 - plate;
      } else plate = 1 - partnerOn;
    }
    goTo(c, sc.plates[plate]!, 6);
    return;
  }
  if (sc.solved || (!canSolve && m.islandT > 25)) {
    // Retour au radeau
    if (m.role === 'help' && humanPartner && dist(partner.pos, sc.dock) > 240) {
      harvestNear(c, partner.pos);
      return;
    }
    if (goTo(c, sc.dock, 20) && p.hint === 'undock' && m.role === 'lead') c.it.action = true;
    return;
  }
  harvestNear(c, m.role === 'help' && humanPartner ? partner.pos : p.pos);
}
