/** Days 1 to 3 of Halil's month, in words. Numbers in comments such as (claim 8) are the numbers
 * of the facts checked for this story. People's lines never explain the fast or the loss to each other: they already know. */
import type { CardText } from './lines.ts';
import { done, type Story } from './view.ts';

const did = (s: Story, id: string) => done(s, id) === true;
/** He did it and it was not forced out of him. */
const freely = (s: Story, id: string) => {
  const o = s.did[id]?.outcome;
  return o === 'said' || o === 'alone';
};
const forced = (s: Story, id: string) => s.did[id]?.outcome === 'insisted';
/** On day 3 he was seen by a doctor at the clinic; otherwise a nurse came to the workshop step. */
export const wentToClinic = (s: Story) => did(s, 'hl-3-walk');

const CHAIR_READY = 'His hand is on the back of the chair.';
const CHAIR_WAITING = 'He is looking at the counter.';
const PHONE_READY = 'He has taken the phone from his ear to think how to put it.';
const PHONE_WAITING = 'He is looking at the clock on the cooker.';

export const EARLY: Record<string, CardText> = {
  // ---------- Ramadan 1, Tuesday ----------

  'hl-1-table-a': {
    scene: () => [
      'Ten past five. His is the only kitchen light on in the building, or it feels like it.',
      'He fills the kettle. Nobody has to tell him to.',
      'His hand is already on the cheese.',
      '*Cheese.*',
      'HALIL: I was getting it.',
      'He gets it, but now it is an errand.',
      'There are two chairs at the table. His cardigan is on one of them.',
    ],
    pencil: () => 'It is only bread. Stand.',
    yours: ['Sit down for it.'],
    ready: CHAIR_READY,
    waiting: CHAIR_WAITING,
    said: () => [
      'He pulls the chair out. It makes the noise it always made.',
      'He sits and eats facing the other chair. He cuts the cheese smaller than he needs to.',
      'HALIL: Fine. I’m sitting.',
      'Nobody answers. He finishes the tea anyway.',
    ],
    insisted: () => [
      'He sits the way a man sits in a waiting room: coat on, plate on his knee.',
      'HALIL: There. Sitting.',
      'He is up again before the tea is cool enough to drink.',
    ],
    undone: () => [
      'He eats standing at the sink, so the crumbs have somewhere to go.',
      'The knife slides off the plate and rings on the tiles. He looks at the wall as if it might knock.',
      'He picks the knife up. He does not finish the cheese.',
    ],
  },

  'hl-1-plain': {
    scene: () => [
      'Ten to six. The queue goes round the corner. It is the same queue as last year.',
      'The baker wraps two rounds of pide (the bread he makes for Ramadan). He doesn’t ask.',
      'Halil pays for two.',
      'His old friend Rıza comes out with a tray on his shoulder. He delivers for the bakery during Ramadan. He looks at the two loaves.',
      'RIZA: Two. Nuran would have sent you back for a third.',
    ],
    pencil: () => 'Say it is for a customer.',
    yours: ['Tell him nobody is coming.', 'Say it before they ask.'],
    ready: 'He has turned to face Rıza.',
    waiting: 'He is looking at the bread.',
    said: (_s, wording) => [
      wording === 0
        ? 'HALIL: Nobody is coming. My hand did it.'
        : 'HALIL: Before you ask. It’s one too many. My hand did it.',
      'RIZA: Mine still takes the bins down at a quarter to nine.',
      'He shifts the tray.',
      'RIZA: Give it here. Hacer, across your landing, is on my round.',
    ],
    insisted: () => [
      'HALIL: Nobody is coming. There. Are you happy?',
      'RIZA: I didn’t say anything.',
      'HALIL: Not you.',
      'Rıza looks at him, then takes the second loaf and puts it on the tray. Hacer, Halil’s neighbour across the landing, is on his round.',
    ],
    undone: () => [
      'HALIL: One is for a customer.',
      'RIZA: Lucky customer.',
      'He carries both home under one arm. They are warm all the way.',
    ],
  },

  'hl-1-door': {
    scene: (s) => [
      'Twenty past six. Half an hour till they can eat, and the whole building smells of onions.',
      did(s, 'hl-1-plain')
        ? 'Two short knocks, the way she knocks.'
        : 'Two short knocks. Hacer, from across the landing.',
      did(s, 'hl-1-plain')
        ? 'HACER, through the door: Rıza gave me your second loaf. I’ve brought you something to eat with the first.'
        : 'HACER, through the door: It’s me. Don’t make me stand here holding this.',
      'He opens the door the width of a plate.',
    ],
    pencil: () => 'Take it and close the door.',
    yours: ['Leave the door open.'],
    ready: 'His hand is on the edge of the door.',
    waiting: 'He is holding the door with his foot.',
    said: () => [
      'He steps back. The door goes with him.',
      'Hacer comes in as far as the kitchen and no further. She puts the plate down and looks at everything once: the newspaper on the table, the tap in pieces, the pan.',
      'HACER: You’ve got the tap in bits.',
      'HALIL: It dripped.',
      'HACER: Mine drips. I talk over it.',
      'She is gone in two minutes. The smell of her stuffed peppers stays longer.',
    ],
    insisted: () => [
      'He opens it the rest of the way and stands aside with his arms folded.',
      'Hacer comes in, puts the plate on the counter and reads his face.',
      'HACER: I’m not staying. Don’t look at me like a gas bill.',
      'She has seen the kitchen, though. He watches her see it.',
    ],
    alone: () => [
      'He steps back before she asks. The door goes with him.',
      'Hacer comes in as far as the kitchen and no further. She puts the plate down and looks at everything once.',
      'HACER: You’ve got the tap in bits.',
      'HALIL: It dripped.',
      'HACER: Mine drips. I talk over it.',
      'She is gone in two minutes. The smell of her stuffed peppers stays longer.',
    ],
    refused: () => [
      'The door stays where it is.',
      'HACER: Stuffed peppers. Heat them, they’ve sat.',
      'HALIL: Health to your hands. (Thank you for cooking.)',
      'The plate comes through the gap sideways, like post.',
      'HACER: I’ll want the plate back.',
      'He hears her stand on the landing a little longer than a person needs to.',
    ],
    undone: () => [
      'He takes the plate through the gap. It only just fits, and she has to tilt it.',
      'HALIL: Health to your hands. (Thank you for cooking.)',
      'HACER: Eat it hot.',
      'The door is shut before her slippers have turned round.',
    ],
    look: {
      name: 'the plate',
      text: 'It is one of Nuran’s plates, the ones with the blue rim. It has been across the landing and back for thirty years. Nobody remembers whose turn it is.',
    },
  },

  'hl-1-table-b': {
    scene: (s) => [
      'Ten to seven. The table is laid with newspaper, because he was fixing a tap on it.',
      'Two glasses are out. He does not remember taking down two.',
      !did(s, 'hl-1-plain') && 'Two loaves, too.',
    ],
    pencil: () => 'Standing is quicker.',
    yours: ['Sit down for it.'],
    ready: CHAIR_READY,
    waiting: CHAIR_WAITING,
    said: () => [
      'The sunset call starts. Everyone can eat. Every kitchen in the building goes quiet at once.',
      'He sits. He drinks the water first, then takes an olive. He moves her glass to the sink.',
      'Then he gets up and brings it back.',
      'HALIL: There was room.',
    ],
    insisted: () => [
      'The sunset call starts. Everyone can eat. Every kitchen in the building goes quiet at once.',
      'He sits, hard. Water, an olive, soup, in the order you would fill in a form.',
      'Her glass he puts in the cupboard, right at the back.',
    ],
    alone: () => [
      'The sunset call starts. Everyone can eat. Every kitchen in the building goes quiet at once.',
      'He is already sitting. He could not say when he sat.',
      'He drinks the water first, then takes an olive. He moves her glass to the sink. Then he gets up and brings it back.',
      'HALIL: There was room.',
    ],
    undone: () => [
      'He eats the soup from the pan, with the light off, so that the window across the landing will think he is out.',
      'The sunset call comes through the glass anyway. The day’s fast is over.',
      'The two glasses stay on the table. Neither is used.',
    ],
    look: {
      name: 'her glass',
      text: 'Her glass has a chip in the rim. Nuran turned the chip away from guests and towards herself.',
    },
  },

  'hl-1-call': {
    scene: () => [
      'Nine o’clock. His daughter Selin is ringing. The phone turns a little on the table with each ring.',
      'SELIN: Did you eat?',
      'HALIL: I ate.',
      'SELIN: What did you eat?',
    ],
    pencil: () => 'Say you are fine. She has work tomorrow.',
    yours: ['Tell her the true thing.'],
    ready: PHONE_READY,
    waiting: PHONE_WAITING,
    said: () => [
      'HALIL: I bought two loaves.',
      'SELIN: Two?',
      'HALIL: Two.',
      'She laughs. Then it is not laughing.',
      'HALIL: I’m here. I don’t know what to say.',
      'SELIN: Don’t say anything. Don’t hang up either.',
    ],
    insisted: () => [
      'HALIL: I bought two loaves. By mistake. All right?',
      'SELIN: Dad.',
      'HALIL: I was to say it. I’ve said it.',
      'SELIN: Who told you to?',
      'He looks at the two glasses.',
      'HALIL: Nobody. Go to bed.',
      'She does not laugh. She says goodnight twice.',
    ],
    alone: () => [
      'HALIL: Bread. Too much of it. I bought two loaves.',
      'SELIN: Two?',
      'HALIL: Two.',
      'She laughs. Then it is not laughing.',
      'HALIL: I’m here. I don’t know what to say.',
      'SELIN: Don’t say anything. Don’t hang up either.',
    ],
    refused: () => [
      'He looks at the two glasses.',
      'HALIL: Soup.',
      'SELIN: Good. Soup is good.',
      'Neither of them hangs up.',
      'SELIN: Dad?',
      'HALIL: It’s late. You have work.',
      '*Forty-eight seconds. That went well.*',
    ],
    undone: () => [
      'HALIL: Soup. I’m fine.',
      'SELIN: You’re fine.',
      'HALIL: I’m fine. You?',
      'SELIN: Fine.',
      'Forty-eight seconds, the phone says. He puts it face down, as if it had been rude.',
    ],
    look: {
      name: 'the phone',
      text: 'Selin’s number is saved under “Selin home”. Nuran typed it in the week the girl moved out, and would not have it changed.',
    },
  },

  // ---------- Ramadan 4, Friday ----------

  'hl-2-table': {
    // The drummer passes about two hours before first light (claim 8).
    scene: () => [
      'Ten to four. The drum comes up the street before the drummer does.',
      'The drummer wakes the street for sahur (the meal before dawn). Nuran always had coins ready for him.',
      'It has him up an hour before his alarm. The tea is made. The bread is on the counter.',
    ],
    pencil: () => 'Nuran would have let you rest.',
    yours: ['Sit down for it.'],
    ready: CHAIR_READY,
    waiting: CHAIR_WAITING,
    said: () => [
      'He sits. The drum reaches his window and he hears it out, sitting, with the bread in his hand.',
      'On the sill, behind the curtain, there is a jam jar. It is a third full of coins, the big ones at the bottom.',
      'HALIL: She was ready for the whole month.',
      'He leaves the jar where it is. He moves the curtain so that he can see it.',
    ],
    insisted: () => [
      'He sits with his back to the window until the drum has gone by.',
      'Something on the sill rattles with it. He does not turn round to see what.',
    ],
    alone: () => [
      'He is sitting when the drum reaches his window. He hears it out with the bread in his hand.',
      'On the sill, behind the curtain, there is a jam jar. It is a third full of coins, the big ones at the bottom.',
      'HALIL: She was ready for the whole month.',
      'He leaves the jar where it is. He moves the curtain so that he can see it.',
    ],
    undone: () => [
      'He stands at the sink and runs the tap until the drum has gone past. It takes more water than he expected.',
      'He eats over the sink. The bread gets wet at one corner, and he eats that too.',
    ],
    look: {
      name: 'the coin jar',
      text: 'The jar still has its label. QUINCE, in Nuran’s capitals, and a year he would rather not work out.',
    },
  },

  'hl-2-plain': {
    scene: () => [
      'Twenty to two. Friday prayers are over. The men put their shoes back on at the mosque gate, where there’s room.',
      'Osman finds him. He sells melons and owns the workshop Halil rents.',
      'OSMAN: Halil Usta. You look well. Come by the stall, I’ve kept dates back for you.',
      '(Usta is what people call a man who knows his trade.)',
      'He does not say the word rent. He is not saying it very carefully.',
      'The side gate is four steps away.',
    ],
    pencil: () => 'Nuran would say: he has not asked. Do not give it to him.',
    yours: ['Say it before they ask.'],
    ready: 'He has turned to face Osman.',
    waiting: 'He is looking at the side gate.',
    said: () => [
      'HALIL: Osman. The rent. It will be late.',
      'OSMAN: I know it will.',
      'HALIL: You know.',
      'OSMAN: I can count, Usta. Two months is two.',
      'He puts a hand on Halil’s arm, the way you steady a ladder.',
      'OSMAN: Then we both know. The fifteenth?',
      'HALIL: The fifteenth.',
    ],
    insisted: () => [
      'HALIL: The rent will be late. I’m saying it. There.',
      'OSMAN: Here? In front of the shoes?',
      'He laughs, but he looks round first to see who heard.',
      'OSMAN: The fifteenth, then. At the shop. We’ll talk like people.',
    ],
    alone: () => [
      'HALIL: Keep the dates. Osman, the rent will be late.',
      'OSMAN: I know it will.',
      'HALIL: You know.',
      'OSMAN: I can count, Usta. Two months is two.',
      'He puts a hand on Halil’s arm, the way you steady a ladder.',
      'OSMAN: Then we both know. The fifteenth?',
      'HALIL: The fifteenth.',
    ],
    refused: () => [
      'HALIL: Dates. Good. I’ll come by.',
      'OSMAN: Come by.',
      'The thing they have not said walks between them as far as the gate.',
      'OSMAN: See you on the fifteenth, Usta.',
      'It is the only date he mentions.',
    ],
    undone: () => [
      'HALIL: God accept it. (The prayer they’ve just said.)',
      'OSMAN: And yours.',
      'He goes out by the side gate, which is for latecomers and people who owe money.',
      'OSMAN, after him: See you on the fifteenth!',
      'Half the courtyard now knows there is a fifteenth.',
    ],
    look: {
      name: 'his shoes',
      text: 'His shoes have new heels. Nuran took them to the cobbler in the autumn and said they would see him through the winter. They have.',
    },
  },

  'hl-2-door': {
    scene: (s) => [
      'Ten past four. Hacer is on the mat, holding a radio away from her like a cat that has done something.',
      freely(s, 'hl-1-door')
        ? 'HACER: It hums. You had the tap in bits, so I know you’ve the time.'
        : forced(s, 'hl-1-door')
          ? 'HACER: It hums. I can stand where I stood last time, if that’s easier.'
          : 'HACER: It hums. And don’t pass it back to me through a crack. It won’t fit.',
      'He takes it. It hums.',
    ],
    pencil: () => 'Nuran would say: she can collect it.',
    yours: ['Leave the door open.'],
    ready: 'His hand is on the edge of the door.',
    waiting: 'He has the radio under one arm and his foot against the door.',
    said: () => [
      'He leaves the door open behind him, and she follows the radio in.',
      'She talks while he works. Her sister’s knees, the price of walnuts, a wedding that should not have happened.',
      'It is a loose wire. It was never broken badly. He finds it early and goes on looking busy for a while.',
      'HACER: Is it serious?',
      'HALIL: It needs time.',
      'The radio comes on in the middle of a song. Neither of them turns it off.',
    ],
    insisted: () => [
      'He holds the door open with his whole arm and looks at the stairs.',
      'She comes in and stands. He mends it standing too. A loose wire; two minutes.',
      'HACER: You could have said you were busy.',
      'HALIL: I’m not busy.',
      'HACER: No.',
    ],
    alone: () => [
      'He goes in and does not shut the door. After a moment she takes that as it was meant.',
      'She talks while he works. Her sister’s knees, the price of walnuts, a wedding that should not have happened.',
      'It is a loose wire. It was never broken badly. He finds it early and goes on looking busy for a while.',
      'HACER: Is it serious?',
      'HALIL: It needs time.',
      'The radio comes on in the middle of a song. Neither of them turns it off.',
    ],
    undone: () => [
      'HALIL: Tomorrow.',
      'The door shuts. It is a loose wire. It takes him two minutes, and he spends an hour.',
      'He leaves it on her mat, mended, tuned to the news and turned down low.',
      'He does not knock.',
    ],
    look: {
      name: 'the radio',
      text: 'It is the same make as the one in the workshop. Nuran had him buy two, so that he would stop bringing his home.',
    },
  },

  'hl-2-walk': {
    // The night prayer ends about a quarter past nine on this date (claim 5). She did not come every night (claim 6).
    scene: () => [
      'A quarter past nine. From the kitchen window he can see the mosque gate and the plane tree beside it, still bare.',
      'The extra night prayers people go to in Ramadan are over. People come out in twos, doing up their coats.',
      'On the nights she came, he used to wait for Nuran under that tree. He was always early, and said he was not.',
    ],
    pencil: () => 'Nuran would not want you standing out there on your own.',
    yours: ['Go as far as the tree, and walk back slowly.'],
    ready: 'His jacket is over one arm.',
    waiting: 'He is holding the curtain.',
    said: () => [
      'He goes down in his slippers and has to come back up for his shoes.',
      'He goes as far as the tree. He stands where he used to stand, a little to the left, out of the lamp.',
      'Nobody comes out that he is waiting for. He waits until the gate is shut, to be sure.',
      'Rıza, unlocking his bicycle, sees him and lifts one finger off the handlebar. That is all.',
      'Walking back, he is slow enough to hear every television in the street.',
    ],
    insisted: () => [
      'He goes with his coat buttoned wrong. As far as the tree, a hand on the bark, and round again: a boy sent to prove he is not afraid of the cellar.',
      'He is back inside before the last people are out of the gate.',
      'Rıza is among them. He sees a door closing.',
    ],
    alone: () => [
      'He has his shoes on. He does not remember deciding.',
      'He goes as far as the tree. He stands where he used to stand, a little to the left, out of the lamp.',
      'Nobody comes out that he is waiting for. He waits until the gate is shut, to be sure.',
      'Rıza, unlocking his bicycle, sees him and lifts one finger off the handlebar. That is all.',
      'Walking back, he is slow enough to hear every television in the street.',
    ],
    refused: () => [
      'He lets the curtain go. He does not go down.',
      'He watches from further back in the room, where the window cannot see him.',
      'The lamps by the gate go off one at a time. There are four. He had never counted.',
      '*There. Nobody was waiting.*',
    ],
    undone: () => [
      'He watches until the lamps by the gate go off. There are four. He had never counted.',
      'Then he draws the curtain properly, both sides to the middle, the way she did.',
    ],
    look: {
      name: 'his jacket',
      text: 'There is a cloth shoe bag folded in the jacket pocket. It is Nuran’s. She said his pockets were bigger.',
    },
  },

  'hl-2-call': {
    scene: (s) => [
      'Twenty to ten. Selin, with paper rustling.',
      ...(freely(s, 'hl-1-call')
        ? ['SELIN: Are you buying one loaf now?', 'HALIL: One. It takes me the whole queue to say it.']
        : forced(s, 'hl-1-call')
          ? ['SELIN: How many loaves today?', 'HALIL: One. Write that down too.']
          : s.did['hl-1-call']?.outcome === 'refused'
            ? ['SELIN: Soup again?', 'HALIL: Soup again.']
            : ['SELIN: You said you were fine on Tuesday. I wrote it down.', 'HALIL: Then it’s written.']),
      'SELIN: I’ve made a list. Tablets?',
      'HALIL: Yes.',
      'SELIN: Gas?',
    ],
    pencil: () => 'Nuran would say yes, yes and yes. Let the girl sleep.',
    yours: ['Tell her the true thing.', 'Ask her what she ate.'],
    ready: PHONE_READY,
    waiting: PHONE_WAITING,
    said: (_s, wording) =>
      wording === 0
        ? [
            'HALIL: Selin. Put the list down.',
            'SELIN: There are two more.',
            'HALIL: I have the oven on with its door open, and I sit in front of it in my coat. That’s the heating.',
            'A pause. Then she laughs, properly, the way she did at eleven.',
            'SELIN: Mum would kill you.',
            'HALIL: She’d turn the oven off first.',
            'The list does not come back.',
          ]
        : [
            'HALIL: What did you eat?',
            'SELIN: Me?',
            'HALIL: You. Tonight.',
            'SELIN: Crackers. Over the sink.',
            'HALIL: Over the sink.',
            'SELIN: Don’t.',
            'HALIL: I said nothing.',
            'The list does not come back.',
          ],
    insisted: () => [
      'HALIL: I sit in front of the oven in my coat. That’s your heating. Write it down.',
      'SELIN: Why are you angry?',
      'HALIL: I’m not angry.',
      'SELIN: I’ll ring the gas people.',
      'HALIL: Don’t ring anybody.',
      'She finishes the list anyway, quietly, to herself. He can hear the ticks.',
    ],
    alone: () => [
      'HALIL: Leave the gas. What did you eat?',
      'SELIN: Me?',
      'HALIL: You. Tonight.',
      'SELIN: Crackers. Over the sink.',
      'HALIL: Over the sink.',
      'SELIN: Don’t.',
      'HALIL: I said nothing.',
      'The list does not come back.',
    ],
    undone: () => [
      'HALIL: Yes.',
      'SELIN: Heating?',
      'HALIL: Yes.',
      'SELIN: Are you saying yes to everything?',
      'HALIL: Yes.',
      'She ticks it. He can hear the pen.',
      'SELIN: Good. That’s everything, then.',
    ],
    look: {
      name: 'the oven',
      text: 'The oven door has a tea towel through the handle. Nuran changed it on Fridays. This one has been there since a Friday in the winter.',
    },
  },

  // ---------- Ramadan 15, Tuesday ----------

  'hl-3-table': {
    scene: () => [
      'A quarter to five. Bread, cheese, an egg he boiled yesterday.',
      'The tablet box is on the shelf by the tea. It is full. The chemist filled it in the winter.',
      'Nuran put one out every morning beside his tea glass, on the side he could not miss.',
    ],
    pencil: () => 'Nuran would say: you have managed two weeks. Leave it.',
    yours: ['Sit down for it.'],
    ready: CHAIR_READY,
    waiting: CHAIR_WAITING,
    said: () => [
      'He sits. From the chair the table is a different shape. There is his glass.',
      'There is the place beside his glass.',
      'He looks at it for some time. Then he eats the egg.',
      'The box stays on the shelf. But he has seen where it is not.',
    ],
    insisted: () => [
      'He sits sideways, one arm over the chair back, ready to leave.',
      'He eats the egg in three bites and sees nothing on the table but the egg.',
    ],
    alone: () => [
      'He sits without thinking about it. His knees have started to expect it.',
      'From the chair the table is a different shape. There is his glass. There is the place beside his glass.',
      'He looks at it for some time. Then he eats the egg.',
      'The box stays on the shelf. But he has seen where it is not.',
    ],
    undone: () => [
      'He eats at the counter with his back to the table. Egg, bread, tea, standing, in six minutes.',
      'He does not notice anything. That is what the counter is for.',
    ],
    look: {
      name: 'the tablet box',
      text: 'On the lid, in Nuran’s capitals: MORNING. Underneath, smaller: I MEAN IT.',
    },
  },

  'hl-3-walk': {
    // The faint comes from the fast and a thin sahur, not from the missed tablets; the doctor takes his
    // pressure first, stops the day's fast and sets the tablet's hour (claims 1, 2, 3). Rıza's saying is invented.
    scene: (s) => [
      'Eleven. He is sitting on the workshop step. He does not remember sitting down.',
      'RIZA: You went white.',
      'HALIL: I stood up too fast.',
      'RIZA: You were already standing.',
      freely(s, 'hl-2-walk') &&
        'RIZA: I saw you at the tree that Friday and I said nothing. I’m saying something now.',
      'RIZA: The clinic is ten minutes. I’ll push the bicycle.',
      'The clinic is where they found what Nuran had.',
    ],
    pencil: () => 'Nuran would not make you go back there. You know what that corridor smells like.',
    yours: ['Go, and walk back slowly.'],
    ready: 'He has reached for his jacket.',
    waiting: 'He is looking at his own boots.',
    said: (s) => ['The corridor has been painted. It was green. He had been ready for green.', ...clinic(s)],
    alone: (s) => [
      'He gets up by himself, in stages. Jacket first.',
      'HALIL: Bring the bicycle. I’m not riding on it.',
      'The corridor has been painted. It was green. He had been ready for green.',
      ...clinic(s),
    ],
    insisted: () => [
      'He goes, and does not let Rıza take his arm. He walks ahead of the bicycle all the way, so as not to be seen being brought.',
      'The corridor has been painted. He does not look at it.',
      'The cuff goes round his arm, twice. He answers every question with one word.',
      'DOCTOR: You went white because you are dry and you have hardly eaten. So no fast today. Drink this while I watch you.',
      'DOCTOR: And your blood pressure is high. The tablet is what keeps it down. Tonight, with water, and the same hour every day. Come back tomorrow, and we talk about fasting when it is down.',
      'HALIL: Tomorrow.',
      'Rıza has waited outside with the bicycle. Halil walks past him. After a few steps he slows down.',
    ],
    refused: () => [
      'HALIL: It passes. It’s passing.',
      'RIZA: It is not passing. It is sitting on my friend.',
      ...nurse(),
    ],
    undone: () => ['He sits until it passes. It does not pass.', 'RIZA: Right.', ...nurse()],
    look: {
      name: 'the bicycle',
      text: 'The bread crate on Rıza’s bicycle is tied on with a washing line. Nuran lent him the line nine years ago, when he was home for the summer. She asked after it every summer.',
    },
  },

  'hl-3-door': {
    scene: () => [
      'Half past two. A glass of water on the table, half drunk, on orders.',
      'He can stop his fast when he’s ill. He still feels like the whole street can see him drink.',
      'A knock. Two short.',
    ],
    pencil: () => 'Nuran would put the glass away. That woman will tell the whole street.',
    yours: ['Leave the door open.'],
    ready: 'He has left the glass where it is.',
    waiting: 'He is looking at the cupboard.',
    said: () => [
      ...glassSeen(
        'He opens the door, leaves it open and goes back to his chair. The glass is where it was.',
      ),
    ],
    alone: () => [
      ...glassSeen('He gets up, opens the door and leaves it open. The glass stays where it is.'),
    ],
    insisted: () => [
      'He opens the door wide and stands in front of the glass.',
      'HALIL: It’s water. I was told.',
      'HACER: Who said anything?',
      'She leans to see round him.',
      'HACER: Then drink it and stop guarding it.',
      'She leaves a bowl of soup on the counter and goes. He had not asked what she came for.',
    ],
    refused: () => [
      'The glass goes into the cupboard, full, behind the tea. Then he opens the door.',
      'HACER: I heard you were on the step this morning.',
      'HALIL: I sat down. People sit.',
      'She looks past him at the table. There is a ring of water on the newspaper where a glass has been.',
      'HACER: People do.',
      'She leaves the soup and goes. The ring dries. He takes the glass out again, and it has left another ring in the cupboard.',
    ],
    undone: () => [
      'He puts the glass in the cupboard and opens the door a hand’s width.',
      'HACER: I heard about the step.',
      'HALIL: It was nothing.',
      'HACER: Then I’ve brought you nothing.',
      'It is soup. She gives it to him anyway.',
    ],
    look: {
      name: 'the other chair',
      text: 'The cushion on Nuran’s chair is tied on at two corners. He cut the other two ties off himself, mending it, and she never let him forget.',
    },
  },

  'hl-3-plain': {
    scene: (s) => [
      'Half past five. The fifteenth.',
      freely(s, 'hl-2-plain')
        ? 'Osman comes down the street slowly, looking in other people’s windows first, to give him time.'
        : forced(s, 'hl-2-plain')
          ? 'Osman stops well short of the shutter, where nobody else can hear.'
          : 'Osman comes straight to the shutter. He has had eleven days to practise not mentioning it.',
      'OSMAN: Usta. Is my kettle mended?',
      'There is a kettle on the bench with Osman’s name on a ticket. It has been mended since January.',
    ],
    pencil: () => 'Nuran would offer him a chair. Talk about his stall.',
    yours: ['Say it before they ask.'],
    ready: 'He has turned to face Osman.',
    waiting: 'He is looking at the kettle.',
    said: () => ['HALIL: I haven’t got it. You’ll have one month on the last day of Ramadan.', ...kettle()],
    alone: () => [
      'HALIL: Leave the kettle. I haven’t got it, Osman. You’ll have one month on the last day of Ramadan.',
      ...kettle(),
    ],
    insisted: () => [
      'HALIL: I haven’t got it. One month, on the last day of Ramadan. Don’t ask me for more than that today.',
      'OSMAN: I asked for nothing. I asked about a kettle.',
      'HALIL: Take the kettle.',
      'Osman takes the kettle. He stands a moment with it in both arms, and goes.',
    ],
    undone: () => [
      'HALIL: The kettle. Yes. Sit, sit.',
      'They talk about the kettle. They talk about his stall, and the price of crates.',
      'OSMAN: And the other thing, Usta. I have to ask.',
      'HALIL: Soon.',
      'OSMAN: Soon is not a day of the month.',
      'HALIL: Soon.',
      'Osman takes his kettle. He pays for the repair in full, which is worse.',
    ],
    brief: {
      alone: () => [
        'Half past five. The fifteenth. Osman asks about his kettle.',
        'HALIL: Leave the kettle. I haven’t got it, Osman. You’ll have one month on the last day of Ramadan.',
        'Osman sits down on the step and stays for a while.',
      ],
      undone: () => [
        'Half past five. The fifteenth. Osman asks about his kettle.',
        'They talk about the kettle, and then about the rent.',
        'HALIL: Soon.',
        'OSMAN: Soon is not a day of the month.',
      ],
    },
    look: {
      name: 'the ticket',
      text: 'The ticket on the kettle is in Nuran’s hand. She wrote all the tickets. He has not taken in a repair since that he could find again.',
    },
  },

  'hl-3-call': {
    scene: (s) => [
      wentToClinic(s)
        ? 'A quarter past nine. He has the paper from the clinic in his hand. He has folded it in four and unfolded it.'
        : 'A quarter past nine. He has the nurse’s paper in his hand. He has folded it in four and unfolded it.',
      ...(freely(s, 'hl-2-call')
        ? ['SELIN: I’m not asking about tablets. Notice me not asking.', 'HALIL: Noticed.']
        : ['SELIN: Tablets?', 'HALIL: Yes.', 'As of tonight it is true. He does not say that part.']),
      'SELIN: Anything new?',
    ],
    pencil: () =>
      'Nuran would keep it from her until the holiday. The girl has been in that corridor too. They came out of it without her mother.',
    yours: ['Tell her the true thing.'],
    ready: PHONE_READY,
    waiting: 'He is folding the paper smaller.',
    said: (s) => told(s, false),
    alone: (s) => ['HALIL: Something new. Sit down, if you’re standing.', ...told(s, true)],
    insisted: (s) => [
      wentToClinic(s)
        ? 'HALIL: I went to the clinic. Pressure. It’s dealt with. That’s all there is.'
        : 'HALIL: I nearly fell. A nurse came. It’s dealt with. That’s all there is.',
      'SELIN: That’s all?',
      'HALIL: You wanted the true thing. That’s the size of it.',
      'SELIN: I didn’t want anything, Dad. I asked if there was anything new.',
      'She books the bus for the holiday while they are still on the phone. He can hear the keys.',
    ],
    refused: () => [...newspaper(), '*Good. Let her have the holiday first.*'],
    undone: () => [
      ...newspaper(),
      'Afterwards he puts the paper in the drawer with the string and the batteries.',
    ],
    look: {
      name: 'the paper',
      text: 'There is an older paper in the same drawer, from the same clinic, with Nuran’s name on it. He has never moved it. The new one goes on top.',
    },
  },
};

