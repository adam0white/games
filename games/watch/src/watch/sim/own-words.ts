/**
 * Every villager's own lines. A line belongs to one person: the six founders have their own for each situation, and
 * everyone else draws from `ANY`, where a line is taken for the whole winter by the first who says it. Nobody says a
 * line again in the same winter while they have another for the same situation.
 *
 * Slots: {at} a wall, {home} the wall the house is behind, {x} another person, {him} and {he} for that person, {kids}
 * the children they look after ("my children Lena and Pell") with {are}, {beast} "a wolf" or "a thief". A line that
 * names a villager is only for while that villager is here, and one that names a child only while they are a child.
 */
import { HOME_CHILD_AGE } from './config.ts';
import { ageAt, isHere, personOf } from './people.ts';
import type { WatchState } from './state.ts';

export const SITUATIONS = [
  // The night, as told at dawn.
  'door',
  'scratch',
  'bitten',
  'down',
  'froze',
  'left-afraid',
  'left-tired',
  'left-pain',
  'left-cold',
  'slept',
  'sent',
  'shaken',
  'drove',
  'fear',
  'carried',
  'carrier',
  'home-kept',
  'home-crossed',
  'home-hurt',
  'home',
  'with',
  'against',
  'refused',
  'taken',
  'bell-away',
  'bell-bitter',
  'bell',
  'doze',
  'doze-lost',
  'cry',
  'woken',
  'lost',
  'quiet',
  'held',
  'off',
  'long',
  'pressed-left',
  'urged',
  'insisted',
  'at-dawn',
  // Asked about the night: more than they said at first.
  'ask-hurt',
  'ask-down',
  'ask-froze',
  'ask-left',
  'ask-slept',
  'ask-shaken',
  'ask-carrier',
  'ask-drove',
  'ask-doze',
  'ask-home',
  'ask-home-hurt',
  'ask-fear',
  'ask-quiet',
  // Asked about the body.
  'pain',
  'ache',
  'tired',
  'hides',
  'fit',
  // Asked about home.
  'alone',
  'ward',
  'small',
  'spouse',
  'cool',
  'cross',
  'baby',
  'grown',
  // Asked about keeping the Gate.
  'gate-yes',
  'gate-no',
  'gate-wait',
] as const;
export type Situation = (typeof SITUATIONS)[number];

type Lines = Partial<Record<Situation, readonly string[]>>;

const TAMAR: Lines = {
  door: ['They came in at my own door. I was slow to get up.'],
  scratch: [
    'A wolf had a taste of me at {at}. It did not care for it.',
    'Teeth marks, from {at}. I have had worse from a gate hinge.',
  ],
  bitten: [
    'The wolf at {at} got a proper hold of my leg. I do not say that lightly.',
    'It bit deep this time, at {at}.',
  ],
  down: [
    'I was knocked flat at {at}. At my age that is an insult.',
    'They put me on my back at {at}. I will remember the one who did it.',
  ],
  froze: [
    'My arms would not answer me at {at}. Thirty years, and they would not answer.',
    'I stood like a post at {at}. A post would have been more use.',
  ],
  'left-afraid': [
    'I did leave {at}. I will not dress it up.',
    'There were too many of them at {at}, and I stepped back.',
    'I gave ground at {at}. I have told others off for less.',
    'You will hear that I came down from {at}. It is true.',
  ],
  'left-tired': ['I had nothing left at {at}, so I came down.', 'My knees gave notice at {at}.'],
  'left-pain': ['The old hurt sent me down from {at}.'],
  'left-cold': [
    'I came down from {at} to warm my hands. A sling needs fingers.',
    'The wind found every hole in my coat at {at}. I came in.',
    'I was off {at} for a time. That is all I will say.',
    'I was gone from my place at {at}. Write it down if you must.',
  ],
  slept: [
    'I shut my eyes in my own bed. Even gates are shut sometimes.',
    'I took myself home from {at} before I fell off it.',
    'I had a whole sleep under my own roof. I am not proud of it.',
  ],
  sent: [
    'You ordered me to my bed. I went, and I grumbled.',
    'I slept because you told me to. I do not often do as I am told.',
  ],
  shaken: [
    'Something at {at} made my neck prickle.',
    'I did not like the sound of it at {at}.',
    'I will admit it once: {at} worried me.',
  ],
  drove: [
    'One came at {at}. It went home hungry.',
    'I put a stone on one at {at}. It will have a headache.',
    'I turned one back at {at}. Do not make a song of it.',
    'One less at {at}. My arm still knows its work.',
  ],
  fear: ['I do not trust {at}. Put your ear to the stones there.', 'If they break us, it will be at {at}.'],
  carried: [
    '{x} hauled me down like a sack of turnips. Tell {him} I said thank you.',
    'I had to be carried, and {x} did it. I said a few things on the way.',
  ],
  carrier: [
    'I got {x} down. {He} is heavier than {he} looks.',
    'I brought {x} in. You do not leave your own out there.',
  ],
  with: [
    '{x} stood next to me and kept quiet. That is how I like it.',
    'I had {x} at my side. I have had worse company.',
    '{x} watches properly. I did not have to look twice.',
  ],
  against: ['{x} and I do not get on, and a wall is a narrow place.', 'Put {x} somewhere else next time.'],
  refused: [
    'I kept away from {at}. I have my reasons, and they are old ones.',
    'You asked for {at}. I chose my own place.',
  ],
  taken: ['{x} was already at my place on {at}. I do not push.'],
  'bell-away': ['I heard the bell and my name. I was not where you wanted me.'],
  'bell-bitter': ['I rang that bell for years before you. Do not shout my name with it.'],
  bell: ['You called, and I was already standing there.'],
  doze: ['I closed my eyes at {at}, more than once. Put that in the book too.'],
  'doze-lost': ['I shut my eyes at {at}, and that was the night somebody got over it.'],
  cry: ['You rang for shadows. Ring for shadows often enough and nobody gets up.'],
  woken: ['The bell had me up before my feet knew about it.'],
  lost: [
    '{At} was climbed. I have looked at the marks, and I do not like them.',
    'Somebody climbed {at} tonight. In my day that meant extra work for everyone.',
    'We lost {at} for a while. Say it plainly.',
  ],
  quiet: [
    'Nothing came over {at}. I like a dull night.',
    'I have nothing to report from {at}, and I am glad.',
    '{At} gave me no trouble.',
  ],
  held: ['{At} held. So did I.', 'They tried {at} and it held.'],
  off: ['I did my share. I am going to sit down now.', 'Ask me after something hot.'],
  long: [
    'These nights were shorter when I was thirty.',
    'My eyes are full of sand this morning.',
    'I have stood longer nights than this one, but not many.',
  ],
  'pressed-left': ['You pushed me to take that post. Pushing does not keep a person there.'],
  urged: ['You asked twice for {at}. Once would have done.'],
  insisted: ['You gave me an order at {at}. I have given that order myself, and I know how it tastes.'],
  'at-dawn': [
    'When the sky turned I was at {at}.',
    'It was {at} that had me at the end.',
    'I ended up at {at}.',
    'I saw the sun come up from {at}.',
    'Morning found me at {at}.',
    'I gave {at} my last hour.',
  ],
  'ask-hurt': [
    'It took hold at {at} and would not let go until I hit it on the nose. Do not look at me like that. I can still throw.',
    'I saw it at {at} and thought I was quicker. I was quicker once.',
  ],
  'ask-down': [
    'One moment I had a stone in my hand at {at}. Then I was looking at the stars. I want to know who was watching the other side.',
  ],
  'ask-froze': [
    'I saw a man freeze on that wall when I was a girl. I called him a coward. Last night at {at} I understood him.',
  ],
  'ask-left': [
    'I left {at} because I judged I would lose. I have made that judgement twice in my life. I do not enjoy it.',
    'There is a moment at {at} when you count them and then count yourself. I did the sum and came down.',
  ],
  'ask-slept': ['I lay down for a moment. The moment had other ideas. It will not be said of me twice.'],
  'ask-shaken': [
    'It was the quiet at {at}, then one small stone falling. I have stood there for years and I still held my breath.',
  ],
  'ask-carrier': ['{x} wanted to stay out there. I did not ask what {he} wanted.'],
  'ask-drove': [
    'You wait at {at} until you are sure, and then you wait a little more. Then you throw. Nobody believes the second part.',
    'It looked at me over {at} and I looked back. I threw first.',
  ],
  'ask-doze': ['I slept on my feet at {at}. I used to send people home for that. You may send me.'],
  'ask-home': ['I went home from {at}. There is nothing there to guard, so I came to my senses.'],
  'ask-fear': ['{At} is where I would come over, if I were them. I have never told the young ones that.'],
  'ask-quiet': [
    'Nothing happened. People never thank you for a night when nothing happened.',
    'I listened to the snow. After some years you can hear when it is only snow.',
  ],
  pain: [
    'It is bad enough that I am telling you about it. Take that as a measure.',
    'I cannot hide this one. Do not tell the others.',
  ],
  ache: ['It complains on the stairs. So do I.', 'Yes, sore. Sore still throws.'],
  tired: ['I could sleep standing in the Gate with the Gate open.', 'Tired, yes. I was tired last year too.'],
  hides: [
    'Nothing is wrong with me. Look at something else.',
    'I am perfectly well, and you may stop staring at my leg.',
  ],
  fit: [
    'I can stand. Tell me where, and do not make a speech.',
    'I am sound. Old, but sound.',
    'Put me on the list. I am always on the list.',
  ],
  alone: [
    'There is one chair by my fire. I have never needed a second.',
    'My house is quiet. I talk to the kettle, and it is a good listener.',
    'I go home, I take off my boots, I put them where I can find them in the dark. That is all there is.',
  ],
  'gate-wait': ['I already have my hands full with that Gate.'],
};

