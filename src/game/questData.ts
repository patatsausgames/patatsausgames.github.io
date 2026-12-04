/** The quests: small, silly errands for the locals. Text may contain a little HTML. */

export type QuestId = 'sauce' | 'koi' | 'wind' | 'gold';

/** What the quests need to know about the world to check if they're done. */
export interface QuestProgress {
  bottleFound(): boolean;
  koiSplashed(): boolean;
  windmillPushed(): boolean;
  goldenFries(): { found: number; total: number };
}

export interface QuestDefinition {
  id: QuestId;
  /** Name of the fry who gives the quest (matches data-npc in index.html). */
  giver: string;
  title: string;
  goal: string;
  offer: string[];
  waiting: () => string;
  done: string[];
  isComplete: () => boolean;
}

export function createQuests(progress: QuestProgress): QuestDefinition[] {
  return [
    {
      id: 'sauce',
      giver: 'Saté',
      title: 'Saus alarm',
      goal: "Find Saté's sauce bottle near the windmill",
      offer: [
        'Disaster! Absolute disaster! I lost my bottle of satésaus.',
        "Without it I'm just a sad, dry cone. I think I dropped it near the <b>windmill</b>. Could you look for it?",
      ],
      waiting: () => 'Still no sauce? I can feel myself drying out. Try around the <b>windmill</b>.',
      done: [
        "You found it! My hero. I would hug you, but we'd both get sticky.",
        "I'll tell everyone you're a sauce professional. Very rare title.",
      ],
      isComplete: () => progress.bottleFound(),
    },
    {
      id: 'koi',
      giver: 'Joppie',
      title: 'Hungry koi',
      goal: 'Say hi to the koi in the pond (click the water)',
      offer: [
        'Psst. The koi in the pond have been staring at me all day.',
        'I think they want attention. Could you go and <b>click the pond</b>? They like a little splash.',
      ],
      waiting: () => 'The koi are still waiting. The pond is the round blue thing. Click it!',
      done: [
        'They jumped? For you? They never jump for me.',
        "Fine. You're the koi whisperer now. I'm not jealous. Much.",
      ],
      isComplete: () => progress.koiSplashed(),
    },
    {
      id: 'wind',
      giver: 'Oorlog',
      title: 'Not enough wind',
      goal: 'Give the windmill sails a push (click the windmill)',
      offer: [
        "Have you seen the windmill? It's barely turning. In the Netherlands! Embarrassing.",
        'Go and <b>click the windmill</b> to give it a push. My fries need drying.',
      ],
      waiting: () => 'The sails are still lazy. Give that windmill a click.',
      done: ['Now THAT is proper Dutch wind. My fries are blown dry.', 'Also my mayo is now on my satay. Worth it.'],
      isComplete: () => progress.windmillPushed(),
    },
    {
      id: 'gold',
      giver: 'Ketchup',
      title: 'Golden fry hunt',
      goal: 'Find all 7 golden fries',
      offer: [
        'Legend says there are seven <b>golden fries</b> hidden on this planet.',
        'Find them all and you become the first official <b>Patatmeester</b>. Look everywhere, even on the bottom of the planet.',
      ],
      waiting: () => {
        const { found, total } = progress.goldenFries();
        return `${found} of ${total} golden fries so far. Keep looking, even on the bottom of the planet!`;
      },
      done: [
        'All seven! I hereby name you <b>Patatmeester</b>.',
        "There is no hall of fame yet. But I'll remember you. For at least a minute.",
      ],
      isComplete: () => {
        const { found, total } = progress.goldenFries();
        return found === total;
      },
    },
  ];
}

/** Mayo has the last word once every quest is done. */
export const FINALE_GIVER = 'Mayo';
export const FINALE = [
  "You helped everyone on the planet! Saté has sauce, the koi are happy, the windmill is spinning and you're a Patatmeester.",
  'Thanks for playing around. Want to hear when the first PatatSaus game comes out?',
  'Send a message to <a href="mailto:hello@patatsausgames.com">hello@patatsausgames.com</a>. Jimmy reads everything.',
];