function clinic(s: Story): string[] {
  return [
    'DOCTOR: When did you last take the tablet?',
    'HALIL: My wife used to put it out.',
    'The doctor writes something down, and then stops writing.',
    'The cuff goes round his arm. The doctor reads it, and reads it again.',
    'DOCTOR: And before dawn? What did you have?',
    ...(freely(s, 'hl-3-table')
      ? [
          'HALIL: An egg. I sat down for it.',
          'DOCTOR: And to drink?',
          'HALIL: Tea.',
          'DOCTOR: Tea is not water.',
        ]
      : forced(s, 'hl-3-table')
        ? ['HALIL: An egg. Three bites.', 'DOCTOR: And to drink?', 'HALIL: Tea.', 'DOCTOR: Tea is not water.']
        : ['HALIL: I stood up for it.', 'DOCTOR: That is not a food.']),
    'DOCTOR: You went white because you are dry and you have hardly eaten. So no fast today. Drink this while I watch you.',
    'DOCTOR: And your blood pressure is high. The tablet is what keeps it down. Tonight, with water, and the same hour every day. Come back tomorrow, and we talk about fasting when it is down.',
    'RIZA, in the doorway: You told me the same on the phone, the year of my kidney. “A sick man makes up the day. A stubborn man makes work for his friends.”',
    'HALIL: I said that?',
    'RIZA: You were unbearable.',
  ];
}

