/**
 * Decides what's "here": walk up to a local and they start talking; walk off and the chat ends;
 * near a landmark its info card shows.
 */
import { Vector3 } from 'three';
import type { NpcCrowd } from '../actors/npc';
import type { Player } from '../actors/player';
import type { SpotCards } from '../ui/spotCards';
import type { WorldMap } from '../world/worldMap';
import type { Conversation } from './conversation';

/** Distances in radians. */
const TALK_START = 0.24;
const TALK_END = 0.38;
const COOLDOWN_RESET = 0.45;

export class Proximity {
  private readonly here = new Vector3();
  private readonly there = new Vector3();

  constructor(
    private readonly player: Player,
    private readonly crowd: NpcCrowd,
    private readonly map: WorldMap,
    private readonly chat: Conversation,
    private readonly cards: SpotCards,
    /** Locals don't start chatting while you drive past. */
    private readonly canChat: () => boolean,
  ) {}

  update(): void {
    const here = this.player.position(this.here);
    let nearest = -1;
    let nearestAngle = Infinity;
    this.crowd.npcs.forEach((npc, i) => {
      const angle = here.angleTo(npc.position(this.there));
      if (angle > COOLDOWN_RESET) npc.cooldown = false;
      if (angle < nearestAngle) {
        nearest = i;
        nearestAngle = angle;
      }
    });

    const partner = this.chat.partner;
    if (partner) {
      if (here.angleTo(partner.position(this.there)) > TALK_END) this.chat.end();
      else return;
    }

    const npc = this.crowd.npcs[nearest];
    const target = this.player.target;
    // only start chatting with someone on the way if they're who we're walking to (or we're just strolling)
    if (npc && this.canChat() && nearestAngle < TALK_START && !npc.cooldown && (!target || target.npc === nearest)) {
      this.chat.start(npc);
      return;
    }

    let best: string | null = null;
    let bestAngle = Infinity;
    for (const landmark of this.map.landmarks) {
      const angle = here.angleTo(landmark.dir);
      if (angle < landmark.near && angle < bestAngle) {
        best = landmark.key;
        bestAngle = angle;
      }
    }
    this.cards.show(best);
  }
}