const KIAN: Lines = {
  door: ['They got into our house. I had the broom. I only had the broom!'],
  scratch: [
    'The wolf got my sleeve at {at}, mostly my sleeve!',
    'It is only a nick, from {at}. Ada will want to see it.',
  ],
  bitten: [
    'It bit me! At {at}, right through the boot.',
    'I did not see the wolf at {at} until it had my leg. I shouted a word that Ada must not hear.',
  ],
  down: [
    'I was up at {at} and then I was on the ground. I do not know the part in between.',
    'Somebody hit me at {at}. Is there a lump? It feels like there is a lump.',
  ],
  froze: [
    'I told my legs to move at {at}. They did not listen to me.',
    'I just stood there at {at}. Please do not tell Tamar.',
  ],
  'left-afraid': [
    'I ran, at {at}. They were so close that I could smell them.',
    'I was brave at {at} for a bit. Then I was not.',
    'Sorry about {at}. My feet decided before I did.',
    'I got down off {at} fast. I think I jumped the last part.',
    'Their eyes shine at {at}. Nobody told me that their eyes shine.',
  ],
  'left-tired': [
    'I kept falling over my own feet at {at}, so I came down.',
    'I yawned so hard at {at} that I nearly fell off.',
  ],
  'left-pain': ['My leg hurt too much to stay up at {at}.'],
  'left-cold': [
    'I could not feel my toes at {at}. I only went down to find them again.',
    'I went down from {at} for a minute. It was a long minute.',
    'I know, I know, I was not at {at} the whole time.',
    'My nose was frozen at {at}. That is a real reason!',
    'I left {at} for a little while. I ran both ways.',
  ],
  slept: [
    'I only went home for a bit. I was going to come back, I really was.',
    'I lay down with my boots on. Next thing, morning.',
    'I fell into bed. I did not even take my hat off.',
  ],
  sent: [
    'You said go to bed, so I went. I was asleep before my second boot came off.',
    'Thanks for sending me home. I did not want to ask.',
  ],
  shaken: [
    'There was a noise at {at} and I bit my tongue.',
    'My heart was so loud at {at} that I thought they would hear it.',
    'I kept counting the trees from {at}. The number kept changing.',
  ],
  drove: [
    'Did you see? At {at}! I got one!',
    'I hit one at {at} and it ran. It ran from me!',
    'I saw a head come up at {at}. I threw everything I had, and one of them worked.',
    'Tell Ada I chased one off {at}. She will not believe me if I tell her.',
  ],
  fear: [
    'Please not {at} tonight. I will do double somewhere else.',
    'I keep dreaming about {at}. It is taller in the dream.',
  ],
  carried: [
    '{x} carried me. I said I could walk. I could not walk.',
    'If {x} had not come for me, I would still be lying there.',
  ],
  carrier: [
    'I got {x} down the steps. My arms are still shaking.',
    'I carried {x}! Well, half carried. {He} helped a bit.',
  ],
  'home-kept': [
    'There was {beast} below our house, so I went to my sister Ada. She was awake, under the table, with the good knife.',
    '{Beast} came up to {home}. I sat with my sister Ada. She is fine. She told me to sit still.',
    'It was {beast}, out past {home}. It went away. My sister Ada slept through it, and I did not.',
  ],
  'home-crossed': [
    '{Beast} got over {home}, right by us. I held the door shut. My sister Ada is not hurt.',
    'I heard {beast} come over {home}. It went for the grain, not for us. I put the bench against the door, and Ada sat on it.',
  ],
  'home-hurt': ['They hurt my sister Ada. I should have been there sooner.'],
  home: [
    'I ran home to my little sister, Ada. I had to look. I only had to look.',
    'I went back to Ada. You would too.',
    'I was with Ada for part of the night. She does not like the wind.',
  ],
  with: [
    '{x} was next to me, so I did not talk to myself so much.',
    'I was all right because {x} was there.',
    '{x} let me share the blanket. Do not write that down.',
  ],
  against: ['{x} sighs at everything I do. All night. Sigh.', 'Can I stand with somebody who is not {x}?'],
  refused: ['I never got to {at}. I could not make myself.', 'I know you said {at}. I went the other way.'],
  taken: ['{x} was in my place at {at}, so I did not know where to go.'],
  'bell-away': ['I heard you shout my name. I was already on the way down.'],
  'bell-bitter': ['Everybody heard you shout my name. Everybody!'],
  bell: ['I heard my name in the bell, and I stayed. Did you see that I stayed?'],
  doze: ['I fell asleep at {at}. Only small sleeps. A few of them.'],
  'doze-lost': ['I nodded off at {at}, and then they were over. I feel sick about it.'],
  cry: ['You rang and I ran up there with no hat, and there was nothing!'],
  woken: ['That bell! I thought the roof had come down.'],
  lost: [
    'They climbed right over {at}. I keep thinking about what I could have thrown.',
    'Somebody came over {at} and I could not stop it.',
    'There are claw marks or boot marks at {at}. I did not want to look closely.',
  ],
  quiet: [
    'Nothing came at {at}! I sang a bit. Quietly.',
    'It was so quiet at {at} that I counted my teeth.',
    'I had a good night at {at}. Is it bad to say that?',
  ],
  held: ['They tried {at} and they did not get in. Ha!', 'We kept them out at {at}. I helped. A bit.'],
  off: ['Can I go now? Ada will be up.', 'I am starving. Is anyone else starving?'],
  long: [
    'I think I can hear colours. Is that tired?',
    'I want to sleep until spring.',
    'My eyes keep closing while you talk. Sorry.',
  ],
  'pressed-left': ['You really wanted me to stay up there. I really tried.'],
  urged: ['You asked me again about {at}, so I thought it must matter.'],
  insisted: ['You did not give me a choice about {at}. I did it. I did not like it.'],
  'at-dawn': [
    'I was at {at} when it got light.',
    'In the end I ran up to {at}.',
    'I finished at {at}. Do not ask how.',
    'The sun came up and there I was, at {at}.',
    'I was up at {at} again by the end.',
    'Last of all I was at {at}.',
  ],
  'ask-hurt': [
    'It jumped. I did not know that they could jump like that. I keep looking at {at} and measuring.',
    'It hurt less than I thought, and then it hurt more. I held on to {at} so I would not fall on it.',
  ],
  'ask-down': ['I remember {at}, and snow in my mouth. Then somebody said my name. Who said my name?'],
  'ask-froze': [
    'I could see it. I had the stone ready. I was thinking about Ada, and who would make her breakfast, and I could not let go of the stone.',
  ],
  'ask-left': [
    'They came up at {at} so fast. I thought about who would walk Ada home if I did not. Then I was already on the steps.',
    'I wanted to stay at {at}. I want you to know that. Wanting did not help.',
  ],
  'ask-slept': ['I was up with Ada in the day, and then the watch. I ran out. I just ran out.'],
  'ask-shaken': [
    'I heard breathing at {at}, right next to me. It took me a while to work out that it was mine.',
  ],
  'ask-carrier': ['{x} kept saying leave me here. I talked the whole way so that I would not hear it.'],
  'ask-drove': [
    'I aimed at {at} like Tamar shows me, low and left. It works! I wanted to tell somebody at once, and there was nobody there.',
    'I threw from {at} and closed my eyes. Do not tell Tamar that I closed my eyes.',
  ],
  'ask-doze': ['I was pinching my arm at {at}. Look, it is blue. I still went under.'],
  'ask-home': [
    'So, {beast} was scratching about at {home}. I said to Ada that it was the wind. She said the wind does not have feet.',
    'I sat against our door until it went away. Ada counted to a thousand. She missed some out.',
  ],
  'ask-home-hurt': ['Ada did not even cry. I would have cried.'],
  'ask-fear': ['It is the end of {at}. Everyone says it is only a wall. They do not stand on the end of it.'],
  'ask-quiet': [
    'I made up a game. You guess which star goes out first. I lost.',
    'Nothing happened, and I was ready for it the whole time. That is tiring too.',
  ],
  pain: [
    'It really hurts. I did not want to say so in front of Ada.',
    'It is worse than I said. Can you look at it? No, do not look at it.',
  ],
  ache: ['It hurts on the stairs, so I hop.', 'It pulls a bit when I run. I can still run!'],
  tired: [
    'I am so tired that I put salt on my shoes instead of my egg.',
    'Tired. Very. But do not give my place away.',
  ],
  hides: ['I am fine, I am fine. I always stand like this.', 'No, nothing. I was just leaning.'],
  fit: [
    'I am ready! Where do you want me?',
    'I feel good. I had two breakfasts.',
    'I could run around the whole wall. Do you want to see?',
  ],
  ward: [
    'Ada is my little sister. She says that she is nearly grown. I am all she has, so I try to be home by dawn.',
    'Ada asked what a wall is for. I said that it is so we can sleep. She said, then why do you never sleep?',
    'I am teaching Ada to plait bread. It looks like a foot. She is proud of it.',
  ],
  'gate-yes': ['Me? Yes! I mean, yes. I would be careful.'],
  'gate-no': ['Not me. I would leave it open by mistake.'],
  'gate-wait': ['Can I ask Ada first?'],
};