function nurse(): string[] {
  return [
    'He leans the bicycle on the shutter and goes off fast. He comes back with a nurse from the clinic, who has brought her bag and her temper.',
    'NURSE: What did you drink before dawn?',
    'HALIL: Tea.',
    'The cuff goes round his arm, on the step, in front of the street. She reads it twice.',
    'NURSE: Tea is not water. You’re dry, that’s why you went white. No fast today. Drink this, all of it, I’m watching.',
    'NURSE: And your blood pressure is high. You have a tablet that keeps it down, and it can’t do it from the box. Tonight, with water. Tomorrow the doctor sees you on a chair, like a person, and the doctor says when you fast again.',
    'She writes it down and puts the paper in his shirt pocket herself.',
  ];
}

function glassSeen(first: string): string[] {
  return [
    first,
    'Hacer looks at the glass. She does not sit: there are two chairs, and she knows whose the other one is.',
    'HACER: Pressure?',
    'HALIL: Pressure.',
    'HACER: With me it’s knees. Eleven years since I fasted a whole month. I feed four students instead, and complain about the price.',
    'HACER: Drink it. It doesn’t work from the table.',
    'He drinks it. She talks about her left knee until the glass is empty.',
  ];
}

function kettle(): string[] {
  return [
    'Osman sits down on the step. It is the same step as this morning; it has had a busy day.',
    'OSMAN: One month. The last day.',
    'HALIL: And your kettle has been ready since January. I kept it so you’d have a reason to come that wasn’t the rent.',
    'OSMAN: I know. I’ve been boiling water in a pan.',
  ];
}

