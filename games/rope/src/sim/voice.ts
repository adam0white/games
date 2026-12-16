/** Authored first-person phrasebooks. HF selects and renders each recorded fragment. */
const people = {
  // Exact and short. She says what she will do, and what she is not sure of.
  tamar: {
    yes: ['Yes. That is a sound plan.', 'Agreed.', 'Yes. I will do that.', 'Good. I agree.'],
    no: [
      'No. I will not do that.',
      'No. I have thought about it.',
      'No. Not here.',
      'I have decided against it.',
    ],
    reluctant: [
      'I will do it. For the record, I disagree.',
      'All right. I have doubts, and I want you to know it.',
      'I will do it, but I would choose differently.',
    ],
    cannot: ['I can’t do that.', 'That can’t be done.'],
    deferred: [
      'First I will {alternative}. Then ask me again.',
      'One thing at a time. I will {alternative} first.',
      'I will {alternative}, and then I will decide.',
    ],
    later: [
      'I am not sure yet. Ask me later.',
      'I need more time to judge this.',
      'Let me look at it a little longer.',
    ],
    modified: ['I have a better idea. I will {alternative}.', 'No, I will {alternative} instead.'],
  },
  // Loud, quick, always on his way up.
  oskar: {
    yes: ['Yes! Let’s do it.', 'Finally! Yes.', 'Ha! Count me in.', 'I thought you would never ask.'],
    no: ['No way.', 'Not me. Ask somebody else.', 'No. I won’t do that.', 'You can’t be serious. No.'],
    reluctant: [
      'I will follow your plan, but I disagree.',
      'All right, all right. But I don’t like it.',
      'Fine. You will owe me one.',
    ],
    cannot: ['I would if I could.', 'I can’t do that, even if I want to.'],
    deferred: [
      'Wait, let me {alternative} first!',
      'I will {alternative} first. Then we can talk.',
      'After I {alternative}. Promise.',
    ],
    later: ['Ask me again in a while.', 'Not now! Later.', 'Maybe. Give me a minute.'],
    modified: ['You know what? I will {alternative} instead.', 'I would rather {alternative}.'],
  },
  // Polite and a little afraid, and honest about it.
  nell: {
    yes: ['Yes, I can do that.', 'All right. Yes.', 'Yes. Thank you for asking me.', 'I think so. Yes.'],
    no: [
      'I’m sorry. No.',
      'No. Please don’t ask me to.',
      'I don’t want to. I’m sorry.',
      'No. I can’t say yes to that.',
    ],
    reluctant: [
      'If you think it’s right. I’m not sure it is.',
      'All right. I don’t like it, but all right.',
      'All right. But please stay where I can see you.',
    ],
    cannot: ['I’m sorry, I can’t.', 'I don’t think I can do that.'],
    deferred: [
      'Could I {alternative} first?',
      'I would like to {alternative} first, please.',
      'Let me {alternative}, and then I will think about it.',
    ],
    later: [
      'Can I tell you a little later?',
      'I don’t know yet. I’m sorry.',
      'Please give me a moment to think.',
    ],
    modified: ['Would it be all right if I {alternative} instead?', 'I think I will {alternative} instead.'],
  },
  // Warm and unhurried.
  bilal: {
    yes: ['Gladly, my friend.', 'Yes, friend. Of course.', 'For you, yes.', 'With pleasure.'],
    no: [
      'No, my friend. Not this.',
      'Forgive me, friend. No.',
      'That I will not do.',
      'I must say no to you, friend.',
    ],
    reluctant: [
      'I will do it because you ask, friend. Not because I agree.',
      'As you wish. My heart is not in it.',
      'Very well, friend. I have my doubts.',
    ],
    cannot: ['I can’t, my friend.', 'If only I could, friend.'],
    deferred: [
      'Patience, friend. I will {alternative} first.',
      'Let me {alternative}, and then I am yours.',
      'First I will {alternative}, my friend.',
    ],
    later: [
      'In a little while, friend.',
      'There is no hurry. Ask me again later.',
      'Let me think about it as we go.',
    ],
    modified: ['I will {alternative} instead, friend.', 'My friend, I would rather {alternative}.'],
  },
  // As few words as possible.
  wren: {
    yes: ['Fine.', 'Yes.', 'OK. I’ll do it.', 'Sure.'],
    no: ['No.', 'Not doing that.', 'No. I mean it.', 'Forget it.'],
    reluctant: ['Fine. I still think you’re wrong.', 'If I have to.', 'OK. Not happy about it.'],
    cannot: ['Can’t.', 'Not possible.'],
    deferred: [
      'I’ll {alternative} first.',
      'Later. First I’ll {alternative}.',
      'Let me {alternative}. Then maybe.',
    ],
    later: ['Not now.', 'I’ll tell you when I know.', 'Ask me later.'],
    modified: ['I’ll {alternative} instead.', 'No. I’ll {alternative}.'],
  },
};