const SAMIRA: Lines = {
  door: ['They were inside my house. I know every mark on that door, and now there is a new one.'],
  scratch: [
    'The wolf at {at} left three thin lines on my arm. I have painted thicker ones.',
    'A scratch, at {at}. It is red, and then it is brown by morning.',
  ],
  bitten: [
    'I saw the wolf coming at {at} long before it reached me. Seeing it did not help.',
    'It has bitten me badly. I kept looking at the colour on the snow at {at}.',
  ],
  down: [
    'There was a grey shape at {at}, and then only white.',
    'I fell at {at}. The sky was very large from there.',
  ],
  froze: [
    'I could see each hair on it at {at}, and I could not lift my hand.',
    'I looked and looked at {at}. I forgot that I had arms.',
  ],
  'left-afraid': [
    'I see further than the others. At {at} that meant I was afraid sooner.',
    'I saw their faces at {at}. I could not stay after that.',
    'I counted more shapes at {at} than I told anyone. Then I came down.',
    'I had to leave {at}. I thought of Lena and Pell asleep, and I left.',
    'I was frightened at {at}, and I will say so.',
  ],
  'left-tired': [
    'Everything at {at} had two edges. I had to come down.',
    'My eyes stopped working at {at}. They are the only reason you put me there.',
  ],
  'left-pain': ['It hurt to stand at {at}, so I stopped standing there.'],
  'left-cold': [
    'The cold made my eyes run at {at}. I could not see, so I was no use.',
    'I came down from {at} to thaw my eyelashes. You may laugh.',
    'I was away from {at} for a time. I should have told you.',
    'My hands went the wrong blue at {at}. I know my blues.',
    'I stepped down from {at}. I did go back up when I could.',
  ],
  slept: [
    'I went home and slept. I dreamed in yellow.',
    'I lay down beside Pell for a moment. It was not a moment.',
    'I gave up and slept. Tired eyes invent wolves.',
  ],
  sent: [
    'You sent me home to rest. I slept, and this morning the snow has colours again.',
    'You told me to go to bed, and I was glad that somebody had noticed.',
  ],
  shaken: [
    'Something moved at {at} where nothing should have moved.',
    'A shadow at {at} had the wrong shape. I am still thinking about it.',
    'I did not breathe much at {at}.',
  ],
  drove: [
    'I saw one before it saw me, at {at}. One stone was enough.',
    'It was only a darker piece of the dark at {at}. I threw at that, and it ran.',
    'I sent one away from {at}. I was as surprised as it was.',
    'I drove one from {at}. I can still see how it turned its head.',
  ],
  fear: [
    'I do not like how the light falls at {at}. There are too many places to hide.',
    'I look at {at} and I see things that are not there. Not yet.',
  ],
  carried: [
    '{x} carried me in. I remember the weave of {his} coat.',
    'I was looking up, and then {x} was in the way of the stars. I have never been so glad.',
  ],
  carrier: [
    'I brought {x} to the fire. {He} was as white as paper.',
    'I took {x} under the arms and did not look at the blood.',
  ],
  'home-kept': [
    'I saw {beast}, below {home}. It went along the wall and then away. {Kids} {are} well. I counted fingers, twice.',
    'There was {beast} near our house, at {home}. I stood between it and {kids}. It did not get in.',
    'I saw {beast} under {home}, so I went to {kids}. Pell asked if it had a name.',
  ],
  'home-crossed': [
    '{Beast} came over {home}, close to our door. It wanted the grain. {Kids} {are} not hurt, and that is the only thing I counted.',
    'I heard {beast} pass our window, inside {home}. I put my hand over Pell’s mouth. Nobody at home is hurt.',
  ],
  'home-hurt': ['One of mine is hurt. I was looking the wrong way.'],
  home: [
    'I was needed by {kids}. I would leave any wall for that.',
    'I heard a sound near the house and went to {kids}. It was enough to hear the breathing.',
    'I was at home with {kids} for part of it.',
  ],
  with: [
    '{x} stood beside me, and between us we could see the whole dark.',
    'I told {x} what I saw, and {he} believed me. That helps.',
    '{x} hummed. I did not mind.',
  ],
  against: [
    '{x} does not believe me when I point. It is tiring.',
    'I would see more if {x} were at another wall.',
  ],
  refused: [
    'I could not go to {at}. I had already seen too much of it.',
    'You wanted me at {at}. My feet took me somewhere else.',
  ],
  taken: ['{x} was standing in my place at {at}. I did not want to argue in the dark.'],
  'bell-away': ['I heard my name in the bell. I was with Lena and Pell in my mind already.'],
  'bell-bitter': ['You rang my name over the whole village. Lena asked me what I had done wrong.'],
  bell: ['The bell said my name, so I turned back to the dark and stayed.'],
  doze: ['My eyes closed at {at} without asking me. It happened again later.'],
  'doze-lost': ['I was the one with good eyes at {at}, and they were shut when somebody climbed it.'],
  cry: ['The bell rang, and I looked everywhere. There was only snow.'],
  woken: ['The bell pulled me out of a dream about the sea. I have never seen the sea.'],
  lost: [
    'One got over {at}. I have gone through it again and again, looking for the moment.',
    '{At} has a new mark. There is a long scrape on the wood, and I hate that I find it beautiful.',
    'We did not keep {at} closed. I saw the sack go.',
  ],
  quiet: [
    'At {at} the snow was blue, then grey, then almost green. Nothing else happened.',
    'I watched an owl from {at}. It had a better night than we did.',
    'I had no visitors at {at}. I looked at every tree and they were only trees.',
  ],
  held: [
    'They came to {at} and went away again. I watched them go until they were dots.',
    '{At} stayed ours. I could paint every minute of it.',
  ],
  off: [
    'I would like to look at something that is not dark.',
    'Let me sit. I will tell you when the shapes stop moving.',
  ],
  long: [
    'I see spots when I close my eyes, and when I open them.',
    'Everything has a pale edge this morning. That is what tired looks like.',
    'I have used up my eyes.',
  ],
  'pressed-left': ['I know how much you wanted me there. I did not stay, and I am sorry.'],
  urged: ['You asked again for {at}, so I looked at it for you all night.'],
  insisted: ['You insisted on {at}. I stood there, and I thought about that word.'],
  'at-dawn': [
    'The first light reached me at {at}.',
    'I watched the dark go pale from {at}.',
    'By sunrise I was at {at}.',
    'The last thing I saw of the night was from {at}.',
    'I was at {at} when the colours came back.',
    'At the end I was looking out from {at}.',
  ],
  'ask-hurt': [
    'It came low and from the left at {at}. I called out, but I called out to myself. Next time I will use the stone and not the voice.',
    'What I remember is its eye. It was brown. I had always painted them yellow.',
  ],
  'ask-down': ['I do not remember the blow at {at}. I remember thinking that nobody had covered the bread.'],
  'ask-froze': [
    'When I look hard at a thing I stop. At home that is how I paint. At {at} it is how people die.',
  ],
  'ask-left': [
    'At {at} I could see them deciding who would go first. They looked calm. That was what I could not stand.',
    'I ask myself if I left {at} for the children or for me. I do not have the answer yet.',
  ],
  'ask-slept': ['I had not slept in the day. Lena had a bad dream, and then Pell wanted the same one.'],
  'ask-shaken': [
    'There was a shape at {at} that stayed when the others moved. I was sure that it was a wolf. At sunrise it was a tree.',
  ],
  'ask-carrier': [
    'I have never seen {x} so quiet. I talked about colours so that {he} would be cross with me and stay awake.',
  ],
  'ask-drove': [
    'You do not look at the thing. You look beside it, and then it moves and you have it. I taught Lena that at {at}, in the daytime.',
    'It was at the edge of what I can see from {at}. I waited until I was sure it was not a child’s hat in the snow.',
  ],
  'ask-doze': ['I shut my eyes at {at} to rest them. I told myself I would count to ten. I remember four.'],
  'ask-home': [
    'I saw {beast} come along the wall. I stood in the doorway at {home} with the bread knife, and it looked at me, and it went on along the wall. Lena and Pell never saw it. I have not told them.',
    'There was {beast}, right at {home}. Pell said that it was only hungry. I wish that he did not know that word so well.',
  ],
  'ask-home-hurt': [
    'I washed it and I bound it, and I told a story about a brave knee. My hands were steady. They are not steady now.',
  ],
  'ask-fear': ['{At}. When I try to draw it, I draw it too dark.'],
  'ask-quiet': [
    'I looked for a colour with no name. It is there, just before dawn, for about as long as a breath.',
    'I could see our chimney from the wall. I looked at it more than I should have.',
  ],
  pain: [
    'It hurts so much that I see it. It is orange.',
    'It is very sore. I have been holding a smile for Lena all morning.',
  ],
  ache: [
    'It is sore, like a bruise that has not decided on its colour.',
    'It aches when I lift my arm. I can look out without lifting it.',
  ],
  tired: [
    'I need to rest my eyes. I keep seeing night in the corners.',
    'I am more tired than I look. I tried to thread a needle and laughed at myself.',
  ],
  hides: [
    'It is nothing. Please do not say anything in front of Lena.',
    'Nothing to see. I am only standing carefully.',
  ],
  fit: [
    'My eyes are clear today. Use them.',
    'I slept a little, and I can see the far trees again.',
    'My head is clear. Give me a wall with a long view.',
  ],
  small: [
    'Pell wants to know where wolves sleep. I said far away.',
    'Lena has begun to stand at the window when I leave. She thinks I do not see her. I see everything.',
    'Lena and Pell share one blanket. Each of them tells me that the other one takes it.',
  ],
  spouse: [
    'Idris warms my boots by the fire and says that he does not.',
    'Idris tells me what the trees are called, and I tell him what colour they are.',
  ],
  cool: ['Idris and I are both tired, and we are too polite about it.'],
  cross: ['Idris and I are not speaking much. I would rather talk about something else.'],
  'gate-yes': ['Yes. I would see them before they reached the road.'],
  'gate-no': ['No. I look too long at things, and a Gate needs someone quick.'],
  'gate-wait': ['Let me think. I would see my children even less.'],
};