function told(s: Story, unprompted: boolean): string[] {
  const end = [
    'She breathes out.',
    'SELIN: I’m booking the bus for the holiday tonight. Not because of this.',
    'HALIL: No.',
    'SELIN: A bit because of this.',
  ];
  return wentToClinic(s)
    ? [
        unprompted ? 'HALIL: I went to the clinic today.' : 'HALIL: Yes. I went to the clinic today.',
        'The paper is loud in his hand.',
        'SELIN: Which corridor?',
        'HALIL: The same one. They’ve painted it.',
        'SELIN: What colour?',
        'HALIL: I don’t know. Not green.',
        ...end,
      ]
    : [
        unprompted
          ? 'HALIL: I nearly fell this morning. A nurse came to the shop.'
          : 'HALIL: Yes. I nearly fell this morning. A nurse came to the shop.',
        'The paper is loud in his hand.',
        'SELIN: Fell?',
        'HALIL: Nearly. Rıza was there. No fasting today, a tablet tonight, the doctor tomorrow.',
        'SELIN: And you’ll go. To the doctor.',
        'HALIL: Rıza says I will.',
        ...end,
      ];
}

function newspaper(): string[] {
  return [
    'HALIL: Nothing new here.',
    'The paper crackles.',
    'SELIN: What’s that noise?',
    'HALIL: The newspaper.',
    'SELIN: You’re reading the paper at this hour.',
    'HALIL: The sports.',
    'SELIN: You hate sports.',
    'HALIL: I’m reading it with hatred.',
  ];
}
