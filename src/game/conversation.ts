/** Chatting with a local: quest lines first, otherwise their everyday chatter from index.html. */
import type { Npc } from '../actors/npc';
import type { DialogueView } from '../ui/dialogueView';
import type { QuestBook, QuestEvent } from './questBook';

export class Conversation {
  partner: Npc | null = null;
  private script: string[] = [];
  private index = 0;
  /** Called when a chat starts or ends (to show the chat card or go back to the info cards). */
  onOpenChange: (open: boolean) => void = () => {};
  /** Quest progress made while talking. */
  onQuestEvent: (event: QuestEvent, npc: Npc) => void = () => {};

  constructor(
    private readonly quests: QuestBook,
    private readonly view: DialogueView,
  ) {}

  start(npc: Npc): void {
    this.partner = npc;
    this.script = this.linesFor(npc);
    this.index = 0;
    this.showLine();
    this.onOpenChange(true);
  }

  next(): void {
    if (!this.partner) return;
    if (this.index >= this.script.length - 1) {
      this.end();
      return;
    }
    this.index++;
    this.showLine();
  }

  end(): void {
    if (this.partner) this.partner.cooldown = true;
    this.partner = null;
    this.view.hide();
    this.onOpenChange(false);
  }

  private linesFor(npc: Npc): string[] {
    const quest = this.quests.talk(npc.name);
    if (quest) {
      if (quest.event) this.onQuestEvent(quest.event, npc);
      return quest.lines;
    }
    // everyday chatter, continuing where the last chat stopped
    const lines = npc.definition.lines;
    const out = lines.map((_, k) => lines[(npc.lineIndex + k) % lines.length]!);
    npc.lineIndex++;
    return out;
  }

  private showLine(): void {
    if (!this.partner) return;
    this.view.show(
      this.partner.name,
      this.partner.definition.dot,
      this.script[this.index] ?? '',
      this.index === this.script.length - 1,
    );
  }
}