const IDRIS: Lines = {
  door: ['They broke in on me at home. I built that door. I will build a better one.'],
  scratch: ['Wolf caught me at {at}. Bark is rougher.', 'I have a cut from {at}. It will close.'],
  bitten: [
    'The wolf at {at} bit like a saw. I will be slow for a while.',
    'It took a piece of my leg at {at}. I want it known that I took some of its fur.',
  ],
  down: [
    'I was felled at {at}. Like a tree, all at once.',
    'Something hit me at {at}, and my ears are still ringing.',
  ],
  froze: [
    'I stood there at {at} like a stump.',
    'My hands were on the rail at {at} and would not come off it.',
  ],
  'left-afraid': [
    'I came off {at}. A man knows when the branch will not hold him.',
    'I have no good story about {at}. I walked off.',
    'Too many at {at} for one pair of hands. I went.',
    'I walked away from {at}. Walked fast.',
  ],
  'left-tired': [
    'I was asleep on my feet at {at}, so I used the feet while I could.',
    'I had cut wood all day. {At} was more than I had left.',
  ],
  'left-pain': ['The leg would not carry me at {at}. I came down on the other one.'],
  'left-cold': [
    'My beard froze to my collar at {at}. I went in.',
    'I was gone from {at} for a bit. I am not a clock.',
    'I went down from {at} to stamp some blood into my feet.',
    'I took time off from {at}. I owe you some hours.',
  ],
  slept: [
    'Bed. An axe left out all night goes dull.',
    'I spent it in bed at home. Take it from my wood pile if you want payment.',
    'I was in bed. I will not call it something else.',
  ],
  sent: [
    'You told me to rest, so I rested. It was a sensible order.',
    'I was sent to bed like a boy, and I slept like one.',
  ],
  shaken: [
    'A branch cracked at {at}, and it was not a branch.',
    'I know the forest. I did not know what I heard at {at}.',
    '{At} made my skin creep.',
  ],
  drove: [
    'One got its hands over {at}. It went down again.',
    'I knocked one off {at}. Good stone, good throw, good night.',
    'One tried me at {at}. I swing heavier things than that for a living.',
    'I cleared one from {at}.',
  ],
  fear: [
    '{At} is rotten somewhere. I can feel it through my boots.',
    'I would sooner sleep in the forest than stand at {at} again.',
  ],
  carried: [
    '{x} got me down from there. That is a debt, and I pay debts.',
    'I am alive because {x} is stronger than {he} looks.',
  ],
  carrier: [
    'I put {x} over my shoulder. I have carried heavier, and liked it less.',
    'I fetched {x} in. {He} would not have lasted out there.',
  ],
  'home-kept': [
    '{Beast} was working along {home}, close to the house. I stood outside with the axe. {Kids} never woke.',
    'I went to see to {kids}. I met {beast}, at {home}. It looked at the axe and thought again.',
    'There was {beast} by {home}. I waited at my door until it was gone. {Kids} {are} whole.',
  ],
  'home-crossed': [
    '{Beast} got over {home}, a few steps from my door. It chose the granary. {Kids} {are} safe, so I can live with that.',
    'I was at home with {kids} when {beast} came over {home}. I had one hand on the bar and one on the axe.',
  ],
  'home-hurt': ['My child is hurt, and I was awake when it happened. Leave me alone for a while.'],
  home: [
    'I went home to {kids}. A wall is only there for what is behind it.',
    'I checked on {kids}. Then I checked again.',
    'I was at the house for part of the night, with {kids}.',
  ],
  with: [
    '{x} pulled {his} weight. I do not say that about many.',
    'I had {x} on the next stretch. No complaints.',
    '{x} and I split the night like a log.',
  ],
  against: ['{x} talks big. I kept one eye on {him}.', 'I would take a fence post over {x}.'],
  refused: [
    'I was not going to stand at {at}. You asked, and I answered with my feet.',
    'You said {at}. I said no. You were not near enough to hear it.',
  ],
  taken: ['{x} had my place at {at}. I am not going to lift {him} out of it.'],
  'bell-away': ['I heard you calling. I was busy leaving.'],
  'bell-bitter': ['I am not one of your dogs. Do not ring for me by name.'],
  bell: ['You rang for me. I had not moved.'],
  doze: ['I slept in pieces at {at}. Small pieces.'],
  'doze-lost': ['I was asleep at {at} around the time they came over. I will carry that one.'],
  cry: ['You woke the whole hill for a bush. A bush!'],
  woken: ['The bell got me up. I was holding a boot and did not know why.'],
  lost: [
    'Over {at} they came. I can raise it a hand higher, if I get the wood.',
    'We lost at {at}. Grain is only grain, but I hauled some of it.',
    '{At} was not high enough last night. Or I was not.',
  ],
  quiet: [
    '{At} was quiet. I sharpened the knife.',
    'Nobody tried {at}. Their bad luck. I was awake.',
    'Nothing at {at} but frost. Frost I can deal with.',
  ],
  held: ['They leaned on {at} and it did not give.', '{At} stood. I set some of those posts myself.'],
  off: ['I have wood to split. Ask me while I work.', 'There is not much to say, and I have said it.'],
  long: [
    'I could lie down on a woodpile and be happy.',
    'My back says that it was two nights.',
    'I have cut whole winters of wood with less effort.',
  ],
  'pressed-left': ['You leaned on me to stay. I bend, and then I go.'],
  urged: ['You asked hard for {at}. I gave you a night for it.'],
  insisted: ['You ordered me to {at}. It is done. Next time, ask.'],
  'at-dawn': [
    'I was on {at} at sunup.',
    'I finished the night at {at}.',
    'I worked my way round to {at} by the end.',
    'It was {at} at the finish.',
    'I stood the last of it at {at}.',
    'Daylight got me at {at}.',
  ],
  'ask-hurt': [
    'I have had saws slip and trees roll. This was different. A tree does not want to hurt you.',
    'It went for the same leg twice at {at}. Clever animal. I would have done the same.',
  ],
  'ask-down': [
    'I had one by the collar at {at}. I should have watched for the other one. You never turn your back on the second tree.',
  ],
  'ask-froze': ['I do not know what happened to me at {at}. I would rather you did not tell Samira.'],
  'ask-left': [
    'I had a choice at {at}, to be brave or to be at breakfast. I thought of Lena and Pell. I chose breakfast.',
    'I am strong. Everyone says so. At {at} last night it was no help at all.',
  ],
  'ask-slept': [
    'I was finished. I had been finished since noon. I should have said so at dusk, and I did not.',
  ],
  'ask-shaken': ['The trees went quiet behind {at}. All of them. They only do that for one reason.'],
  'ask-carrier': ['{x} told me to put {him} down. I told {him} to be quiet. It was a good talk.'],
  'ask-drove': [
    'It had both arms over the top at {at}. I was close enough to shake its hand. I did not shake its hand.',
    'I threw from {at} and missed. I threw again. People only tell you about the second one.',
  ],
  'ask-doze': [
    'I shut my eyes at {at}, and I was back in the forest with my father. He told me to wake up. So I did.',
  ],
  'ask-home': [
    'That was {beast}, at {home}. I have seen that kind before. They try the latch. I sat with my back to it and I felt it move, once.',
    'I heard {beast} outside. Pell was awake. He handed me the small axe, the one I made for him. I said thank you and I used the big one.',
  ],
  'ask-home-hurt': ['I do not have words for it. I have an axe, and I have tonight.'],
  'ask-fear': [
    'I think of {at} and I listen for a crack. A tree fell near me once, with no warning. It sounded like {at} does.',
  ],
  'ask-quiet': [
    'I planned a chair. Four legs, one back. I have the wood for three legs.',
    'Nothing came. I was almost sorry. Do not tell Samira.',
  ],
  pain: [
    'It is no splinter. I have tried to work, and I dropped the axe.',
    'It hurts like a split thumb, only everywhere.',
  ],
  ache: ['It is stiff. I will work it loose.', 'It grumbles. I grumble back.'],
  tired: ['I sat down to take off my boots, and I am still sitting.', 'I am worn down to the handle.'],
  hides: ['Leave it. I said leave it.', 'It is a splinter. A big one. Go and bother someone else.'],
  fit: [
    'I am in good order. Give me the side with the most work.',
    'Strong enough. I have already split the morning wood.',
    'Nothing broken. I checked.',
  ],
  small: [
    'Pell has buried my good hammer. He says that it was for the spring.',
    'Lena can tell an oak from an ash by the sound. I did not teach her. She just listens.',
    'I made Lena a bed and Pell slept in it. So I made another bed.',
  ],
  spouse: [
    'Samira painted the inside of the cupboard. I open it when I have had a bad day.',
    'I told Samira that I would fix the step. That was two winters ago. She steps over it.',
  ],
  cool: ['Samira is worn out, and I say the wrong things. So I chop.'],
  cross: ['Samira is angry with me, and she is probably right. That is all you will get.'],
  'gate-yes': ['If it needs doing, I will do it. I would fix those hinges first.'],
  'gate-no': ['No. I belong among trees. Find someone who likes doors.'],
  'gate-wait': ['I will think about it while I work. It may take a lot of wood.'],
};

