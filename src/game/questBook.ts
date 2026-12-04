/** Which quests are started and done, saved in the browser. */
import { STORAGE_KEYS } from '../config';
import type { KeyValueStore } from '../platform/storage';
import { FINALE, FINALE_GIVER, type QuestDefinition, type QuestId } from './questData';

type QuestStatus = 'active' | 'done';

/** The saved shape. `bottle` remembers that the sauce bottle was found. */
export interface SavedQuests {
  sauce?: QuestStatus;
  koi?: QuestStatus;
  wind?: QuestStatus;
  gold?: QuestStatus;
  finale?: 'done';
  bottle?: boolean;
}

export type QuestMark = 'quest' | 'ready';

/** What happened in a conversation, for the game to react to (toasts, confetti). */
export type QuestEvent =
  | { type: 'started'; quest: QuestDefinition }
  | { type: 'completed'; quest: QuestDefinition; doneCount: number; total: number }
  | { type: 'finale' };

export interface QuestLogEntry {
  title: string;
  status: QuestStatus;
  /** Active and ready to hand in. */
  ready: boolean;
  detail: string;
}

export class QuestBook {
  private readonly state: SavedQuests;

  constructor(
    readonly quests: QuestDefinition[],
    private readonly store: KeyValueStore,
  ) {
    this.state = store.read<SavedQuests>(STORAGE_KEYS.quests, {});
  }

  status(id: QuestId): QuestStatus | undefined {
    return this.state[id];
  }

  isActive(id: QuestId): boolean {
    return this.state[id] === 'active';
  }

  get bottleFound(): boolean {
    return !!this.state.bottle;
  }

  rememberBottle(): void {
    this.state.bottle = true;
    this.save();
  }

  get doneCount(): number {
    return this.quests.filter((q) => this.state[q.id] === 'done').length;
  }

  private allDone(): boolean {
    return this.quests.every((q) => this.state[q.id] === 'done');
  }

  private questOf(npcName: string): QuestDefinition | undefined {
    return this.quests.find((q) => q.giver === npcName);
  }

  /** The bubble above a fry: "!" has a quest for you, "?" is waiting for you to hand one in. */
  markFor(npcName: string): QuestMark | null {
    const quest = this.questOf(npcName);
    if (quest) {
      const status = this.state[quest.id];
      if (!status) return 'quest';
      return status === 'active' && quest.isComplete() ? 'ready' : null;
    }
    return npcName === FINALE_GIVER && this.allDone() && !this.state.finale ? 'ready' : null;
  }

  /**
   * The lines a fry says about their quest right now, moving the quest along. Returns null when
   * they have nothing quest-related to say (then they just chat).
   */
  talk(npcName: string): { lines: string[]; event: QuestEvent | null } | null {
    const quest = this.questOf(npcName);
    if (quest) {
      const status = this.state[quest.id];
      if (!status) {
        this.state[quest.id] = 'active';
        this.save();
        return { lines: quest.offer, event: { type: 'started', quest } };
      }
      if (status === 'active' && !quest.isComplete()) return { lines: [quest.waiting()], event: null };
      if (status === 'active') {
        this.state[quest.id] = 'done';
        this.save();
        return {
          lines: quest.done,
          event: { type: 'completed', quest, doneCount: this.doneCount, total: this.quests.length },
        };
      }
    }
    if (npcName === FINALE_GIVER && this.allDone() && !this.state.finale) {
      this.state.finale = 'done';
      this.save();
      return { lines: FINALE, event: { type: 'finale' } };
    }
    return null;
  }

  /** Started quests, for the quest log. */
  entries(): QuestLogEntry[] {
    return this.quests
      .filter((q) => this.state[q.id])
      .map((q) => {
        const status = this.state[q.id]!;
        const ready = status === 'active' && q.isComplete();
        return {
          title: q.title,
          status,
          ready,
          detail: status === 'done' ? 'Done!' : ready ? `Go back to ${q.giver}` : q.goal,
        };
      });
  }

  private save(): void {
    this.store.write(STORAGE_KEYS.quests, this.state);
  }
}
