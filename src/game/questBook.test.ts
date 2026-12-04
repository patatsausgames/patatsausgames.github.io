import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../config';
import { memoryStore } from '../platform/storage';
import { QuestBook } from './questBook';
import { createQuests, FINALE } from './questData';

function setup(saved: Record<string, unknown> = {}) {
  const progress = { bottle: false, koi: false, wind: false, gold: 0 };
  const store = memoryStore({ [STORAGE_KEYS.quests]: saved });
  const quests = createQuests({
    bottleFound: () => progress.bottle,
    koiSplashed: () => progress.koi,
    windmillPushed: () => progress.wind,
    goldenFries: () => ({ found: progress.gold, total: 7 }),
  });
  return { book: new QuestBook(quests, store), progress, store };
}

describe('QuestBook', () => {
  it('offers, waits for and completes a quest', () => {
    const { book, progress } = setup();
    expect(book.markFor('Joppie')).toBe('quest');

    const offer = book.talk('Joppie');
    expect(offer?.event?.type).toBe('started');
    expect(book.markFor('Joppie')).toBeNull();
    expect(book.talk('Joppie')?.event).toBeNull(); // still waiting

    progress.koi = true;
    expect(book.markFor('Joppie')).toBe('ready');
    const done = book.talk('Joppie');
    expect(done?.event).toMatchObject({ type: 'completed', doneCount: 1, total: 4 });
    expect(book.status('koi')).toBe('done');
  });

  it('lets everyday chatter through for fries without a quest', () => {
    const { book } = setup();
    expect(book.markFor('Mayo')).toBeNull();
    expect(book.talk('Mayo')).toBeNull();
  });

  it('ends with Mayo once everything is done, only once', () => {
    const { book } = setup({ sauce: 'done', koi: 'done', wind: 'done', gold: 'done' });
    expect(book.markFor('Mayo')).toBe('ready');
    expect(book.talk('Mayo')?.lines).toEqual(FINALE);
    expect(book.markFor('Mayo')).toBeNull();
  });

  it('saves progress', () => {
    const { book, store } = setup();
    book.talk('Saté');
    book.rememberBottle();
    expect(store.read(STORAGE_KEYS.quests, {})).toEqual({ sauce: 'active', bottle: true });
  });

  it('counts golden fries in the waiting line', () => {
    const { book, progress } = setup({ gold: 'active' });
    progress.gold = 3;
    expect(book.talk('Ketchup')?.lines[0]).toContain('3 of 7');
  });
});