const DANYAL: Lines = {
  door: [
    'They came into my house. I told them there was nothing here. It is true, but they did not believe me.',
  ],
  scratch: [
    'A wolf scratched me at {at}. I have washed it. Please see to the others first.',
    'It is a small wound, from {at}. Clean water will mend it.',
  ],
  bitten: [
    'I am afraid the wolf at {at} hurt me rather badly.',
    'The bite from {at} is deep. I have put cold water on it, and I have stopped looking at it.',
  ],
  down: [
    'I was hit on the head at {at}. When I woke, I was worried about the well, of all things.',
    'I went down at {at}, quite gently, I think. The ground was less gentle.',
  ],
  froze: [
    'At {at} I became very calm, and then I found that I could not move at all.',
    'I did nothing at {at}. I had time to act, and I did nothing.',
  ],
  'left-afraid': [
    'I went away from {at}. I had believed I was past being afraid.',
    'Forgive me. I was not steady at {at}.',
    'They were just below me at {at}. I walked down, and then I ran. Say what you like.',
    'I gave up my place at {at}. I will not make you drag it out of me.',
    'I would like to tell you that I was called away from {at}. Nobody called.',
  ],
  'left-tired': [
    'I could no longer tell {at} from my pillow. It seemed wise to come down.',
    'I felt my age at {at}, all of it.',
  ],
  'left-pain': ['I could not put my weight down at {at}. I am sorry for it.'],
  'left-cold': [
    'I went from {at} to break the ice on the well. It took longer than I said it would.',
    'I was cold at {at}, and I let that decide. It was a poor reason.',
    'I was not at {at} for part of the night. I ought to have sent word.',
    'I came in from {at} to drink something hot. I should have brought some back for the others.',
  ],
  slept: [
    'I went back to the house and lay down. The house was no warmer, but it was quieter.',
    'I slept. I do apologise. I woke ashamed and well rested.',
    'I gave in and went to lie down. I had stopped being useful to anyone.',
  ],
  sent: [
    'You sent me home to sleep. That was kind. It is a while since anyone told me to rest.',
    'I did as you said and went to bed. I slept without dreaming, and I am grateful.',
  ],
  shaken: [
    'I was uneasy at {at}. My hands were calm, so nobody noticed.',
    'There was a sound at {at} that I have decided not to describe.',
    'I do not startle easily. I startled at {at}.',
  ],
  drove: [
    'I turned one away at {at}. I hope it finds something to eat somewhere else.',
    'One came to {at}, and I was able to send it off.',
    'I threw a stone at {at}, and it seems that I can still aim.',
    'There was one at {at}. We disagreed, and it left.',
  ],
  fear: [
    'I would rather not stand at {at}. If you need me there, I will go.',
    'I find {at} harder than the others. I cannot give you a good reason.',
  ],
  carried: [
    '{x} carried me in, and would not hear a word of thanks. So I am telling you.',
    'I was a great weight for {x}. {He} did not mention it once.',
  ],
  carrier: [
    'I walked {x} to the hall. We stopped twice, and it was for my sake.',
    'I brought {x} to the hall. Someone did the same for me once.',
  ],
  with: [
    '{x} was beside me. We did not speak, and it was good company.',
    'I shared my bread with {x}. The night goes faster with bread.',
    'It was easier with {x} there. I had forgotten that it can be.',
  ],
  against: [
    '{x} and I have an old disagreement. It stood there between us.',
    'I was polite to {x} all night. It was hard work.',
  ],
  refused: [
    'I was never at {at}. I should have told you to your face.',
    'You asked me for {at}, and I went elsewhere. You may be angry.',
  ],
  taken: ['{x} was already at {at} in my place. There was no need to make two people cold.'],
  'bell-away': [
    'I heard the bell, and then my name. I had already gone too far to pretend that I had not left.',
  ],
  'bell-bitter': ['When you call a man by name in front of everyone, he hears it for days.'],
  bell: ['You called my name, and I raised my hand. You could not have seen it.'],
  doze: ['I slept a little at {at}, several times. Each time I woke I said good evening to nobody.'],
  'doze-lost': ['I had nodded off at {at} in the hour when they climbed it. I do not excuse it.'],
  cry: [
    'You rang, and nothing was there. I would rather that than the other way round, but the young ones are cross.',
  ],
  woken: ['The bell woke me, and for a moment I thought it was for a wedding.'],
  lost: [
    '{At} was crossed. I am sorry about the grain. I know how long each sack must last.',
    'Someone got over {at}. He was thin. I keep thinking about how thin he must be to come here.',
    'We did not stop them all at {at}.',
  ],
  quiet: [
    '{At} was peaceful. I thought about spring, and about pipes.',
    'Nothing crossed at {at}. The bucket rope creaked, and that was all the news.',
    'I had a good, empty night at {at}.',
  ],
  held: [
    'They came to {at} and were turned away. Nobody on our side is worse for it.',
    'We kept {at}. I was glad to be of use.',
  ],
  off: ['I will draw the water first. Then we can talk.', 'I am well enough. How are you?'],
  long: [
    'I found myself talking to the bell rope. It was that sort of night.',
    'I think I will sit before I fall.',
    'There is a particular hour, the one before dawn, that I would gladly give away.',
  ],
  'pressed-left': ['You asked me so strongly to hold that post. I did not keep faith with you.'],
  urged: ['You asked twice about {at}, so I understood that you were worried.'],
  insisted: ['You insisted on {at}, and I went. I would have gone for a please.'],
  'at-dawn': [
    'I was at {at} when the rooster started.',
    'I closed the night at {at}.',
    'At first light I was standing at {at}.',
    'I had come round to {at} by morning.',
    'My last hour was at {at}.',
    'You would have found me at {at} at daybreak.',
  ],
  'ask-hurt': [
    'I saw that it was thin, at {at}, and I waited a moment too long. My wife always said that I would feed a wolf if it asked nicely.',
    'I poured water over it and sang, so as not to shout. The song was not a good one either.',
  ],
  'ask-down': [
    'I had time to think, this is the one, then. And after that, no, the well rope needs changing. So here I am.',
  ],
  'ask-froze': [
    'I have been still like that once before, beside a bed. I did not expect to meet it again at {at}.',
  ],
  'ask-left': [
    'I have been trying to find a kinder word than ran. There is none. I ran, and it was from {at}.',
    'One of them looked straight at me at {at}. He looked like a man who had also had a bad year. I could not throw, and I could not stay.',
  ],
  'ask-slept': [
    'I told myself that nobody would miss an old man for an hour. Then I heard what the night had been like.',
  ],
  'ask-shaken': [
    'I kept hearing somebody draw water behind {at}. Nobody draws water at that hour. I am the one who draws the water.',
  ],
  'ask-carrier': ['{x} held on to my collar the whole way. I have not been held on to for a long time.'],
  'ask-drove': [
    'I called out first, at {at}. I said, please go. Then I threw. I thought it was fair to say it.',
    'I hit it, and it yelped, and I said sorry. Out loud. I hope nobody heard that at {at}.',
  ],
  'ask-doze': [
    'I dreamed at {at} that the well was full of stars. I was sorry to be woken, and then I was sorry that I had slept.',
  ],
  'ask-home': ['I went home to see that the lamp was out. It was out. It is always out.'],
  'ask-fear': [
    'You ask which wall, and it is {at}. From there you can see my own roof, with no smoke. I do not like to look at it for a whole night.',
  ],
  'ask-quiet': [
    'I listened to the well. Water moves under the ice, if you are patient. I have become very patient.',
    'I said all the names of the people I have drawn water for. It takes most of a night.',
  ],
  pain: [
    'I will be honest with you. It is very bad, and I am frightened of it.',
    'It hurts a great deal. Please do not give me anything that requires lifting.',
  ],
  ache: [
    'It is sore when I turn the winch. I turn it slowly.',
    'It aches, as things do. It will pass, as things do.',
  ],
  tired: [
    'I am weary. I put two cups on the table this morning, so you see how tired I am.',
    'I have not slept properly. It is a large bed.',
  ],
  hides: [
    'I am quite all right. I am only favouring this side today.',
    'Please do not trouble yourself. It is nothing that I cannot carry.',
  ],
  fit: [
    'I am well, thank you. Put me wherever somebody else would rather not be.',
    'I am rested. I could take a long watch tonight.',
    'I have no complaints. It feels strange to say so.',
  ],
  alone: [
    'I still lay the fire for two. It burns too hot for one.',
    'The house is tidy. It is too easy to keep tidy.',
    'I come home and say good evening. It is a habit. I do not mean to break it.',
  ],
  'gate-no': ['No, thank you. I have the well. One gate in the ground is enough for me.'],
};