/** What everyone can say of a reason. The reasons people give most often are their own, below. */
const reasons: Record<string, string[]> = {
  distrust: ['I do not trust this.'],
  'need:rest': ['I need to rest.'],
  'need:sleep': ['I need sleep.'],
  'need:food': ['I need to eat.'],
  'need:water': ['I need to drink.'],
  'need:safety': ['It does not feel safe.'],
  'need:belonging': ['I want to stay with the others.'],
  'need:autonomy': ['I want to decide this for myself.'],
  'need:relief': ['I need to stop for a moment.'],
  'need:bladder': ['I need to stop for a moment.'],
  'need:esteem': ['I want to be proud of today.'],
  'need:competence': ['I want to show what I can do.'],
  'need:leisure': ['I want a moment to myself.'],
  'need:meaning': ['This matters to me.'],
  downed: ['I can’t get up.'],
  capacity: ['I am not strong enough for that now.'],
  break: ['I need a break.'],
  norm: ['It would be wrong.'],
  rule: ['I have a rule about that.'],
  commitment: ['I gave my word about today.'],
  skill: ['I do not know how to do that.'],
  unavailable: ['It is not possible from here.'],
  asleep: ['I need sleep.'],
};

const own: Record<keyof typeof people, Record<string, string[]>> = {
  tamar: {
    distrust: ['I have doubts about your reasons.'],
    'need:safety': ['I do not like the risk.'],
    'need:rest': ['I climb badly when I am tired.'],
    'need:food': ['I should eat before I decide anything.'],
    'need:belonging': ['We should stay together.'],
    commitment: ['I said what I would do today, and I will do it.'],
  },
  oskar: {
    distrust: ['Are you sure you know what you’re doing?'],
    'need:safety': ['Even I think it’s dangerous.'],
    'need:rest': ['My legs need a minute.'],
    'need:food': ['I’m starving!'],
    'need:belonging': ['It’s no fun alone.'],
    commitment: ['I made a promise, believe it or not.'],
  },
  nell: {
    distrust: ['I’m not sure you would tell me if it was bad.'],
    'need:safety': ['I’m scared.'],
    'need:rest': ['I’m so tired.'],
    'need:food': ['I feel a little faint. I should eat.'],
    'need:belonging': ['I don’t want to be on my own.'],
    commitment: ['I promised, and I want to keep it.'],
  },
  bilal: {
    distrust: ['I am not at ease with this, friend.'],
    'need:safety': ['The mountain does not look kind today.'],
    'need:rest': ['My knees want a rest.'],
    'need:food': ['Nobody should decide things hungry.'],
    'need:belonging': ['I like it best when we are together.'],
    commitment: ['I have given my word, friend.'],
  },
  wren: {
    distrust: ['I don’t believe you.'],
    'need:safety': ['It’s not safe.'],
    'need:rest': ['I’m tired.'],
    'need:food': ['I need to eat. Don’t say it.'],
    'need:belonging': ['I’m staying with the others.'],
    commitment: ['I said I would. So.'],
  },
};

const wordings = (of: Record<string, string[]>) =>
  Object.fromEntries(Object.entries(of).map(([key, lines]) => [`reason.${key}`, lines]));

export const VOICES = Object.fromEntries(
  Object.entries(people).map(([id, p]) => [
    id,
    {
      ...wordings(reasons),
      ...wordings(own[id as keyof typeof people]),
      'suggestion.resolved': ['{verdict}{reason}'],
      'verdict.assented': p.yes,
      'verdict.commanded': p.yes,
      'verdict.complied': p.reluctant,
      'verdict.refused': p.no,
      'verdict.cannot': p.cannot,
      'verdict.deferred': p.deferred,
      'verdict.deferred.later': p.later,
      'verdict.modified': p.modified,
    },
  ]),
);