const MERYEM: Lines = {
  door: ['They came through my door. I have drawn every way into this village, and I forgot my own house.'],
  scratch: [
    'The wolf at {at} only tore my map. And a little of me.',
    'It is a small scratch. I have marked where it happened, at {at}.',
  ],
  bitten: [
    'The wolf bit me at {at}. I can show you the exact stone.',
    'It got my leg at {at}. I thought that I had two more steps. I had measured it.',
  ],
  down: [
    'I was hit at {at}. There is a piece of the night that I cannot fill in.',
    'I do not know how I fell at {at}. I hate not knowing.',
  ],
  froze: [
    'I knew the way down from {at}. I knew it by heart. I could not take it.',
    'I could not move at {at}. I was counting, and I got stuck on one number.',
  ],
  'left-afraid': [
    'I got away from {at}. I had already worked out the quickest way down.',
    'Something was right under me at {at}. I was gone before I thought about it.',
    'They do not move in straight lines at {at}. I could not guess where they would be, so I went.',
    'I was scared at {at}. I am new here. I thought that everyone else would be less scared.',
    'I ran all the way from {at}. It is forty-one steps to the hall. I took about twenty.',
  ],
  'left-tired': [
    'I drew the same line three times at {at}. Then I knew I had to come down.',
    'I started to see roads in the snow from {at}. There are no roads there.',
  ],
  'left-pain': ['I could not stand on it at {at}, so I went down sitting.'],
  'left-cold': [
    'The ink froze at {at}, and then so did I.',
    'I went down from {at} to get warm, and I lost track of the time.',
    'I was not at {at} for all of it. I can show you when, if you want.',
    'I left {at} for a while. I thought that I would be back before you noticed.',
    'My fingers stopped bending at {at}.',
  ],
  slept: [
    'I was in bed again. I do it every time, I know. I am trying to do it later.',
    'I went to find my bed. I was so tired that I got lost on the way, and it is a small village.',
    'I was asleep at home. Please do not shout it from the wall.',
    'I was asleep early. I left a good drawing behind, if that helps.',
  ],
  sent: [
    'You told me that I could sleep. I was going to ask, but I did not know if I was allowed.',
    'I slept because you said that I could. Where I lived before, nobody said so.',
  ],
  shaken: [
    'There is something wrong with the ground beyond {at}. It moved.',
    'I jumped at every sound at {at}. I jumped at my own boots.',
    'I put a small cross on my map at {at}. It means, do not stand here alone.',
  ],
  drove: [
    'I hit one! At {at}! I was aiming at something else, but still.',
    'One ran off from {at}. I have drawn an arrow.',
    'I threw at {at} and it worked. I have no idea how to do it twice.',
    'I made one go away from {at}. My hands shook afterwards, not before.',
  ],
  fear: [
    'I have left {at} blank on my map. That should tell you something.',
    'I get a cold feeling when I look at {at}. I would like another wall, please.',
  ],
  carried: [
    '{x} carried me the whole way. I counted the steps, so I know how far it was.',
    'I did not think anyone would come for me. {x} came.',
  ],
  carrier: [
    'I got {x} to the hall. I took the short way, by the store.',
    'I carried {x}. I did not know that I could do that.',
  ],
  with: [
    '{x} showed me where to put my feet. I like {him}.',
    '{x} was there, so I only looked behind me twice.',
    'I asked {x} a lot of questions. {He} answered nearly all of them.',
  ],
  against: [
    '{x} does not think that I belong here. I could feel it all night.',
    'I would rather have had an empty space next to me than {x}.',
  ],
  refused: [
    'I was not at {at}. I said yes, and then I could not.',
    'I went somewhere else instead of {at}. I was afraid to tell you.',
  ],
  taken: ['{x} was standing at my place on {at}. I thought that I had read the plan wrong.'],
  'bell-away': ['I heard my name, and I hid. That is the truth.'],
  'bell-bitter': ['Please do not ring for me like that. I thought that I was in trouble.'],
  bell: ['You called my name, and I held on to the rail with both hands.'],
  doze: ['My head fell on to my drawing at {at}. Twice. There is a smear.'],
  'doze-lost': ['I fell asleep at {at}, and somebody got over. I want to go and hide.'],
  cry: ['The bell rang, and I looked for what you had seen. I did not find it. What did you see?'],
  woken: ['The bell woke me, and I stood up and hit the beam.'],
  lost: [
    'Somebody climbed over {at}. I have marked the place. It was lower than I had drawn it.',
    'One got across at {at}. I keep working out where I should have stood.',
    'They found a way over {at} that I had not found.',
  ],
  quiet: [
    'I finished the corner of my map at {at}. Nothing disturbed me.',
    'It was still at {at}. I drew eleven trees and one fox.',
    'I had {at} all to myself. I checked the same shadow about fifty times.',
  ],
  held: [
    'They tried {at}, and I was there, and they did not get in. I was there!',
    '{At} held. I have underlined it.',
  ],
  off: ['I would like to write it down before I talk about it.', 'May I sit? I am not used to this yet.'],
  long: [
    'I kept checking the moon. I think it stopped.',
    'I am too tired to know left from right. That is bad, for me.',
    'I have drawn a line under last night, and I am going to bed.',
  ],
  'pressed-left': ['You told me that it was important, and I still left. I know.'],
  urged: ['You asked me again for {at}. I thought, somebody thinks that I can do this.'],
  insisted: ['You said that I had to stand at {at}. I stood there. I did not draw anything all night.'],
  'at-dawn': [
    'When I could see my own hands again, I was at {at}.',
    'I can tell you exactly where I was at sunrise. I was at {at}.',
    'My night ended at {at}.',
    'I followed the wall round, and dawn came at {at}.',
    'I put the date down at {at}, so that is where I was.',
    'I got my bearings back at {at}.',
  ],
  'ask-hurt': [
    'It was on my left at {at}, then it was not on my left. I have thought of nothing else. I want to learn how they turn.',
    'I was not even frightened when it bit me at {at}. I was annoyed. That came later, the frightened part.',
  ],
  'ask-down': [
    'I was drawing the road when they hit me at {at}. The line goes straight off the page. I am going to keep that one.',
  ],
  'ask-froze': [
    'My grandfather said, when you are lost, stand still. I do not think that he meant at {at}, with a wolf.',
  ],
  'ask-left': [
    'I knew that if I left {at}, somebody else would have to stand there. I knew that, and I left. I do not know what to do with that.',
    'The others looked so sure. I thought that they would see me shaking at {at}. So I left before they could.',
  ],
  'ask-slept': [
    'I used to walk at night and sleep by day, when I was on the road. Here I am the wrong way round.',
  ],
  'ask-shaken': ['I had drawn a rock beyond {at}. Later the rock was nearer. I have rubbed it out.'],
  'ask-carrier': [
    '{x} asked me if I knew the way. I said that I know every way. It was the first time anybody here asked me that.',
  ],
  'ask-drove': [
    'I worked out where it would be in three steps from {at}, and I threw there. It is just a map that moves.',
    'When it ran from {at} I almost waved. I do not know why I am telling you this.',
  ],
  'ask-doze': [
    'I made the trees at {at} walk about in my head so that I would stay awake. They walked me to sleep.',
  ],
  'ask-home': ['I went home to fetch my notebook. I told myself that it was for the notebook.'],
  'ask-fear': [
    'I think about {at} a lot. The ground beyond it drops away, and I cannot see the bottom. I do not like a place with no bottom.',
  ],
  'ask-quiet': [
    'I measured the wall in hands. It is a lot of hands. Nobody has asked me how many.',
    'It was quiet, so I practised everyone’s names. I nearly have them all.',
  ],
  pain: [
    'It hurts too much to think in straight lines.',
    'It is worse than I told the others. Will I still be able to walk far?',
  ],
  ache: [
    'It hurts after forty steps. I have been testing it.',
    'It is swollen. I have wrapped it in an old map, a bad one.',
  ],
  tired: [
    'I am so tired that I wrote west on the east side.',
    'I slept badly. This house makes noises that I have not learned yet.',
  ],
  hides: ['No, I am fine. This is how I walk.', 'It is only stiff. Please do not send me away.'],
  fit: [
    'I am all right. I would like to try a different wall, to see the other side.',
    'I am ready for tonight. I have sharpened two pencils.',
    'I can go up tonight. I think I am getting better at it.',
  ],
  alone: [
    'I have a borrowed bed and a nail for my coat. Nobody has given me a nail before.',
    'I put my map on the wall. Now the room knows where it is.',
    'I hear other people’s doors at night. I am learning whose is whose.',
  ],
  'gate-yes': ['Me? I have only just come in through it. Yes. If you mean it.'],
  'gate-no': ['No. I am still finding out where everything is.'],
  'gate-wait': ['May I answer when I have been here a little longer?'],
};

/** The founders' own lines, by id. */
export const OWN_LINES: Readonly<Record<string, Lines>> = {
  tamar: TAMAR,
  kian: KIAN,
  samira: SAMIRA,
  idris: IDRIS,
  danyal: DANYAL,
  meryem: MERYEM,
};

/** For everyone who comes later. Whoever says a line first keeps it for the winter. */
export const ANY_LINES: Lines = {
  door: [
    'They got into my home. I met them at the door.',
    'I was hurt in my own house. I did not think that could happen.',
  ],
  scratch: ['The wolf at {at} only scratched me.', 'I was lucky with the wolf at {at}.'],
  bitten: [
    'That wolf at {at} had my leg. I can still feel its teeth.',
    'I was bitten at {at}, and it is bad.',
    'The wolf was quicker than me at {at}.',
  ],
  down: [
    'They knocked me flat at {at}. I don’t remember falling.',
    'I went down at {at}. When I woke, dawn had come.',
    'Something struck me at {at}. My head still hurts.',
  ],
  froze: ['I couldn’t move at {at}.', 'At {at} I just stopped. I’m sorry.'],
  'left-afraid': [
    'I couldn’t stay at {at}. They were too close.',
    'They were right under {at}, and I ran.',
    'I was too frightened to stay at {at}.',
    'I lost my nerve at {at}.',
    'I fled from {at}. I have no excuse.',
  ],
  'left-tired': ['I could barely stay awake at {at}, so I came down.', 'I was worn out at {at}. I left.'],
  'left-pain': ['My leg would not support me at {at}.'],
  'left-cold': [
    'I got down off {at}. I was very cold.',
    'The cold drove me off {at}.',
    'I was away from {at} for part of the night.',
    'I came down from {at} to warm up.',
  ],
  slept: [
    'I left {at} to go to bed.',
    'I couldn’t keep my eyes open. I went home to sleep.',
    'I went to bed early. I was no use to you.',
  ],
  sent: ['I went to bed when you told me to.', 'You let me sleep, and I needed it.'],
  shaken: [
    'I was frightened at {at}.',
    'I felt afraid while I stood at {at}.',
    'I heard something at {at} and it stayed with me.',
  ],
  drove: [
    'I drove one back at {at}.',
    'My sling drove one off at {at}.',
    'One came at {at}, and I stopped it.',
  ],
  fear: ['I am uneasy about {at}.', 'I dread standing at {at}.'],
  carried: ['{x} got me off the wall. I owe {him}.', 'I was brought in by {x}.'],
  carrier: ['Somebody had to get {x} down.', 'I helped to bring {x} in.'],
  'home-kept': [
    'There was {beast} near the house, at {home}. I stayed with {kids} until it left.',
    'I went to {kids} because {beast} was at {home}. We are all in one piece.',
  ],
  'home-crossed': ['{Beast} got over {home} near us. I kept {kids} behind me. Nobody at home was hurt.'],
  'home-hurt': ['They reached {kids}. I could not stop it.'],
  home: ['I looked in on {kids}. I’d go again.', 'I had to see {kids}, so I went home.'],
  with: ['{x} was beside me when they came. That helped.', 'Having {x} next to me made the watch easier.'],
  against: ['I kept watching {x} all night.', 'I do not trust {x} on the same wall.'],
  refused: ['I was not going to guard {at}.', 'I chose not to go to {at}.'],
  taken: ['{x} was already in my place at {at}.'],
  'bell-away': ['You rang the bell and called my name.'],
  'bell-bitter': ['I’m not a cow to be called with a bell.', 'Do not keep calling me by name.'],
  bell: ['I heard you call. I stayed at my post.', 'Your call kept me there.'],
  doze: ['I kept falling asleep at {at}.', 'My head kept dropping at {at}.'],
  'doze-lost': ['I fell asleep at {at}, and somebody climbed it.'],
  cry: ['If you ring at nothing, we stop listening.', 'The bell rang and there was nothing out there.'],
  woken: [
    'The bell woke me. My heart is still beating fast.',
    'I had just fallen asleep when the bell went.',
  ],
  lost: ['Somebody got over {at}.', 'We let one through at {at}.', 'They came over {at} last night.'],
  quiet: ['I had a quiet night at {at}.', 'Nothing came over {at} that I know of.'],
  held: ['{At} held last night.', 'They were turned back at {at}.'],
  off: ['I haven’t much to say about the watch.', 'I need a moment to sit down.'],
  long: ['It was a long night.', 'My eyes ache.', 'I could sleep a week.', 'The last hour was the longest.'],
  'pressed-left': ['I heard you ask for that post. I did not stay.'],
  urged: ['I guarded {at} because you asked me twice.'],
  insisted: ['I guarded {at} because you gave me no choice.'],
  'at-dawn': [
    'At dawn I was at {at}.',
    'I finished the watch at {at}.',
    'At the end of the night I was at {at}.',
    'I was on {at} this morning.',
    'My watch ended at {at}.',
    'I came down this morning from {at}.',
  ],
  'ask-hurt': [
    'It happened fast at {at}. I have been more careful since.',
    'I should have stood further back at {at}.',
  ],
  'ask-down': ['I only know what they told me about {at}. I was not awake for it.'],
  'ask-froze': ['I wanted to act at {at}, and nothing happened.'],
  'ask-left': [
    'I am ashamed of it. I should have stayed at {at}.',
    'I could not stand it at {at} any longer.',
  ],
  'ask-slept': ['I should have told you that I was so tired.'],
  'ask-shaken': ['I do not know what it was at {at}. That is the worst part.'],
  'ask-carrier': ['{x} was in a bad way. I am glad that I was near.'],
  'ask-drove': ['I waited for it to come close to {at}, and then I threw.'],
  'ask-doze': ['I tried to stay awake at {at}. I could not.'],
  'ask-home': ['There was {beast} at {home}. It did not reach us.'],
  'ask-home-hurt': ['I do not want to talk about it today.'],
  'ask-fear': ['I do not feel safe at {at}.'],
  'ask-quiet': ['There is not much to tell.', 'I walked up and down to keep warm.'],
  pain: ['It’s bad. I won’t lie to you.', 'It hurts a lot.'],
  ache: ['It aches, but I can still use it.', 'It is a little sore. I can manage.'],
  tired: ['I am very tired, that is all.', 'I need sleep more than anything.'],
  hides: ['There is no need to look at me like that.'],
  fit: [
    'I am fit enough to stand watch tonight.',
    'There is nothing wrong with me.',
    'I’m all right, only short of sleep.',
  ],
  alone: ['Nobody waits up for me. It’s easier that way.', 'It is only me at home.'],
  ward: ['I look after {kids}. I try to be home by dawn.'],
  small: ['The children ask where I go at night.', 'I want to be home before the children wake.'],
  spouse: ['{x} keeps the fire burning until I’m home.', 'I have {x}, so I have enough.'],
  cool: ['We are quiet people at home. {x} worries, I think.'],
  cross: ['{x} and I are not getting along just now.'],
  baby: ['{x} won’t sleep. Neither will I, these nights.', 'I have learned to rock {x} with one foot.'],
  grown: ['The children are grown. The house is too big now.'],
  'gate-yes': ['If you asked me, I would do the job well.', 'I would try if you chose me.'],
  'gate-no': ['Do not choose me. Ask someone steadier.', 'I am not sure I can manage the Gate.'],
  'gate-wait': ['I need time to think.', 'Ask me another day.'],
};

export interface Slots {
  at?: string;
  home?: string;
  x?: string;
  female?: boolean;
  kids?: string;
  /** Whether {kids} is more than one child. */
  many?: boolean;
  beast?: string;
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Fills a line's slots. A slot with a capital letter starts a sentence. */
export function fill(line: string, slots: Slots): string {
  const words: Record<string, string | undefined> = {
    at: slots.at,
    home: slots.home,
    x: slots.x,
    him: slots.female ? 'her' : 'him',
    he: slots.female ? 'she' : 'he',
    his: slots.female ? 'her' : 'his',
    kids: slots.kids,
    are: slots.many ? 'are' : 'is',
    beast: slots.beast,
  };
  return line.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const word = words[name.toLowerCase()];
    if (word === undefined) return whole;
    return /^[A-Z]/.test(name) ? capital(word) : word;
  });
}

function hash(text: string): number {
  let h = 0x811c9dc5;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}

const NAMED = ['tamar', 'samira', 'idris', 'ada', 'lena', 'pell'];
const CHILDREN = new Set(['ada', 'lena', 'pell']);

/** Whether everyone a line names is still here to be spoken of that way. */
function namesHold(s: WatchState, line: string): boolean {
  return NAMED.every((id) => {
    if (!new RegExp(`\\b${capital(id)}\\b`).test(line)) return true;
    const p = personOf(s, id);
    return !!p && isHere(s, p) && (!CHILDREN.has(id) || ageAt(p, s.minute) < HOME_CHILD_AGE);
  });
}

/**
 * What `who` says about a situation, without quotation marks, or null when there is nothing left to say that is not
 * someone else's line. Their own lines come first. Draws no random number: the choice follows the seed, the year and
 * the person. `s.spoken` keeps who said which line in which order this winter (`startWinter` empties it).
 */
export function ownWords(s: WatchState, who: string, situation: Situation, slots: Slots = {}): string | null {
  s.spoken ??= [];
  const spoken = s.spoken;
  const usable = (line: string) => !/\{\w+\}/.test(fill(line, slots)) && namesHold(s, line);
  const own = (OWN_LINES[who]?.[situation] ?? []).filter(usable);
  const shared = (ANY_LINES[situation] ?? []).filter(
    (line) => usable(line) && !spoken.some((x) => x.line === line && x.who !== who),
  );
  const said = (line: string) => spoken.findLastIndex((x) => x.line === line && x.who === who);
  const start = hash(`${s.seed}|${s.year}|${who}|${situation}`);
  const turn = (lines: readonly string[]) => lines.map((_, i) => lines[(start + i) % lines.length] as string);
  const all = [...turn(own), ...turn(shared)];
  // A new line if there is one, else the one they said longest ago.
  const line = all.find((l) => said(l) < 0) ?? all.sort((a, b) => said(a) - said(b))[0];
  if (line === undefined) return null;
  spoken.push({ who, line });
  return fill(line, slots);
}

/** What a founder answers from the wall at night. Anyone else's answer is told by the Keeper in plain words. */
export interface NightWords {
  hold: string;
  sit: string;
  eat: string;
  pray: string;
  freeze: string;
  carry: string;
  off: string;
  rest: string;
  scratch: string;
  bite: string;
  bitten: string;
  leg: string;
  hurt: string;
  tired: string;
  close: string;
  warned: string;
  clear: string;
}
export const NIGHT_WORDS: Readonly<Record<string, NightWords>> = {
  tamar: {
    hold: 'I am where I should be.',
    sit: 'I am sitting. My eyes are not.',
    eat: 'I am having a crust. Go on, I can hear and chew.',
    pray: 'A word with God. I will not be long.',
    freeze: 'Wait. My legs are not mine.',
    carry: 'Out of the way. I have someone here.',
    off: 'I am down off the wall. Do not ask now.',
    rest: 'I am getting my breath back.',
    scratch: 'It drew blood. It is a scratch.',
    bite: 'Here! On my leg! Throw something!',
    bitten: 'The bite is burning, but I am up.',
    leg: 'The leg is bad tonight.',
    hurt: 'I am hurt, and I am still here.',
    tired: 'I am tired to the bone.',
    close: 'Quiet. There is one close by.',
    warned: 'The scout pointed here, and I trust the scout. I hear nothing yet.',
    clear: 'Nothing out there. I would know.',
  },
  kian: {
    hold: 'I am here! I am watching.',
    sit: 'I am only sitting for a second. I can still see.',
    eat: 'I had bread in my pocket. Do you want half?',
    pray: 'I am saying the one that Ada taught me.',
    freeze: 'I cannot. I cannot move.',
    carry: 'I have got you, I have got you. Is it this way?',
    off: 'Yes, I am down here. I know, I know.',
    rest: 'Just one minute. Then I will go back up.',
    scratch: 'It is only a nick, honestly.',
    bite: 'Get it off! Get it off me!',
    bitten: 'That wolf bit me. It really did.',
    leg: 'My leg hurts a lot.',
    hurt: 'Something hurts. I do not want to look.',
    tired: 'I keep yawning. Talk to me.',
    close: 'There is something there. Right there!',
    warned: 'The scout said here, right? I do not see anything. Do you?',
    clear: 'I do not see anything. That is good, right?',
  },
  samira: {
    hold: 'I am looking.',
    sit: 'I can see as well from down here.',
    eat: 'I am eating with one hand, and looking with both eyes.',
    pray: 'I am asking for a short night.',
    freeze: 'I see it. I cannot lift my arm.',
    carry: 'Hold the light lower. I have to see the steps.',
    off: 'I am off the wall. I needed to be.',
    rest: 'I am resting my eyes.',
    scratch: 'It is a thin cut. It is hardly red.',
    bite: 'My leg! It is pulling my leg!',
    bitten: 'The wolf bit me. I keep seeing it.',
    leg: 'My leg throbs. I can still stand on it.',
    hurt: 'I have been hurt. Do not tell them at home.',
    tired: 'The dark has started to swim.',
    close: 'There, a little to the left. It is close.',
    warned: 'The scout saw tracks out here. I see snow, trees and no feet.',
    clear: 'I can see as far as the second row of trees. It is empty.',
  },
  idris: {
    hold: 'Still standing.',
    sit: 'I am sitting on my coat. It is a good wall for sitting.',
    eat: 'Cold meat. I have had worse dinners.',
    pray: 'Give me a moment. I am asking for something.',
    freeze: 'My feet have put down roots.',
    carry: 'I have the weight. You take the door.',
    off: 'I got down. There it is.',
    rest: 'I am leaning. It is not sleeping.',
    scratch: 'I have had worse from a bramble.',
    bite: 'It has me by the leg! Hit it!',
    bitten: 'It got its teeth in me. I will manage.',
    leg: 'The leg drags.',
    hurt: 'I took a knock. I am upright.',
    tired: 'I am running out, like a bad candle.',
    close: 'Something is breaking twigs, very near.',
    warned: 'The scout told us to mind this side. I hear no twigs.',
    clear: 'Only trees. I know them.',
  },
  danyal: {
    hold: 'Good evening. I am keeping a lookout.',
    sit: 'I have sat down, but I am paying attention.',
    eat: 'I am having a little bread. There is enough for two.',
    pray: 'I am being quiet with my thoughts.',
    freeze: 'Forgive me. I do not seem able to move.',
    carry: 'Gently now. We are nearly at the hall.',
    off: 'I have left my place. I am sorry.',
    rest: 'I am catching my breath, thank you.',
    scratch: 'It is nothing that water will not mend.',
    bite: 'It has hold of my leg. Please hurry.',
    bitten: 'I was bitten. I would not mind some help later.',
    leg: 'My leg is painful, I am afraid.',
    hurt: 'I am hurt, but look after the wall first.',
    tired: 'I am very weary tonight.',
    close: 'I believe we have company. Very close.',
    warned: 'We were told to expect them here. So far they are late.',
    clear: 'All is peaceful, as far as I can tell.',
  },
  meryem: {
    hold: 'I am at my mark.',
    sit: 'I am sitting down to draw this part.',
    eat: 'I am eating an apple. It is the size of the moon from here.',
    pray: 'I am saying my grandfather’s words for a long road.',
    freeze: 'I know where to go. I cannot go.',
    carry: 'I know the short way. Follow me.',
    off: 'I climbed down. I took the quick way.',
    rest: 'I am sitting until the steps stop moving.',
    scratch: 'It scratched me. I am more surprised than hurt.',
    bite: 'It has got my leg! What do I do?',
    bitten: 'I have been bitten. I did not know that it would feel hot.',
    leg: 'I cannot put my foot flat.',
    hurt: 'I think I am hurt. I do not know how much is a lot.',
    tired: 'I have lost count of the hours.',
    close: 'It was by the rock, and now it is not. It is near.',
    warned: 'This is the side with the tracks, is it not? I have been staring at it.',
    clear: 'Nothing has moved since I drew it.',
  },
};
