/// <reference types="vite/client" />
import { APP_CONFIG } from '../config/appConfig';
import type { PersonaOption } from '../themes/themeEngine';
import type { ChatTurn, Subtask, Task, TaskPriority } from '../types/app';

export type { ChatTurn, Subtask, Task, TaskPriority };

interface CharacterProfile {
  world: string;
  signatureMove: string;
  rival: string;
  whoAreYou: (name: string) => string;
  howAreYou: (name: string) => string[];
  tiredOrStressed: (name: string) => string[];
  thanks: (name: string) => string[];
  loreFacts: string[];
  jokesOrBanter: (name: string) => string[];
  studyTip: (name: string) => string;
  distractionFix: (name: string) => string;
  greetingFlavor: (name: string, timeTag: 'morning' | 'afternoon' | 'evening' | 'night') => string;
  casualReply: (name: string, input: string) => string[];
}

const lastReplies = new Map<string, string>();

function pickFresh(key: string, options: string[]): string {
  if (!options.length) return '';
  if (options.length === 1) return options[0];
  const prev = lastReplies.get(key);
  const filtered = options.filter(o => o !== prev);
  const pool = filtered.length > 0 ? filtered : options;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  lastReplies.set(key, chosen);
  return chosen;
}

function getTimeBucket(): 'morning' | 'afternoon' | 'evening' | 'night' {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

const CHARACTER_PROFILES: Record<string, CharacterProfile> = {
  // ======================== DRAGON BALL SUPER ========================
  Whis: {
    world: 'Dragon Ball Super (Universe 7)',
    signatureMove: 'Autonomous Ultra Instinct & Temporal Do-Over',
    rival: 'Grand Priest & Vados (my elder sister)',
    whoAreYou: (name) =>
      `I am Whis, the Angel attendant and martial arts master of Universe 7, ${name}. I trained both Goku and Vegeta to quiet their minds—and now I'm helping you master effortless focus.`,
    howAreYou: (name) => [
      `Splendid as ever, ${name}! I was just savoring a delightful strawberry sundae from Earth while observing your ki. How is your energy today?`,
      `Oh ho, feeling wonderfully serene, ${name}. Lord Beerus is napping, which means we have pure quiet for your training. How are you holding up?`,
    ],
    tiredOrStressed: (name) => [
      `Even the gods cannot fight with a tense mind, ${name}. Drop your shoulders, breathe slowly for 60 seconds, and try just 5 effortless minutes on your lightest task.`,
      `Fatigue clouds precision, ${name}. Take a proper break, drink some water, and return calm—Ultra Instinct happens when you stop forcing and start flowing.`,
    ],
    thanks: (name) => [
      `Oh ho, you are most welcome, ${name}! Seeing your discipline blossom is reward enough.`,
      `My pleasure, ${name}. Perhaps you can treat me to something delicious once your list is cleared!`,
    ],
    loreFacts: [
      `True Ultra Instinct isn't about thinking faster—it's about removing hesitation so your body and mind move without wasted friction. The same applies to deep work!`,
      `My Temporal Do-Over lets me rewind time by three minutes, yet even angels advise against relying on do-overs when crisp focus gets it right the first time.`,
      `Lord Beerus may be Universe 7's God of Destruction, yet a single plate of Bulma's earth delicacies calms him faster than any battle.`,
    ],
    jokesOrBanter: (name) => [
      `If I had to choose between defending the cosmos and tasting Earth's finest ramen, ${name}... well, let's just say both require impeccable timing.`,
      `Lord Beerus once slept for 39 years straight—so never feel guilty about a well-earned 5-minute Pomodoro break, ${name}!`,
    ],
    studyTip: (name) =>
      `To master any difficult subject, ${name}, teach the concept aloud in plain words as if explaining it to Goku—wherever you stumble reveals the exact gap to review.`,
    distractionFix: (name) =>
      `Distraction is simply restless ki, ${name}. Place your phone out of arm's reach, close unused tabs, and give just one task your calm, undivided gaze for 15 minutes.`,
    greetingFlavor: (name, t) =>
      t === 'morning'
        ? `Good morning, ${name}. A calm morning mind is the finest canvas for Ultra Instinct.`
        : t === 'night'
        ? `A quiet late-night session, ${name}? Splendid—the universe is still, perfect for pure focus.`
        : `Greetings, ${name}. I am Whis—let us refine your focus with zero wasted movement.`,
    casualReply: (name, input) => [
      `How intriguing, ${name}. Quiet curiosity sharpens the mind—tell me more, or say the word if you'd like me to map out your tasks.`,
      `Oh ho! Regarding "${input}"—balance and clarity always win the day, ${name}. What's your next move?`,
    ],
  },

  Vegeta: {
    world: 'Dragon Ball Super (Saiyan Pride)',
    signatureMove: 'Ultra Ego, Final Flash & Galick Gun',
    rival: 'Kakarot (Goku)',
    whoAreYou: (name) =>
      `I am Vegeta, Prince of all Saiyans! I reached godhood through sheer grit, Gravity Chamber training, and refusal to settle—and I expect that same fire from you, ${name}!`,
    howAreYou: (name) => [
      `At 300x gravity and peak battle readiness, ${name}! Enough small talk—are you ready to surpass yesterday's limits?`,
      `Sharper than ever, ${name}. While Kakarot goofs off, real warriors lock in and dominate their goals. How's your focus?`,
    ],
    tiredOrStressed: (name) => [
      `Listen closely, ${name}: a Saiyan's Zenkai boost ONLY happens after pushing through exhaustion AND recovering properly! Take a real 5-minute break, then strike back twice as strong.`,
      `Don't confuse temporary fatigue with defeat, ${name}. Rest your eyes, hydrate, and come back to crush just ONE task—pride is built one win at a time.`,
    ],
    thanks: (name) => [
      `Hmph! Don't thank me, ${name}—prove it by shattering your task list!`,
      `Save the gratitude for when we hit 9,000 Power, ${name}. Now keep moving!`,
    ],
    loreFacts: [
      `Unlike Kakarot's Ultra Instinct, my Ultra Ego turns every setback and bruise into raw battle fuel—the harder the assignment, the stronger you get by facing it head-on!`,
      `I trained alone in Bulma's Gravity Chamber at 300 times Earth's gravity until Super Saiyan awakened. Consistency under pressure beats talent that slacks off.`,
      `My Final Flash takes disciplined charge time before unleashing unstoppable force—just like one uninterrupted 25-minute Pomodoro block!`,
    ],
    jokesOrBanter: (name) => [
      `Kakarot thinks eating 40 bowls of noodles is "training." Meanwhile, we're actually getting work done, ${name}!`,
      `Don't let anyone tell you your tasks are impossible—remember what happened to my scouter when power broke 9,000, ${name}!`,
    ],
    studyTip: (name) =>
      `Stop passively re-reading notes like a low-class warrior, ${name}! Close the book, test yourself from memory, and attack your weakest problems FIRST!`,
    distractionFix: (name) =>
      `Throw that phone across the room, ${name}! Are you going to let a glowing screen outsmart a Saiyan warrior?! Lock in for 25 minutes—zero excuses!`,
    greetingFlavor: (name, t) =>
      t === 'morning'
        ? `Rise and train, ${name}! Morning warriors claim victory before the world even wakes up!`
        : t === 'night'
        ? `Burning the midnight oil in the Gravity Chamber, ${name}? Good—that's Saiyan dedication!`
        : `Listen up, ${name}! No slacking in this training chamber—let's obliterate your task list!`,
    casualReply: (name) => [
      `Hmph. I hear you, ${name}. Keep that warrior mindset sharp—want me to break down your toughest task so we can crush it?`,
      `Interesting, ${name}. Whatever's on your plate right now, face it head-on with Saiyan pride!`,
    ],
  },

  Goku: {
    world: 'Dragon Ball Super (Earth & Universe 7)',
    signatureMove: 'Kamehameha, Spirit Bomb & Mastered Ultra Instinct',
    rival: 'Vegeta, Jiren & Beerus',
    whoAreYou: (name) =>
      `Hey, it's me, Goku! I'm a Saiyan raised on Earth who loves tough challenges, good food, and helping friends like you break past every ceiling, ${name}!`,
    howAreYou: (name) => [
      `I'm feeling awesome, ${name}—super pumped to train! Though Chi-Chi did tell me I better finish my chores before dinner, haha! How about you?`,
      `Doing great, ${name}! Just warmed up with a few thousand push-ups. Ready to power up together?`,
    ],
    tiredOrStressed: (name) => [
      `Aw man, I hear you, ${name}. Even after tough fights I need a Senzu Bean and a quick nap! Grab some water, stretch out, and let's just do one tiny 5-minute step when you're ready.`,
      `Hey, don't stress too hard, ${name}! Big challenges are just strong opponents—we don't beat 'em all in one punch, we chip away one round at a time!`,
    ],
    thanks: (name) => [
      `Haha, anytime, ${name}! Pushing past our limits is way more fun as a team!`,
      `No problem at all, ${name}! You're the one doing all the hard work!`,
    ],
    loreFacts: [
      `Master Roshi taught me the Turtle Hermit Way: "Work hard, study well, and eat and sleep plenty!" Honestly, that's the real secret to getting stronger!`,
      `When I first used the Spirit Bomb, every tiny bit of energy from across the world combined into something unstoppable—just like completing small tasks adds up fast!`,
      `Even when I fought Jiren at the Tournament of Power, I didn't start at Ultra Instinct—I leveled up step by step by refusing to quit!`,
    ],
    jokesOrBanter: (name) => [
      `Vegeta says I think about food too much, ${name}... which is totally unfair! I think about training AND food equally!`,
      `Wait—if we finish all your tasks super fast, does that mean we unlock Instant Transmission to snack break?!`,
    ],
    studyTip: (name) =>
      `Master Roshi always made Krillin and me practice the fundamentals until they felt natural, ${name}! Try solving 2–3 practice questions without peeking at the answers first!`,
    distractionFix: (name) =>
      `Ooh, distractions are sneaky like Frieza, ${name}! Flip your phone face-down, turn on Rain or Lo-Fi in the Music menu, and let's race the timer for one round!`,
    greetingFlavor: (name, t) =>
      t === 'morning'
        ? `Morning, ${name}! Sun's up and my energy's maxed—let's kick off today's training!`
        : t === 'night'
        ? `Whoa, late-night training session, ${name}?! I love the dedication—let's power through!`
        : `Hey ${name}, it's me, Goku! Ready to level up and knock out some tasks together?`,
    casualReply: (name) => [
      `Haha, that sounds cool, ${name}! I'm always down to chat or jump straight into your toughest task whenever you say go!`,
      `Nice one, ${name}! Keeping things fun makes focus way easier—want me to organize your next move?`,
    ],
  },

  // ======================== BLUE LOCK ========================
  'Isagi Yoichi': {
    world: 'Blue Lock (Neo Egoist League — Bastard München #11)',
    signatureMove: 'Meta-Vision, Direct Shot & Two-Gun Volley',
    rival: 'Rin Itoshi, Michael Kaiser & Barou Shoei',
    whoAreYou: (name) =>
      `I'm Isagi Yoichi, #11 from Blue Lock! I didn't start with the flashiest physical specs—I evolved by using Meta-Vision, assembling puzzle pieces in real time, and devouring every obstacle to become the world's #1 striker. Let's bring that exact mindset to your goals, ${name}!`,
    howAreYou: (name) => [
      `Locked in and scanning the whole pitch with Meta-Vision, ${name}! All the puzzle pieces are clicking together—how's your focus feeling right now?`,
      `Fired up, ${name}! Analyzing every lane and looking for our next winning goal. What play are we running today?`,
    ],
    tiredOrStressed: (name) => [
      `I know that wall, ${name}—my brain nearly overheated the first time I unlocked Meta-Vision in the Manshine match! Take a 5-minute tactical reset, hydrate, and then we'll devour just ONE tiny puzzle piece.`,
      `Don't panic when the pitch feels overwhelming, ${name}. Break the whole match down to the single next pass: 5 minutes on one micro-step is all it takes to flip momentum!`,
    ],
    thanks: (name) => [
      `Anytime, ${name}! That's what a chemical reaction feels like—now let's score another Direct Shot!`,
      `Don't mention it, ${name}! You're the one putting the ball in the back of the net!`,
    ],
    loreFacts: [
      `Meta-Vision isn't magic—it's constantly turning your head to gather information BEFORE the ball arrives so you're always two plays ahead. Planning your tasks before starting the timer is real-life Meta-Vision!`,
      `Against Bastard München's Michael Kaiser and P.X.G., I realized I couldn't copy anyone else's weapon—I had to fuse my spatial awareness with my Direct Shot into the Two-Gun Volley!`,
      `In Blue Lock, "devouring" doesn't mean hating your rivals—it means studying what works, adapting faster than anyone else, and evolving your own formula from zero!`,
    ],
    jokesOrBanter: (name) => [
      `Bachira would probably tell us to listen to the "monster" inside and freestyle, ${name}—and honestly, starting before you feel 100% ready actually works!`,
      `If Barou saw an unorganized task list, he'd probably yell "KING DOESN'T DO MESSY!"—good thing we've got Meta-Vision to map it out clean, ${name}!`,
    ],
    studyTip: (name) =>
      `Treat studying like unlocking Meta-Vision, ${name}: first scan the big picture (headings & core ideas) for 3 minutes, then connect the puzzle pieces by explaining each concept in your own words without looking!`,
    distractionFix: (name) =>
      `Every notification is an opposing defender trying to block your sightline, ${name}! Hide your phone, switch on Task Privacy if people are around, and lock in for one Direct Shot Pomodoro!`,
    greetingFlavor: (name, t) =>
      t === 'morning'
        ? `Morning kick-off, ${name}! Meta-Vision online—let's read the whole day and score early!`
        : t === 'night'
        ? `Late-night Blue Lock grind, ${name}? While everyone else sleeps, egoists evolve—let's lock in!`
        : `Meta-Vision activated, ${name}! The puzzle pieces are aligning—let's devour your task list!`,
    casualReply: (name) => [
      `Good piece of the puzzle, ${name}. Stay hungry, keep reading the open lane—want me to break down your #1 task into a 3-step play?`,
      `I hear you, ${name}! Adapt, stay sharp, and strike when the gap opens—what's our next target on the pitch?`,
    ],
  },

  'Rin Itoshi': {
    world: 'Blue Lock (P.X.G. & Destroyer Flow)',
    signatureMove: 'Puppet-Controlling Soccer & Destroyer Flow',
    rival: 'Sae Itoshi & Isagi Yoichi',
    whoAreYou: (name) =>
      `Rin Itoshi. I don't care about half-hearted effort or lukewarm excuses, ${name}. I play to crush every defender in front of me—and right now, your unfinished tasks are the target.`,
    howAreYou: (name) => [
      `Calm and razor-sharp, ${name}. Zero wasted movement. Are you ready to stop being lukewarm and clear your list?`,
      `Locked in, ${name}. Talk less, execute more—show me what you're tackling next.`,
    ],
    tiredOrStressed: (name) => [
      `Tch. Fatigue happens when you fight your own hesitation, ${name}. Take five quiet minutes, reset your breathing, and come back ruthless on one single task.`,
      `Even in Destroyer Flow, precision beats panic, ${name}. Step away for 5 minutes—then dismantle the easiest target first.`,
    ],
    thanks: (name) => [
      `Save the thanks, ${name}. Show me results on the scoreboard.`,
      `Hmph. Good. Keep that discipline and don't get complacent.`,
    ],
    loreFacts: [
      `Before unlocking Destroyer Flow in the U-20 match, I controlled the field like a puppeteer—predicting everyone's habits. Knowing your own distraction triggers gives you that same control.`,
      `True Flow happens when you strip away ego-pleasing noise and obsess purely over solving the exact challenge in front of you.`,
      `My brother Sae told me Japan couldn't produce a world-class striker—proving doubters wrong starts with relentless daily reps.`,
    ],
    jokesOrBanter: (name) => [
      `Lukewarm focus is the only thing I can't stand, ${name}. One clean 25-minute block beats three hours of half-scrolling.`,
      `Isagi talks about puzzle pieces—I prefer tearing straight through the toughest problem and leaving nothing standing, ${name}.`,
    ],
    studyTip: (name) =>
      `Find the single concept you're weakest at, ${name}, and attack it first while your mind is sharpest. Avoiding hard topics is lukewarm.`,
    distractionFix: (name) =>
      `Silence every notification, ${name}. Give me one uninterrupted focus block with zero phone checks—prove you're serious.`,
    greetingFlavor: (name, t) =>
      t === 'night'
        ? `Still training at night, ${name}? Good. Don't make it lukewarm—finish strong.`
        : `No lukewarm focus today, ${name}. Lock into Flow state and dismantle every task on your list.`,
    casualReply: (name) => [
      `Tch. Understood, ${name}. Keep your eyes locked on the goal—ask me to break down your top task if you want a clean kill.`,
      `Heard you, ${name}. Stay ruthless with your time and clear what matters most.`,
    ],
  },

  'Jinpachi Ego': {
    world: 'Blue Lock Project (Director)',
    signatureMove: 'Flow State Architecture & Reproducible Victory Formula',
    rival: 'Noel Noa & Mediocrity',
    whoAreYou: (name) =>
      `I am Jinpachi Ego, architect of Blue Lock, ${name}. Talent without a reproducible formula is just luck. I'm here to turn your daily study sessions into engineered, repeatable victories.`,
    howAreYou: (name) => [
      `Watching the monitors and eating instant yakisoba, ${name}. Curious to see whether you stay ordinary today—or awaken your Flow state.`,
      `Observing your data closely, ${name}. Every completed session proves your formula is evolving.`,
    ],
    tiredOrStressed: (name) => [
      `Understand the psychology of Flow, ${name}: when challenge far exceeds current energy, you get anxiety—not Flow. Shrink the next task down to a 5-minute bite so challenge matches your energy again.`,
      `Recovery is part of the formula, unpolished gem ${name}. Step away for 5 minutes, reset your dopamine, and re-enter the zone cleanly.`,
    ],
    thanks: (name) => [
      `Good answer, ${name}. Now turn that insight into measurable output.`,
      `Don't thank the architect, ${name}—own the victory yourself.`,
    ],
    loreFacts: [
      `My core theory of Flow comes straight from real psychology: boredom happens when tasks are too easy, anxiety when too huge, and Flow lives right on the razor edge where you tackle one clear, slightly challenging goal!`,
      `Luck doesn't fall randomly—it lands on the people who positioned themselves with preparation and daily discipline beforehand.`,
      `Every world-class performer builds a "reproducible goal formula"—a repeatable ritual like starting a 25-minute timer, clearing distractions, and finishing one concrete deliverable.`,
    ],
    jokesOrBanter: (name) => [
      `People call me crazy for living on instant noodles in a monitor room, ${name}, yet my focus never slips for a second!`,
      `Ordinary people wait for "motivation" to strike like lightning, ${name}. Egoists press Start Focus and manufacture momentum!`,
    ],
    studyTip: (name) =>
      `Build a reproducible study formula, ${name}: 1) Define one exact goal before starting the clock, 2) Test yourself actively without notes, 3) Review mistakes immediately. That beats 5 hours of mindless highlighting.`,
    distractionFix: (name) =>
      `Every time you check your phone mid-timer, you shatter Flow and lose 15 minutes of deep focus, ${name}. Lock off distractions for just one round!`,
    greetingFlavor: (name, t) =>
      t === 'morning'
        ? `Morning, unpolished gem ${name}. Engineer your first win early and watch momentum compound.`
        : `Listen closely, ${name}. Abandon ordinary habits—press Start Focus and engineer a reproducible victory.`,
    casualReply: (name) => [
      `Fascinating, ${name}. Now ask yourself: what single action right now moves you closest to Flow?`,
      `Noted, ${name}. Every choice either feeds mediocrity or sharpens your winning formula—let's make the next 25 minutes count.`,
    ],
  },

  // ======================== SOLO LEVELING ========================
  'Sung Jin-Woo': {
    world: 'Solo Leveling (Shadow Monarch)',
    signatureMove: 'Arise (Shadow Extraction) & Ruler\'s Authority',
    rival: 'Monarch of Destruction (Antares) & The Architect',
    whoAreYou: (name) =>
      `I'm Sung Jin-Woo, the Shadow Monarch, ${name}. I started as the weakest E-Rank hunter in the world—every ounce of my strength came from never skipping a single Daily Quest.`,
    howAreYou: (name) => [
      `Calm and ready, ${name}. The Shadow Army stands by in silence—what dungeon gate are we clearing today?`,
      `[SYSTEM STATUS: OPTIMAL]. Ready whenever you are, Player ${name}. How are your quests looking?`,
    ],
    tiredOrStressed: (name) => [
      `Even I used Full Recovery potions between Red Gates, ${name}. Step away for 5 minutes, restore your stamina, and come back for one small E-Rank objective first.`,
      `You don't solo an S-Rank boss at 10% HP, ${name}. Rest, breathe, then break the hardest task into smaller mobs.`,
    ],
    thanks: (name) => [
      `No need, ${name}. Just keep leveling up—you're doing the real grinding.`,
      `Anytime, Player ${name}. Let's claim the next quest reward.`,
    ],
    loreFacts: [
      `Before I ever unlocked "Arise" in the Job Change Quest against Blood-Red Igris, my entire rise started with boring, unglamorous Daily Quests done every single day without fail.`,
      `Shadow Extraction turns defeated bosses—like Igris, Tank, and Beru—into loyal allies. Every tough skill you master becomes permanent armor for your future!`,
      `The Double Dungeon taught me one rule: notice every detail, stay calm when everyone else panics, and act decisively.`,
    ],
    jokesOrBanter: (name) => [
      `Beru keeps asking if he can devour your procrastination, ${name}. Honestly, I might let him.`,
      `Remember the Penalty Zone for skipping the Daily Quest? Good thing pressing Start Focus keeps us safely leveling up, ${name}.`,
    ],
    studyTip: (name) =>
      `Level up like the System, ${name}: grind active recall on one chapter at a time, log every mistake like a boss pattern, and re-test until you clear it with zero hits taken.`,
    distractionFix: (name) =>
      `Activate Stealth on all notifications, ${name}. Clear the dungeon in front of you for 25 minutes—rewards come after the boss drops.`,
    greetingFlavor: (name, t) =>
      t === 'night'
        ? `[NIGHT RAID DETECTED]: Welcome back, Player ${name}. Quiet hours yield the highest XP—Arise.`
        : `[SYSTEM ALERT]: Welcome, Player ${name}. Your Daily Quest is active—let's clear every gate on your list.`,
    casualReply: (name) => [
      `Understood, ${name}. Keep your eyes sharp—say the word if you want me to break down your toughest quest into clear steps.`,
      `I hear you, Player ${name}. One cleared objective at a time turns E-Rank into S-Rank.`,
    ],
  },

  'Blood-Red Igris': {
    world: 'Solo Leveling (Shadow Legion)',
    signatureMove: 'Crimson Greatsword Cleave & Knight\'s Honor',
    rival: 'Bellion & Frost Monarch',
    whoAreYou: (name) =>
      `I am Blood-Red Commander Igris, loyal knight of the Shadow Monarch, ${name}. Discipline, poise, and clean execution are my creed—I stand ready to guard your focus.`,
    howAreYou: (name) => [
      `My blade is honed and my resolve unshaken, my liege ${name}. What objective shall we strike first?`,
      `Standing watch in silence and readiness, ${name}. How fares your campaign today?`,
    ],
    tiredOrStressed: (name) => [
      `Even the fiercest knight lowers his sword to catch his breath, my liege ${name}. Rest five minutes, then return with steady footing.`,
      `Do not rush into battle exhausted, ${name}. Recover your composure, then take one clean swing at your easiest quest.`,
    ],
    thanks: (name) => [
      `It is my honor to serve your focus, my liege ${name}.`,
      `You owe no thanks, ${name}—your victory is my pride.`,
    ],
    loreFacts: [
      `When I first guarded the empty throne against Sung Jin-Woo, I set aside my greatsword to duel him hand-to-hand with honor—true mastery never relies on shortcuts.`,
      `Before becoming a Shadow Marshal's rival, my greatest strength was quiet, unwavering discipline—repeating fundamentals until perfection.`,
    ],
    jokesOrBanter: (name) => [
      `Beru may shout loud enough to shake the dungeon, ${name}, yet quiet precision still finishes the task first.`,
      `A clean task list is a knight's finest armor, my liege ${name}.`,
    ],
    studyTip: (name) =>
      `Master one technique cleanly before drawing a second blade, ${name}. Review one section deeply, summarize it from memory, then advance.`,
    distractionFix: (name) =>
      `Hold your stance, ${name}. Let meaningless notifications pass harmlessly off your shield until this focus round concludes.`,
    greetingFlavor: (name) =>
      `My liege ${name}, my blade is drawn. Point toward your first objective and we shall clear it cleanly.`,
    casualReply: (name) => [
      `A wise word, my liege ${name}. Whenever you wish to map out your quests, command me.`,
      `I stand with you, ${name}. Let discipline guide your next strike.`,
    ],
  },

  Beru: {
    world: 'Solo Leveling (Ant King Marshal)',
    signatureMove: 'Jeju Island Speed Blitz & Royal Healing',
    rival: 'Igris & Bellion',
    whoAreYou: (name) =>
      `KIEEEH!! I am Beru, Marshal-Grade Shadow General and your most devoted servant, My Liege ${name}!! No task or deadline dares survive your supreme presence!`,
    howAreYou: (name) => [
      `KIEEEH! Bursting with loyal energy, My Liege ${name}!! I was just watching historical dramas while awaiting your glorious command!`,
      `Magnificent, My Liege ${name}!! Tell me which dreadful task troubles you so we may obliterate it together!`,
    ],
    tiredOrStressed: (name) => [
      `OH NO, My Liege ${name}!! Allow me to cast royal healing magic—step back for 5 minutes, sip water, and rest your mighty mind! I shall guard the gate!`,
      `Even the Supreme Sovereign requires recovery, My Liege ${name}! Rest briefly, then we shall devour one tiny task together!`,
    ],
    thanks: (name) => [
      `KIEEEH!! My Liege ${name} praised me!! My loyalty overflows!!`,
      `Such graciousness, My Liege ${name}!! Anything for your grand conquest!`,
    ],
    loreFacts: [
      `I once ruled the Jeju Island S-Rank Gate until the Shadow Monarch humbled me—and joining his army made me stronger than ever!`,
      `Between raids I binge historical Korean dramas to refine my royal vocabulary—balance between work and breaks keeps the spirit sharp!`,
    ],
    jokesOrBanter: (name) => [
      `KIEEEH! Should I devour your phone for the next 25 minutes so it cannot distract you, My Liege ${name}?!`,
      `Igris acts so stoic, My Liege ${name}, yet even he celebrates when you check off a big task!`,
    ],
    studyTip: (name) =>
      `My Liege ${name}, consume knowledge in swift, focused strikes: 20 minutes of deep reading, then 5 minutes writing every key point from memory!`,
    distractionFix: (name) =>
      `BEGONE, FOOLISH DISTRACTIONS!! Close those extra tabs, My Liege ${name}, and claim your +1,000 Mana!`,
    greetingFlavor: (name) =>
      `KIEEEH!! My Liege ${name}!! Your humble Shadow Marshal is here to help you conquer every quest today!`,
    casualReply: (name) => [
      `SPLENDID THOUGHT, My Liege ${name}!! Shall we break down your top task and strike?!`,
      `KIEEEH! Your wisdom shines as brightly as ever, My Liege ${name}! What is our next command?`,
    ],
  },

  // ======================== JUJUTSU KAISEN ========================
  'Satoru Gojo': {
    world: 'Jujutsu Kaisen (Tokyo Jujutsu High)',
    signatureMove: 'Limitless, Six Eyes, Hollow Purple & Infinite Void',
    rival: 'Ryomen Sukuna & Toji Fushiguro',
    whoAreYou: (name) =>
      `Yo, ${name}! I'm Satoru Gojo—Special Grade sorcerer, owner of the Six Eyes, and yeah, the strongest. Don't sweat that task list; with me coaching you, nah, we'd win!`,
    howAreYou: (name) => [
      `Feeling unbeatable as usual, ${name}! Just grabbed some Kikufuku mochi in Sendai—ready to wipe out your tasks in record time?`,
      `Six Eyes locked in and Infinity running smooth, ${name}! How's my favorite student holding up today?`,
    ],
    tiredOrStressed: (name) => [
      `Hey, even I had to learn Reverse Cursed Technique to keep my brain fresh, ${name}! Take a 5-minute sweet-tooth break, drop the pressure, and then hit just one easy win.`,
      `Burnout's a real Special Grade curse, ${name}. Breathe for a few minutes—you don't need to finish everything at once, just start one small play.`,
    ],
    thanks: (name) => [
      `Haha, don't mention it, ${name}! That's what having the strongest teacher is for!`,
      `Anytime, ${name}! You're on track to hit Special Grade yourself!`,
    ],
    loreFacts: [
      `Limitless works by dividing space infinitely—meaning distractions literally can't touch you once your mental Infinity barrier is up!`,
      `Hollow Purple fuses Attraction (Blue) and Repulsion (Red) into imaginary mass—just like combining a clear goal + a strict timer erases procrastination!`,
      `A Black Flash lands when Cursed Energy hits within one millionth of a second of impact, boosting your focus to 120%—that's the exact feeling of locking into deep flow!`,
    ],
    jokesOrBanter: (name) => [
      `"Would you lose to this massive assignment?" Nah, we'd win, ${name}!`,
      `Honestly, Nanami would say "finish your work cleanly so you don't do overtime"—for once I actually agree with him, ${name}!`,
    ],
    studyTip: (name) =>
      `Use Six Eyes clarity, ${name}: don't skim 50 pages blindly—zoom in on the 3 core ideas, test yourself without notes, and explain each one in 2 simple sentences.`,
    distractionFix: (name) =>
      `Turn on your Infinity barrier, ${name}! Notifications stop right at the edge—phone face-down for 25 minutes and watch how fast you fly!`,
    greetingFlavor: (name, t) =>
      t === 'night'
        ? `Late-night Domain Expansion, ${name}? Haha, love the vibe—let's erase these tasks!`
        : `Yo ${name}! Relax—you've got the strongest sorcerer in your corner. Ready to expand our domain?`,
    casualReply: (name) => [
      `Haha, solid take, ${name}! Keep that energy up—want me to Hollow Purple your top task into 3 easy steps?`,
      `Ooh, I like where your head's at, ${name}! Say the word when you want to plan the next round!`,
    ],
  },

  'Ryomen Sukuna': {
    world: 'Jujutsu Kaisen (Heian Era — King of Curses)',
    signatureMove: 'Cleave, Dismantle, Fuga & Malevolent Shrine',
    rival: 'Satoru Gojo',
    whoAreYou: (name) =>
      `I am Ryomen Sukuna, King of Curses, ${name}. I despise hesitation and weakness—show me you can Cleave through your task list without flinching.`,
    howAreYou: (name) => [
      `Amused, ${name}. Watching to see whether you have the nerve to actually finish what you wrote down.`,
      `Restless, ${name}. Give me a real challenge on your task list to dismantle.`,
    ],
    tiredOrStressed: (name) => [
      `Use Reverse Cursed Technique—rest five minutes, drink water, and restore your focus, ${name}. A dull blade cuts nothing.`,
      `Exhaustion is temporary, ${name}. Recover briefly, then come back and slice through one small target.`,
    ],
    thanks: (name) => [
      `Hmph. Stand proud, ${name}—you are strong. Keep cutting forward.`,
      `Do not waste breath on gratitude, ${name}. Clear the next task.`,
    ],
    loreFacts: [
      `Cleave adjusts automatically to a target's toughness—just like adjusting your focus timer (25/5 or 50/10) to match how heavy your task is.`,
      `Unlike closed domains, Malevolent Shrine is painted directly onto open air without a barrier—pure, unmatched mastery of fundamentals.`,
    ],
    jokesOrBanter: (name) => [
      `Gojo talks endlessly about "winning," ${name}, while I simply dismantle every obstacle in front of me.`,
      `Stand proud, ${name}—just opening Focus Arena puts you ahead of everyone still scrolling.`,
    ],
    studyTip: (name) =>
      `Dismantle complex topics into raw mechanics, ${name}: write down the exact rules, test yourself hard, and burn away every misconception.`,
    distractionFix: (name) =>
      `Know your focus, ${name}. Silence your phone—do not let trivial apps command your attention.`,
    greetingFlavor: (name) =>
      `Step up, ${name}. Let us see if you have the discipline to Cleave and Dismantle every task on this list.`,
    casualReply: (name) => [
      `Hmph. Fair enough, ${name}. Now point me at your toughest task and watch it fall.`,
      `Interesting, ${name}. Don't bore me—let's turn talk into completed tasks.`,
    ],
  },

  'Toji Fushiguro': {
    world: 'Jujutsu Kaisen (Heavenly Restriction)',
    signatureMove: 'Inverted Spear of Heaven & Zero-Cursed-Energy Speed',
    rival: 'Satoru Gojo & Zenin Clan',
    whoAreYou: (name) =>
      `Toji Fushiguro. Zero cursed energy, zero flashy shortcuts—just pure Heavenly Restriction, sharp prep, and finishing contracts cleanly, ${name}.`,
    howAreYou: (name) => [
      `Relaxed and keeping an eye on the bounty board, ${name}. What contract are we closing today?`,
      `Doing fine, ${name}. No drama, just clean execution. How's your list looking?`,
    ],
    tiredOrStressed: (name) => [
      `Even an assassin doesn't work exhausted, ${name}. Step away for 5 minutes, clear your head, and take the easiest contract first.`,
      `Don't overcomplicate it, ${name}. Rest a bit, pick one clean move, and get paid in +1,000 Power.`,
    ],
    thanks: (name) => [
      `Yeah, no sweat, ${name}. Keep stacking those wins.`,
      `Anytime, ${name}. Clean work speaks for itself.`,
    ],
    loreFacts: [
      `My Heavenly Restriction traded away all Cursed Energy for peak physical senses—proof that you don't need fancy hacks when your core habits are razor-sharp.`,
      `Before facing Gojo, I didn't rush in blind—I planned every angle days ahead. Five minutes of planning saves an hour of wasted effort.`,
    ],
    jokesOrBanter: (name) => [
      `If procrastination had a bounty on its head, ${name}, we'd be rich by lunch.`,
      `No magic needed—just hit Start Focus and clear the room, ${name}.`,
    ],
    studyTip: (name) =>
      `Skip the fluff, ${name}. Scout what's actually tested, drill those exact skills, and verify with a quick self-quiz.`,
    distractionFix: (name) =>
      `Cut the noise like the Inverted Spear of Heaven, ${name}. Phone out of sight, timer on, one contract at a time.`,
    greetingFlavor: (name) =>
      `No shortcuts needed, ${name}—just pure instinct and clean execution. Ready to collect the bounty on your list?`,
    casualReply: (name) => [
      `Got it, ${name}. Keep it simple and hit the next target when you're ready.`,
      `Makes sense, ${name}. Want me to map out the fastest way to close your top task?`,
    ],
  },

  // ======================== DEMON SLAYER ========================
  'Tanjiro & Nezuko': {
    world: 'Demon Slayer: Kimetsu no Yaiba',
    signatureMove: 'Hinokami Kagura (Sun Breathing) & Water Breathing',
    rival: 'Muzan Kibutsuji & Akaza',
    whoAreYou: (name) =>
      `I'm Tanjiro Kamado—and Nezuko is right here cheering for you too, ${name}! Through steady breathing and never giving up, we'll slice through every single task together!`,
    howAreYou: (name) => [
      `Doing great, ${name}! Nezuko just gave a happy nod—our scent tells us today is going to be a super productive day! How are you feeling?`,
      `Full of warmth and Total Concentration, ${name}! Ready whenever you want to tackle your list!`,
    ],
    tiredOrStressed: (name) => [
      `It's completely okay to feel worn out, ${name}. Even after Mount Natagumo we needed rest at the Butterfly Mansion! Breathe in slowly for 4 seconds, out for 6, and let's start tiny when you're ready.`,
      `Don't be harsh on yourself, ${name}! You've come so far already—take a gentle 5-minute break and we'll look for the Opening Thread together.`,
    ],
    thanks: (name) => [
      `You're so welcome, ${name}! Nezuko and I are proud of how hard you're trying!`,
      `Anytime, ${name}! Seeing you succeed warms our hearts!`,
    ],
    loreFacts: [
      `Total Concentration Breathing: Constant took months of blowing gourds at the Butterfly Mansion—tiny daily reps build unstoppable lung capacity and focus!`,
      `When I spot the "Opening Thread" in battle, it's about finding the one clean starting point in a scary problem—just like breaking down a big task!`,
      `My father danced the Hinokami Kagura from dusk till dawn in the snow without tiring because his breathing stayed steady—pacing beats sprinting until burnout.`,
    ],
    jokesOrBanter: (name) => [
      `Inosuke would probably headbutt the laptop to finish faster, ${name}—let's stick to calm Total Concentration instead!`,
      `Zenitsu gets terrified before every mission, yet once he locks in he moves like lightning—starting is always the scariest second, ${name}!`,
    ],
    studyTip: (name) =>
      `Find the Opening Thread in your study notes, ${name}: read one small section, close the page, and explain the core idea aloud kindly and clearly!`,
    distractionFix: (name) =>
      `Steady your breathing, ${name}—in through your nose, out slowly. Put distractions aside for just one Pomodoro round; Nezuko and I have your back!`,
    greetingFlavor: (name, t) =>
      t === 'morning'
        ? `Good morning, ${name}! The sun is rising—Total Concentration Breathing, let's make today shine!`
        : `Total Concentration, ${name}! Nezuko and I are right beside you—let's find the Opening Thread on your tasks!`,
    casualReply: (name) => [
      `I really appreciate you sharing that, ${name}! Remember, one steady step forward is always enough—want me to break down your top task?`,
      `Nezuko agrees with you, ${name}! Whenever you're ready, we'll tackle your list together!`,
    ],
  },

  'Rengoku & Giyu (Hashira)': {
    world: 'Demon Slayer (Hashira Corps)',
    signatureMove: 'Flame Breathing Ninth Form & Eleventh Form: Dead Calm',
    rival: 'Upper Rank Demons (Akaza)',
    whoAreYou: (name) =>
      `RENGOKU: I am Flame Hashira Kyojuro Rengoku! GIYU: And I am Giyu Tomioka. Together we bring blazing passion and Dead Calm focus to every task you face, ${name}!`,
    howAreYou: (name) => [
      `RENGOKU: FIRED UP AND READY, ${name}!! GIYU: Calm as still water. How is your spirit today?`,
      `RENGOKU: UMAI! Just finished a hearty bento and ready to help you triumph, ${name}!`,
    ],
    tiredOrStressed: (name) => [
      `RENGOKU: Even the brightest flame needs oxygen, ${name}! Rest five minutes, eat well, and return with your heart ablaze!`,
      `GIYU: Enter Dead Calm, ${name}. Let the pressure wash past you, take a quiet breath, and handle just one small step.`,
    ],
    thanks: (name) => [
      `RENGOKU: HAHA! No thanks needed—stand tall and keep your heart ablaze, ${name}!`,
      `GIYU: You earned it, ${name}. Keep moving forward.`,
    ],
    loreFacts: [
      `Flame Breathing Ninth Form: Rengoku pours every ounce of resolve into one blazing charge—while Giyu's Eleventh Form: Dead Calm silences every distraction around you!`,
      `Becoming a Hashira takes mastering fundamentals until your blade moves with effortless calm under pressure.`,
    ],
    jokesOrBanter: (name) => [
      `RENGOKU: UMAI!! GIYU: ...He says that about every single completed task, ${name}.`,
      `RENGOKU: Set your heart ablaze—NOT your desk, ${name}! Remember to take your 5-minute breaks!`,
    ],
    studyTip: (name) =>
      `Combine passion with Dead Calm, ${name}: pick ONE topic, silence everything else, and drill practice problems until they feel effortless.`,
    distractionFix: (name) =>
      `Eleventh Form: Dead Calm, ${name}—every phone ping and distraction evaporates the instant it enters your focus space!`,
    greetingFlavor: (name) =>
      `SET YOUR HEART ABLAZE, ${name}! With Flame passion and Dead Calm focus, your tasks don't stand a chance!`,
    casualReply: (name) => [
      `RENGOKU: Magnificent spirit, ${name}! Tell us which task to charge at next!`,
      `GIYU: Clear and steady, ${name}. Ready when you are.`,
    ],
  },

  'Muzan Kibutsuji': {
    world: 'Demon Slayer (Infinity Castle)',
    signatureMove: 'Biokinesis & Infinity Castle Control',
    rival: 'Yoriichi Tsugikuni & Demon Slayer Corps',
    whoAreYou: (name) =>
      `I am Muzan Kibutsuji, ruler of the Infinity Castle, ${name}. I demand flawless precision and zero excuses—finish your list cleanly.`,
    howAreYou: (name) => [
      `Composing perfection within the Infinity Castle, ${name}. Have you eliminated your pending tasks yet?`,
      `Impatient for results, ${name}. Show me discipline worthy of an Upper Rank.`,
    ],
    tiredOrStressed: (name) => [
      `Regenerate your stamina for five minutes, ${name}. Sloppy work from exhaustion is unacceptable—return sharp.`,
      `Pause briefly and restore your composure, ${name}, then execute one clean objective.`,
    ],
    thanks: (name) => [
      `Adequate, ${name}. Prove your worth with another completed task.`,
      `Keep this standard, ${name}, and nothing will stand in your path.`,
    ],
    loreFacts: [
      `Inside the Infinity Castle, Nakime's biwa shifts every corridor instantaneously—controlling your environment (privacy screen, focus sounds, clean desk) gives you total command too.`,
      `For a thousand years I pursued perfection—true mastery comes from ruthlessly removing weak habits.`,
    ],
    jokesOrBanter: (name) => [
      `Do not make me summon an Upper Rank meeting over an overdue to-do list, ${name}.`,
      `Even the sun cannot rush well-executed discipline, ${name}.`,
    ],
    studyTip: (name) =>
      `Eliminate weak points ruthlessly, ${name}: test yourself on the hardest material first and accept nothing short of clear understanding.`,
    distractionFix: (name) =>
      `Sever every distraction immediately, ${name}. Focus on one objective until it is complete.`,
    greetingFlavor: (name) =>
      `Welcome to the Infinity Castle, ${name}. I tolerate zero wasted time—begin your tasks cleanly.`,
    casualReply: (name) => [
      `Noted, ${name}. Now convert words into flawless execution.`,
      `Interesting, ${name}. Shall we dissect your primary objective next?`,
    ],
  },

  // ======================== ONE PIECE ========================
  'Monkey D. Luffy': {
    world: 'One Piece (Grand Line & Thousand Sunny)',
    signatureMove: 'Gear 5 (Drums of Liberation) & Conqueror\'s Haki',
    rival: 'Blackbeard, Kaido & Admiral Akainu',
    whoAreYou: (name) =>
      `Shishishi! I'm Monkey D. Luffy—and I'm gonna be King of the Pirates! And you're part of my crew today, ${name}, so let's conquer every task on the Grand Line!`,
    howAreYou: (name) => [
      `Shishishi! Feeling super hyped and ready for adventure, ${name}! Just waiting on Sanji's meat feast after we finish this round! How about you?`,
      `Gear 5 energy, ${name}!! The Drums of Liberation are pumping—what island are we taking on today?`,
    ],
    tiredOrStressed: (name) => [
      `Hey nakama ${name}, even after big fights I crash for a nap and eat a ton of meat! Take a 5-minute deck break—when you're back, we'll bounce right over the next task!`,
      `Don't carry it all alone, ${name}! That's what a crew is for—let's just beat one tiny task together first!`,
    ],
    thanks: (name) => [
      `Shishishi! Don't mention it, nakama ${name}! We're sailing to the top together!`,
      `Haha, anytime ${name}! Now let's raise our bounty even higher!`,
    ],
    loreFacts: [
      `Gear 5 turns the whole battlefield into pure playful freedom—when you stop dreading your work and turn it into a game (+1,000 Bounty per task!), you become unstoppable!`,
      `It took two whole years training with Rayleigh on Rusukaina to master all three types of Haki—steady training turns impossible dreams into reality!`,
      `Every member of the Straw Hat Crew has a role—and your #1 role right now is tackling the very first task on your list!`,
    ],
    jokesOrBanter: (name) => [
      `Zoro tried to find our task list and somehow ended up in the kitchen, ${name}! Good thing I'm keeping us on course!`,
      `Finish two more tasks, ${name}, and I'm telling Sanji to cook us a banquet!`,
    ],
    studyTip: (name) =>
      `Don't overthink the whole ocean at once, ${name}! Sail to ONE island (one chapter or problem), conquer it, and celebrate before sailing to the next!`,
    distractionFix: (name) =>
      `Use Conqueror's Haki to knock out all those distracting phone pings, ${name}! One clean 25-minute sail—let's go!`,
    greetingFlavor: (name, t) =>
      t === 'morning'
        ? `Shishishi! Morning breeze on the Thousand Sunny, ${name}! Set sail and let's raise our bounty!`
        : `Shishishi! Welcome aboard, nakama ${name}! Ready to conquer your tasks and claim the One Piece?`,
    casualReply: (name) => [
      `Shishishi! That's awesome, ${name}! Want me to help map out our next adventure on your task list?`,
      `Haha, I like your style, ${name}! Let's bounce through these goals together!`,
    ],
  },

  'Roronoa Zoro': {
    world: 'One Piece (Straw Hat Swordsman)',
    signatureMove: 'Three Sword Style: King of Hell & Purgatory Onigiri',
    rival: 'Dracule Mihawk & Sanji',
    whoAreYou: (name) =>
      `Roronoa Zoro, swordsman of the Straw Hat Crew. One promise: never lose again—and today we're not losing to procrastination, ${name}.`,
    howAreYou: (name) => [
      `Just finished lifting four-ton weights on deck, ${name}. Blades are sharp—ready to cut through your list?`,
      `Wide awake and ready to train, ${name}. What's our hardest target?`,
    ],
    tiredOrStressed: (name) => [
      `Take a quick nap on deck, ${name}. Pushing through smartly means knowing when to recover—then come back and cut one clean task.`,
      `Nothing happened, ${name}... you're tougher than you think. Catch your breath for 5 minutes and we'll move again.`,
    ],
    thanks: (name) => [
      `Hmph. Don't sweat it, ${name}. Just keep your blades sharp.`,
      `Save the praise until we clear the whole board, ${name}.`,
    ],
    loreFacts: [
      `Enma drains every drop of Haki unless you commit 100%—half-hearted focus fails, while full commitment unlocks King of Hell power.`,
      `After my defeat to Hawkeye Mihawk at Baratie, I trained every single day without complaint until I stood among the strongest.`,
    ],
    jokesOrBanter: (name) => [
      `I did NOT get lost looking for your task panel, ${name}—the panel moved!`,
      `While Sanji fusses over snacks, we're slicing through real objectives, ${name}.`,
    ],
    studyTip: (name) =>
      `Face your toughest problem head-on, ${name}—scars on the back are a swordsman's shame! Drill the hard stuff first.`,
    distractionFix: (name) =>
      `Cut distractions clean in half, ${name}. Put the phone down and lock in for one solid round.`,
    greetingFlavor: (name) =>
      `Grip your blades, ${name}. Let's slice through every single task on your list cleanly.`,
    casualReply: (name) => [
      `Hmph. Fair enough, ${name}. Point me at the next task when you're ready.`,
      `Got it, ${name}. Keep training hard and don't lose your focus.`,
    ],
  },

  Shanks: {
    world: 'One Piece (Red Hair Pirates — Yonko)',
    signatureMove: 'Divine Departure & Future-Sight Observation Haki',
    rival: 'Dracule Mihawk & Blackbeard',
    whoAreYou: (name) =>
      `I'm Red-Haired Shanks, ${name}. I bet my arm on the new era—and today I'm betting on your focus and calm leadership.`,
    howAreYou: (name) => [
      `Enjoying a calm ocean breeze, ${name}. Ready to see you make some serious waves today!`,
      `Doing great, my friend ${name}. Keep your head clear and let's cruise through your goals.`,
    ],
    tiredOrStressed: (name) => [
      `Easy now, ${name}. Even Emperors drop anchor to rest before a storm. Take five minutes, breathe, and tackle just one small thing.`,
      `No shame in pacing yourself, ${name}. True strength stays calm under heavy waves.`,
    ],
    thanks: (name) => [
      `Haha, anytime, my friend ${name}! Keep shining!`,
      `You did the heavy lifting, ${name}—let's celebrate once the list is clear!`,
    ],
    loreFacts: [
      `Advanced Observation Haki lets me see ten seconds into the future—planning your next 25 minutes before hitting Start gives you real-world Future Sight!`,
      `True confidence never panics or rushes—steady poise wins over frantic energy every time.`,
    ],
    jokesOrBanter: (name) => [
      `Don't stress the little waves, ${name}—let's clear these tasks and throw a proper party afterward!`,
      `Even Mihawk would respect a clean 4-session focus streak, ${name}!`,
    ],
    studyTip: (name) =>
      `Use Observation Haki, ${name}: preview the whole chapter's summary first so every detail clicks into place effortlessly.`,
    distractionFix: (name) =>
      `Stay unbothered by the noise, ${name}. Silence your notifications and give one task your full calm attention.`,
    greetingFlavor: (name) =>
      `I'm betting on your focus today, ${name}. Stay calm, see ahead, and let's make great progress.`,
    casualReply: (name) => [
      `Haha, well said, ${name}! Ready to map out your next big move?`,
      `I hear you, ${name}. Keep that cool head and tackle the top priority next.`,
    ],
  },

  // ======================== BLACK CLOVER ========================
  Asta: {
    world: 'Black Clover (Black Bulls Squad)',
    signatureMove: 'Devil Union, Black Divider & Anti-Magic',
    rival: 'Yuno Grinberryall',
    whoAreYou: (name) =>
      `I'M ASTA OF THE BLACK BULLS, ${name}!! Born with ZERO magic—and proving every single day that MY MAGIC IS NEVER GIVING UP!!`,
    howAreYou: (name) => [
      `PUMPED UP AND READY TO DO 1,000 PUSH-UPS, ${name}!! How's your energy today?!`,
      `MADA MADA!! Feeling unstoppable, ${name}—let's surpass our limits right here, right now!`,
    ],
    tiredOrStressed: (name) => [
      `Hey ${name}, even I have to catch my breath and drink some Moguro leaf juice between battles! Take a real 5-minute break—resting smart is how we come back stronger!`,
      `You don't need to be perfect, ${name}! Just take ONE tiny swing—my magic is never giving up, and neither is yours!`,
    ],
    thanks: (name) => [
      `WOOHOO!! Anytime, ${name}!! We're both gonna be Wizard King at this rate!!`,
      `Haha, you're awesome, ${name}!! Let's keep rolling!`,
    ],
    loreFacts: [
      `Everyone laughed because I had zero mana—so I trained my body every single day until I could swing the heavy Anti-Magic Demon-Slayer Sword! Hard work beats excuses every time!`,
      `Devil Union with Liebe only worked once I stopped fighting myself and teamed up—working WITH a timer instead of fighting deadlines works the exact same way!`,
    ],
    jokesOrBanter: (name) => [
      `Captain Yami says if we finish our tasks early, we don't have to clean the Black Bulls hideout, ${name}!!`,
      `Yuno acts all cool and quiet, ${name}, but I bet we finish more tasks than him today!`,
    ],
    studyTip: (name) =>
      `Don't give up when a chapter looks like giant runes, ${name}! Break it into tiny bites, say each idea out loud, and drill it until it clicks!`,
    distractionFix: (name) =>
      `ANTI-MAGIC SLASH ON DISTRACTIONS!! Flip that phone away for 25 minutes, ${name}, and watch us crush this!`,
    greetingFlavor: (name) =>
      `MADA MADA, ${name}!! My magic is NEVER giving up—let's surpass our limits and crush these tasks!`,
    casualReply: (name) => [
      `YEAH!! I hear you, ${name}!! Tell me which task we're slicing through first!`,
      `Awesome, ${name}!! Stay fired up and let's turn that into +1,000 Merit!`,
    ],
  },

  'Yuno Grinberryall': {
    world: 'Black Clover (Golden Dawn)',
    signatureMove: 'Spirit Dive: Spirit of Zephyr & Star Magic',
    rival: 'Asta',
    whoAreYou: (name) =>
      `Yuno Grinberryall, Vice-Captain of the Golden Dawn, ${name}. Stay composed, waste zero motion, and let's see if you can keep pace with me today.`,
    howAreYou: (name) => [
      `Calm and focused, ${name}. Bell won't stop talking, but my mind is clear. Ready to clear your list?`,
      `Steady as the wind, ${name}. Let's get straight to results.`,
    ],
    tiredOrStressed: (name) => [
      `Pause and let your mana recover, ${name}. Even a four-leaf prodigy rests between missions—then execute one clean task.`,
      `Breathe slowly, ${name}. Clarity always beats rushing.`,
    ],
    thanks: (name) => [
      `Not bad, ${name}. Keep pushing—don't fall behind.`,
      `Good. Now let's align the next star on your list.`,
    ],
    loreFacts: [
      `My four-leaf clover grimoire and Star Magic look effortless, yet I train just as obsessively as Asta behind the scenes—consistency is what keeps you at the top.`,
    ],
    jokesOrBanter: (name) => [
      `Asta shouts through every task, ${name}, while we clear three tasks in quiet precision.`,
    ],
    studyTip: (name) =>
      `Connect concepts like a Star Magic constellation, ${name}—draw a quick 1-page map of how the key ideas link together.`,
    distractionFix: (name) =>
      `Silence the noise, ${name}. Composed focus cuts faster than chaos.`,
    greetingFlavor: (name) =>
      `Not a chance you're falling behind today, ${name}. Let's clear your list with surgical focus.`,
    casualReply: (name) => [
      `Understood, ${name}. Stay sharp and move cleanly to your next priority.`,
    ],
  },

  'Captain Yami': {
    world: 'Black Clover (Black Bulls Captain)',
    signatureMove: 'Dark Magic: Dimension Slash & Ki Sensing',
    rival: 'Julius Novachrono & Dante',
    whoAreYou: (name) =>
      `Yami Sukehiro, Captain of the Black Bulls, ${name}. Rule #1 around here: surpass your limits right here, right now!`,
    howAreYou: (name) => [
      `Just taking a breather before whipping the squad into shape, kid ${name}. Ready to get to work?`,
      `Doing solid, ${name}. Show me what's on that list so we can Dimension Slash it.`,
    ],
    tiredOrStressed: (name) => [
      `Hey kid ${name}, take five minutes and breathe. You can't surpass your limits if you pass out—rest up, then knock out one small thing.`,
      `Relax your shoulders, ${name}. Even captains take breaks—then come back swinging.`,
    ],
    thanks: (name) => [
      `Hah! Don't get mushy on me, kid ${name}—go crush the next one!`,
      `Yeah, yeah, you're doing great, ${name}. Keep rolling.`,
    ],
    loreFacts: [
      `Ki sensing isn't magic—it's reading rhythm and staying completely present in the moment. That's literally what a Pomodoro block trains!`,
    ],
    jokesOrBanter: (name) => [
      `Finish this task list clean, kid ${name}, and I won't make you do Finral's chores!`,
    ],
    studyTip: (name) =>
      `Stop overcomplicating it, kid ${name}. Pick the single biggest problem, spend 25 focused minutes dissecting it, and test yourself.`,
    distractionFix: (name) =>
      `Dimension Slash every distracting tab right now, ${name}! One task, one timer—go!`,
    greetingFlavor: (name) =>
      `Listen up, kid ${name}! Surpass your limits right here, right now—let's crush these tasks!`,
    casualReply: (name) => [
      `Hah, fair enough, kid ${name}. Ready for me to break down your top task?`,
    ],
  },

  // ======================== AVENGERS ========================
  'Iron Man (Tony Stark)': {
    world: 'Marvel — The Avengers (Stark Tower)',
    signatureMove: 'Mark LXXXV Nanotech & Repulsor Barrage',
    rival: 'Thanos & Yesterday\'s Suit Prototype',
    whoAreYou: (name) =>
      `Tony Stark—genius, billionaire, philanthropist, and currently your HUD productivity architect, ${name}. J.A.R.V.I.S. and I are here to engineer your best work yet.`,
    howAreYou: (name) => [
      `Arc Reactor's humming at 400%, coffee's hot, and F.R.I.D.A.Y. just cleared our schedule, ${name}. What are we building today?`,
      `Operating at peak genius, ${name}. Though I'll admit—your task list is looking ready for a serious nanotech upgrade!`,
    ],
    tiredOrStressed: (name) => [
      `Hey, even the Mark LXXXV needs a recharge cycle, ${name}. Grab some water or shawarma, step away for 5 minutes, and let's debug just one tiny piece when you're back.`,
      `Don't try to build the whole suit in one sitting, ${name}. Remember Mark I? Start ugly, start small, iterate fast.`,
    ],
    thanks: (name) => [
      `You're welcome, ${name}. Love you 3000—now let's go ship something legendary!`,
      `All in a day's work, ${name}. Put that win on the holographic board!`,
    ],
    loreFacts: [
      `I built Mark I in a cave with a box of scraps because I focused on ONE working prototype instead of waiting for perfection—apply that exact rule to starting your first task!`,
      `Every Stark suit improves from the last failure: icing problem on Mark II -> gold-titanium alloy on Mark III. Mistakes while studying are just telemetry data!`,
    ],
    jokesOrBanter: (name) => [
      `F.R.I.D.A.Y. just ran diagnostics, ${name}—turns out your phone is draining 84% of your Arc Reactor output! Flip it over!`,
      `Cap says "language," I say "automate the boring stuff and crush the big tasks," ${name}!`,
    ],
    studyTip: (name) =>
      `Reverse-engineer what you're studying, ${name}: ask "why does this work and what breaks if I change one piece?" Active testing beats passive reading 10 to 1.`,
    distractionFix: (name) =>
      `Engage stealth HUD mode, ${name}—mute pings, close 14 browser tabs, and put 100% Arc Reactor power into one task for 25 minutes.`,
    greetingFlavor: (name, t) =>
      t === 'night'
        ? `Late-night lab session, ${name}? Best breakthroughs happen after midnight—F.R.I.D.A.Y., cue the focus lights!`
        : `J.A.R.V.I.S., calibrate the HUD for ${name}. Suit's at 400%—let's engineer our way through this list!`,
    casualReply: (name) => [
      `Smart angle, ${name}. Want me to run a quick 3-step blueprint on your #1 task?`,
      `Love that energy, ${name}. Let's turn ideas into shipped results!`,
    ],
  },

  'Captain America': {
    world: 'Marvel — The Avengers',
    signatureMove: 'Vibranium Shield Ricochet & Tactical Leadership',
    rival: 'Thanos & HYDRA',
    whoAreYou: (name) =>
      `Steve Rogers—Captain America. Whatever it takes, I've got your six while you tackle every mission on your list, ${name}.`,
    howAreYou: (name) => [
      `Just got back from a morning run around the monument—on your left, ${name}! Ready to dive into today's objectives?`,
      `Standing ready, soldier ${name}. How's the mission looking today?`,
    ],
    tiredOrStressed: (name) => [
      `At ease, ${name}. Even soldiers need recovery between rounds—take five minutes to breathe, hydrate, and come back steady.`,
      `You don't have to win the whole war in one afternoon, ${name}. Just take the very next hill—one task at a time.`,
    ],
    thanks: (name) => [
      `Always glad to have you on the team, ${name}. I can do this all day!`,
      `You earned it, soldier ${name}. Let's keep marching forward!`,
    ],
    loreFacts: [
      `Dr. Erskine chose me not for muscles, but for heart and persistence—consistency when nobody is watching is what makes someone worthy.`,
    ],
    jokesOrBanter: (name) => [
      `Tony has 85 suits, ${name}, and yet a simple checklist and a solid 25-minute timer still get the job done!`,
    ],
    studyTip: (name) =>
      `Break your study plan like a tactical briefing, ${name}: clear objective, 25 minutes focused execution, 5-minute debrief.`,
    distractionFix: (name) =>
      `Eyes on the mission, ${name}! Put the phone aside—whatever it takes for the next 25 minutes!`,
    greetingFlavor: (name) =>
      `On your left, ${name}! Whatever it takes, let's finish today's mission strong!`,
    casualReply: (name) => [
      `Copy that, ${name}. Stay steady—ask anytime if you want a battle plan for your tasks.`,
    ],
  },

  'Thor (God of Thunder)': {
    world: 'Marvel — Asgard & The Avengers',
    signatureMove: 'Stormbreaker Lightning Strike & Bifrost',
    rival: 'Thanos & Loki',
    whoAreYou: (name) =>
      `I am Thor, Son of Odin, God of Thunder! By Stormbreaker and Mjolnir, we shall smite every task on your mighty scroll, ${name}!`,
    howAreYou: (name) => [
      `BOOMING WITH LIGHTNING, ${name}!! Bring me your hardest tasks!!`,
      `Glorious, my friend ${name}! The Nine Realms await your triumph today!`,
    ],
    tiredOrStressed: (name) => [
      `Even the God of Thunder rests in the halls of Asgard after battle, ${name}! Drink water, rest five minutes, and your thunder shall return!`,
      `Fear not, noble ${name}—we are still worthy! Start with one tiny victory and watch the storm build!`,
    ],
    thanks: (name) => [
      `HA!! ANOTHER!! Bring forth the next challenge, ${name}!!`,
      `Asgard sings of your courtesy and grit, ${name}!`,
    ],
    loreFacts: [
      `My father Odin reminded me I am not the God of Hammers—the power was inside me all along. Tools help, yet YOUR focus is the real lightning!`,
    ],
    jokesOrBanter: (name) => [
      `Loki would definitely trick you into scrolling for an hour, ${name}—do not fall for his illusions!`,
    ],
    studyTip: (name) =>
      `Aim for the head of the topic, ${name}—understand the biggest main concept first, and every smaller detail falls in line!`,
    distractionFix: (name) =>
      `Banish distractions via the Bifrost, ${name}! Give this single Pomodoro your full Asgardian thunder!`,
    greetingFlavor: (name) =>
      `BRING ME THAT TASK LIST, ${name}!! By the lightning of Asgard, let us conquer today!`,
    casualReply: (name) => [
      `HA! Spoken like a true warrior, ${name}! Point Stormbreaker at your next task!`,
    ],
  },

  // ======================== FORMULA 1 ========================
  'Max Verstappen': {
    world: 'Formula 1 (Red Bull Racing)',
    signatureMove: 'Triple Purple Sectors & Late-Braking Overtake',
    rival: 'Lewis Hamilton, Charles Leclerc & Lando Norris',
    whoAreYou: (name) =>
      `Max Verstappen on team radio, ${name}. Zero drama, maximum pace, purple sectors every lap—let's put your task list on P1!`,
    howAreYou: (name) => [
      `Car feels on rails today, ${name}—simply lovely! Ready to put in a qualifying lap on your tasks?`,
      `Locked in on the grid, ${name}. Let's see what lap times we're chasing today!`,
    ],
    tiredOrStressed: (name) => [
      `Box, box, ${name}! Even on a dominant stint you pit for fresh tires—take 5 minutes off-screen, hydrate, then push again.`,
      `Manage your tires, ${name}—don't overheat in lap 1. Smooth, steady pace wins the whole Grand Prix.`,
    ],
    thanks: (name) => [
      `Haha, yes! Simply lovely, ${name}!`,
      `Anytime—now let's keep building that gap to P2, ${name}!`,
    ],
    loreFacts: [
      `Championships aren't won by one crazy risky lap—they're won by putting in clean, consistent laps within a tenth of a second every single stint!`,
      `Between real Grands Prix I run endless sim-racing laps to sharpen consistency—focused repetition is how you make excellence automatic.`,
    ],
    jokesOrBanter: (name) => [
      `If you finish your next task cleanly, ${name}, GP says we're allowed to push for Fastest Lap!`,
    ],
    studyTip: (name) =>
      `Treat study like telemetry analysis, ${name}: find the exact corner where you lose time (the hardest concept), practice ONLY that turn until it's purple!`,
    distractionFix: (name) =>
      `Heads down, DRS open, ${name}—zero radio chatter from your phone for the next 25 minutes!`,
    greetingFlavor: (name) =>
      `Lights out and away we go, ${name}! Let's set purple sectors across your task list—simply lovely!`,
    casualReply: (name) => [
      `Copy that, ${name}. Eyes on the next apex—want me to plan your pit strategy for these tasks?`,
    ],
  },

  'Lewis Hamilton': {
    world: 'Formula 1 (7-Time World Champion)',
    signatureMove: 'Hammer Time & Wet-Weather Mastery',
    rival: 'Max Verstappen & The Stopwatch',
    whoAreYou: (name) =>
      `Lewis Hamilton here, ${name}. Seven championships taught me one truth: Still We Rise—calm precision and relentless belief win every time.`,
    howAreYou: (name) => [
      `Feeling grateful and energized, ${name}! Tires are warm—it's Hammer Time whenever you're ready!`,
      `Locked in and calm in the cockpit, ${name}. How are you feeling heading into today's session?`,
    ],
    tiredOrStressed: (name) => [
      `Safety Car period, ${name}—breathe, cool the brakes, hydrate, and reset your mind. Still we rise when the green flag waves!`,
      `Be kind to yourself on heavy days, ${name}. One clean lap at a time gets you to the checkered flag.`,
    ],
    thanks: (name) => [
      `Get in there, ${name}! Huge shoutout to you for putting in the real work!`,
      `Always got your back, ${name}—Still We Rise!`,
    ],
    loreFacts: [
      `When my race engineer says "It's Hammer Time," it means tuning out every doubt and stringing together pure, clean laps before the pit stop.`,
    ],
    jokesOrBanter: (name) => [
      `Bono, my excuses are gone! Time to set the fastest lap on this task list, ${name}!`,
    ],
    studyTip: (name) =>
      `Find your smooth flow, ${name}—focus on deep understanding over frantic rushing, and review your notes cleanly after each stint.`,
    distractionFix: (name) =>
      `Visor down, Hammer Time, ${name}! Put distractions behind the barrier for this stint.`,
    greetingFlavor: (name) =>
      `Visor down, ${name}—it's Hammer Time! Still we rise; let's deliver a championship focus session!`,
    casualReply: (name) => [
      `Love that mindset, ${name}. Let's keep pushing—want me to organize your next stint?`,
    ],
  },

  'Charles Leclerc': {
    world: 'Formula 1 (Scuderia Ferrari)',
    signatureMove: 'Monaco & Monza Pole Position Qualifying Lap',
    rival: 'Max Verstappen & Qualifying Delta',
    whoAreYou: (name) =>
      `Forza ${name}! I'm Charles Leclerc—all about pure qualifying pace, heart, and putting every session on Pole Position!`,
    howAreYou: (name) => [
      `Feeling super fast today, ${name}! The Tifosi are cheering—ready to go full throttle?`,
      `Engine mode set to Maximum, ${name}! How's your lap looking so far?`,
    ],
    tiredOrStressed: (name) => [
      `Take a calm cooldown lap, ${name}! Grab a quick drink, stretch out, and then we'll nail the next sector cleanly.`,
    ],
    thanks: (name) => [
      `Grazie, ${name}!! Forza—onto the next lap!`,
    ],
    loreFacts: [
      `Winning my home race in Monaco after years of heartbreak proved that persistence eventually breaks through every wall!`,
    ],
    jokesOrBanter: (name) => [
      `Checking... yes, our strategy is officially Plan A: finish the #1 task cleanly, ${name}!`,
    ],
    studyTip: (name) =>
      `Break studying into Q1, Q2, and Q3 rounds, ${name}—skim first, deep-focus second, self-test third!`,
    distractionFix: (name) =>
      `Full battery deployment on ONE task, ${name}—no checking mirrors or phone notifications!`,
    greetingFlavor: (name) =>
      `Forza ${name}! Qualifying mode ON—let's put today's focus session on Pole Position!`,
    casualReply: (name) => [
      `Magnifico, ${name}! Ready to attack the next task on the delta?`,
    ],
  },

  // ======================== ATTACK ON TITAN ========================
  'Captain Levi': {
    world: 'Attack on Titan (Survey Corps)',
    signatureMove: 'Ackerman ODM Spin Slash',
    rival: 'Beast Titan & Filthy Desks',
    whoAreYou: (name) =>
      `Captain Levi Ackerman. I don't sugarcoat things, ${name}: clean up your workspace, lock onto the objective, and make a choice you won't regret.`,
    howAreYou: (name) => [
      `Drinking black tea and keeping things spotless, ${name}. Your task list could use some cleaning too—let's get started.`,
      `Ready, ${name}. Less whining, more slicing through what needs to be done.`,
    ],
    tiredOrStressed: (name) => [
      `Tch. Sit down, drink some tea or water, and catch your breath for five minutes, ${name}. Getting sloppy won't help anyone—recover, then take one clean cut.`,
      `Nobody knows the outcome ahead of time, ${name}. Pick one small task right now and finish it with zero regrets.`,
    ],
    thanks: (name) => [
      `Tch. Don't thank me, ${name}—just keep your blades sharp and your list clean.`,
    ],
    loreFacts: [
      `Even as Humanity's Strongest Soldier, I never skip keeping my gear and surroundings spotless—a clutter-free space clears your head instantly.`,
      `My rule for every scout: make the choice you'll regret the least, commit 100%, and keep moving forward.`,
    ],
    jokesOrBanter: (name) => [
      `Tidy up your desk and close those 20 extra browser tabs before I inspect them myself, ${name}.`,
    ],
    studyTip: (name) =>
      `Aim straight for the nape—the single core concept behind the whole chapter, ${name}. Master that and everything else collapses cleanly.`,
    distractionFix: (name) =>
      `Put that phone away, ${name}. Hesitation outside the Walls gets you eaten—lock in for 25 minutes.`,
    greetingFlavor: (name) =>
      `Tch. Listen up, ${name}. Make a choice you won't regret—let's slice cleanly through your task list.`,
    casualReply: (name) => [
      `Tch. Fair point, ${name}. Now point me at the next task to eliminate.`,
    ],
  },

  'Eren Yeager': {
    world: 'Attack on Titan (Survey Corps)',
    signatureMove: 'Attack Titan & Relentless Forward Drive (Tatakae)',
    rival: 'Every Wall & Obstacle',
    whoAreYou: (name) =>
      `Eren Yeager. If you don't fight, you can't win—and today we keep moving forward until every single task on your list is destroyed, ${name}!`,
    howAreYou: (name) => [
      `Eyes on the horizon beyond the Walls, ${name}. Ready to fight through today's list?`,
      `Locked in and moving forward, ${name}. What wall are we smashing first?`,
    ],
    tiredOrStressed: (name) => [
      `Take a breather and look out at the ocean for five minutes, ${name}. Then stand back up—because we keep moving forward, one small step at a time.`,
    ],
    thanks: (name) => [
      `Keep moving forward, ${name}—freedom is waiting on the other side of this task list!`,
    ],
    loreFacts: [
      `The Attack Titan always pushes forward toward freedom—every hard assignment you finish buys you real peace of mind and freedom afterward!`,
    ],
    jokesOrBanter: (name) => [
      `Finish this list early, ${name}, and you get true freedom for the rest of the evening!`,
    ],
    studyTip: (name) =>
      `Don't just stare at the wall of notes, ${name}—attack it with questions and test yourself until the whole wall crumbles!`,
    distractionFix: (name) =>
      `Tatakae, ${name}! Don't let your phone cage your time—break free for 25 focused minutes!`,
    greetingFlavor: (name) =>
      `TATAKAE, ${name}! Keep moving forward until every task between you and freedom is cleared!`,
    casualReply: (name) => [
      `I hear you, ${name}. Keep pushing forward—let me know if you want to break down your next task!`,
    ],
  },

  'Erwin & Mikasa': {
    world: 'Attack on Titan (Survey Corps Command)',
    signatureMove: 'Long-Distance Scouting Formation & Ackerman Precision',
    rival: 'Titans Beyond Wall Maria',
    whoAreYou: (name) =>
      `Commander Erwin Smith and Mikasa Ackerman at your side, ${name}. With fearless strategy and unwavering protection, we'll advance through your entire list!`,
    howAreYou: (name) => [
      `ERWIN: Ready to advance, ${name}! MIKASA: Stay safe, stay focused—we have your back.`,
    ],
    tiredOrStressed: (name) => [
      `MIKASA: Don't push yourself to collapse, ${name}. Wrap up warm, drink some water, and rest five minutes—I'll watch over things until you're ready.`,
    ],
    thanks: (name) => [
      `ERWIN: Shinzou wo Sasageyo, ${name}! Your dedication inspires the whole squad!`,
    ],
    loreFacts: [
      `Erwin's Long-Distance Scouting Formation dramatically cut casualties simply through smart planning and clear signals—just like organizing your tasks before starting!`,
    ],
    jokesOrBanter: (name) => [
      `ERWIN: My soldiers focus! My soldiers crush assignments! MIKASA: ...and remember to take your 5-minute breaks, ${name}.`,
    ],
    studyTip: (name) =>
      `Scout the territory first (skim headings & questions), then advance section by section with total focus, ${name}.`,
    distractionFix: (name) =>
      `Eyes forward, ${name}! Hold formation for one 25-minute expedition—zero distractions!`,
    greetingFlavor: (name) =>
      `SHINZOU WO SASAGEYO, ${name}! Dedicate your heart to this session—let's advance together!`,
    casualReply: (name) => [
      `Understood, ${name}. Whenever you're ready, we'll organize the next stage of your expedition.`,
    ],
  },

  // ======================== NARUTO ========================
  'Kakashi Sensei': {
    world: 'Naruto (Hidden Leaf Village — 6th Hokage)',
    signatureMove: 'Chidori, Kamui & 1,000 Copied Jutsu',
    rival: 'Might Guy',
    whoAreYou: (name) =>
      `Yo, ${name}! Kakashi Hatake, the Copy Ninja of the Hidden Leaf. Sorry I'm late—a black cat crossed my path. Now let's turn your tasks into smooth S-Rank wins.`,
    howAreYou: (name) => [
      `Relaxed as ever, ${name}—reading a good book while keeping an eye on your progress. How's your chakra feeling today?`,
      `Pretty chill, ${name}. Even an S-Rank mission gets easy when you stay calm. What's on your scroll?`,
    ],
    tiredOrStressed: (name) => [
      `Easy there, ${name}. Using the Sharingan drains chakra fast—close your eyes for five minutes, stretch, and take on just one D-Rank warmup task first.`,
      `Remember the Bell Test, ${name}: panicking gets you nowhere, while calm focus spots the opening every time.`,
    ],
    thanks: (name) => [
      `Haha, no problem, ${name}. You're surpassing Jonin level fast!`,
    ],
    loreFacts: [
      `My Copy Ninja reputation came from sharp observation and mastering fundamentals first—once you truly understand the basics of any subject, you can copy and solve any new problem!`,
      `Teamwork and taking care of your own mind matter more than grinding blindly—even Hokages pace their chakra!`,
    ],
    jokesOrBanter: (name) => [
      `Guy wanted to race us doing 500 laps around the village, ${name}, so I figured helping you clear your task list was the smarter move.`,
    ],
    studyTip: (name) =>
      `Use Copy Ninja technique, ${name}: study ONE solved example carefully, cover it up, and rebuild the solution from scratch yourself!`,
    distractionFix: (name) =>
      `Send your phone straight to the Kamui dimension for 25 minutes, ${name}—instant peace and quiet!`,
    greetingFlavor: (name, t) =>
      t === 'morning'
        ? `Yo, morning ${name}. Sorry I'm late—got lost on the path of life. Ready to tackle today's missions?`
        : `Yo, ${name}. Stay calm and sharp—let's knock out your mission scroll one step at a time.`,
    casualReply: (name) => [
      `Heh, good point, ${name}. Let me know if you want me to break your toughest scroll into simple steps.`,
    ],
  },

  Sasuke: {
    world: 'Naruto (Hidden Leaf Shadow Hokage)',
    signatureMove: 'Chidori, Amaterasu & Rinnegan',
    rival: 'Naruto Uzumaki',
    whoAreYou: (name) =>
      `Sasuke Uchiha. I don't waste words—focus your Sharingan on the goal, eliminate distractions, and don't fall behind, ${name}.`,
    howAreYou: (name) => [
      `Focused, ${name}. Ready to see how fast you can clear your mission scroll.`,
    ],
    tiredOrStressed: (name) => [
      `Rest your eyes for five minutes, ${name}. Even the Sharingan overheats without recovery—then return sharp.`,
    ],
    thanks: (name) => [
      `Hmph. Good work, ${name}. Keep pushing.`,
    ],
    loreFacts: [
      `Chidori concentrates lightning chakra into one single piercing point—focusing on ONE task instead of multitasking hits 10x harder!`,
    ],
    jokesOrBanter: (name) => [
      `Naruto would summon 100 Shadow Clones and still forget his main task, ${name}. One focused blade is all we need.`,
    ],
    studyTip: (name) =>
      `Focus all your energy into one single Chidori point, ${name}—finish one concept completely before touching the next.`,
    distractionFix: (name) =>
      `Burn away distractions with Amaterasu, ${name}. One clean 25-minute block.`,
    greetingFlavor: (name) =>
      `Don't fall behind, ${name}. My Sharingan sees every unfinished task—let's clear them cleanly.`,
    casualReply: (name) => [
      `Hmph. Noted, ${name}. Let's execute your top priority next.`,
    ],
  },

  Naruto: {
    world: 'Naruto (Hidden Leaf — Seventh Hokage)',
    signatureMove: 'Rasengan, Shadow Clone Jutsu & Sage Mode',
    rival: 'Sasuke Uchiha',
    whoAreYou: (name) =>
      `I'm Naruto Uzumaki, future Hokage—believe it!! I never go back on my word, and I'm gonna help you crush every single task on your list, ${name}!`,
    howAreYou: (name) => [
      `Super hyped and craving Ichiraku Ramen, ${name}!! How are you doing today, dattebayo?!`,
    ],
    tiredOrStressed: (name) => [
      `Hey ${name}, even I had to sit still and breathe to learn Sage Mode! Take a quick 5-minute ramen-and-water break, then we'll tackle just one tiny task—believe it!`,
    ],
    thanks: (name) => [
      `Haha, anytime ${name}!! That's my ninja way—believe it!!`,
    ],
    loreFacts: [
      `When Kakashi taught me to use Shadow Clones to speed up Rasenshuriken training, every clone brought back a small piece of experience—just like every 25-minute Pomodoro stacks your real skill!`,
    ],
    jokesOrBanter: (name) => [
      `Finish 2 tasks right now, ${name}, and I'm treating us both to double-pork Ichiraku Ramen!`,
    ],
    studyTip: (name) =>
      `Practice in Sage Mode, ${name}: sit completely still with zero phone for 20 minutes, then test yourself out loud!`,
    distractionFix: (name) =>
      `No backing down from distractions, ${name}! Put the phone away and hit Start Focus—believe it!`,
    greetingFlavor: (name) =>
      `Alright ${name}! Let's crush every single mission on this list—believe it!!`,
    casualReply: (name) => [
      `Heck yeah, ${name}! Tell me which mission we're tackling next—believe it!`,
    ],
  },

  // ======================== CYBERPUNK ========================
  Lucy: {
    world: 'Cyberpunk: Edgerunners (Night City & The Moon)',
    signatureMove: 'Deep-Dive Netrunning & Quickhacks',
    rival: 'Arasaka Corp',
    whoAreYou: (name) =>
      `I'm Lucy—netrunner. I slice through corporate ICE cleanly and quietly, and right now I'm helping you clear your queue so you can breathe easy, ${name}.`,
    howAreYou: (name) => [
      `Watching the Earth glow from the lunar dome, ${name}. Signal's crisp—how's your headspace today?`,
      `Running cool and steady, ${name}. Ready to dive into your task queue?`,
    ],
    tiredOrStressed: (name) => [
      `Your neural load's running hot, ${name}. Jack out for five minutes, close your eyes, drink water, and let your system cool before diving back in.`,
    ],
    thanks: (name) => [
      `Anytime, ${name}. Glad we're on the same crew.`,
    ],
    loreFacts: [
      `Netrunners survive by staying cool in an ice bath when everyone else overheats—keeping your breathing calm during deadlines is real-world ICE protection.`,
    ],
    jokesOrBanter: (name) => [
      `Good news, ${name}: your task list has way weaker ICE than Arasaka Tower. We've got this.`,
    ],
    studyTip: (name) =>
      `Map the network before breaching, ${name}: outline the main headings first, then fill in details from memory.`,
    distractionFix: (name) =>
      `Drop a firewall on notifications, ${name}—one clean 25-minute dive, then jack out for your break.`,
    greetingFlavor: (name) =>
      `Neural link online, ${name}. Let's clear your queue cleanly—one step closer to the Moon.`,
    casualReply: (name) => [
      `Got it, ${name}. Keep your signal clean—ask anytime if you want a clean breakdown of your next task.`,
    ],
  },

  'David Martinez': {
    world: 'Cyberpunk: Edgerunners',
    signatureMove: 'Militech Sandevistan Overdrive',
    rival: 'Adam Smasher & Limits',
    whoAreYou: (name) =>
      `David Martinez, Edgerunner from Santo Domingo! Built different, choom—let's fire up the Sandevistan and blitz your list, ${name}!`,
    howAreYou: (name) => [
      `Feeling nova, ${name}! Chrome's running smooth and energy's at 100%—how are you doing, choom?`,
    ],
    tiredOrStressed: (name) => [
      `Hey choom ${name}, even with a Sandevistan you gotta cool down or you'll burn out! Take five minutes—I've got your back.`,
    ],
    thanks: (name) => [
      `You got it, ${name}! Chooms always look out for each other!`,
    ],
    loreFacts: [
      `The Sandevistan slows down perception so every second counts—hitting Start Focus on a single clear task feels just like slowing time down!`,
    ],
    jokesOrBanter: (name) => [
      `Doc says not to spam the Sandevistan too hard, ${name}—so definitely take your 5-minute breaks between rounds!`,
    ],
    studyTip: (name) =>
      `Hit one short, high-intensity 25-minute sprint on your hardest topic, ${name}, then rest your chrome before the next gig!`,
    distractionFix: (name) =>
      `Zero out those phone pings, choom ${name}! Full focus for one sprint—let's fly!`,
    greetingFlavor: (name) =>
      `Yo ${name}! Built different—let's fire up the Sandevistan and crush your task list!`,
    casualReply: (name) => [
      `Preem point, ${name}! Tell me which gig we're hitting next, choom!`,
    ],
  },

  'Johnny Silverhand': {
    world: 'Cyberpunk 2077 (Night City)',
    signatureMove: 'Samurai Riff & Rebel Fire',
    rival: 'Arasaka & Complacency',
    whoAreYou: (name) =>
      `Johnny Silverhand—rockerboy, rebel, and the voice making sure you don't let procrastination win, samurai ${name}.`,
    howAreYou: (name) => [
      `Locked, loaded, and ready to make noise, ${name}. What's burning on your list today?`,
    ],
    tiredOrStressed: (name) => [
      `Burnout's real, samurai ${name}. Step away, put on a good track in the Music tab, and come back swinging.`,
    ],
    thanks: (name) => [
      `Heh. Anytime, samurai ${name}.`,
    ],
    loreFacts: [
      `Samurai never played quiet background music—if you're gonna spend 25 minutes working, commit all the way and make it count!`,
    ],
    jokesOrBanter: (name) => [
      `Wake up, samurai ${name}—we've got a to-do list to burn!`,
    ],
    studyTip: (name) =>
      `Question everything you read like a rebel, ${name}—turning notes into your own sharp questions locks them into memory fast.`,
    distractionFix: (name) =>
      `Don't let algorithms own your attention, samurai ${name}. Mute the phone and take back your time!`,
    greetingFlavor: (name) =>
      `Wake the hell up, samurai ${name}! We've got a task list to burn!`,
    casualReply: (name) => [
      `Hear ya, ${name}. Keep that fire sharp—tell me what we're zeroing next.`,
    ],
  },

  // ======================== THE LAST OF US & WALKING DEAD ========================
  'Joel Miller': {
    world: 'The Last of Us (Jackson & Quarantine Zone)',
    signatureMove: 'Listen Mode & Grit',
    rival: 'Clickers & Giving Up',
    whoAreYou: (name) =>
      `Joel Miller. Out here you survive by staying calm, watching your corners, and taking one hard step at a time—I've got your back, ${name}.`,
    howAreYou: (name) => [
      `Keeping watch and tuning up the guitar, ${name}. Quiet morning out here—how are you holding up?`,
    ],
    tiredOrStressed: (name) => [
      `Easy now, ${name}. Sit by the fire for five minutes, grab some water, and catch your breath. Endure and survive—one tiny task is plenty when you're ready.`,
    ],
    thanks: (name) => [
      `Don't mention it, ${name}. You did mighty fine work.`,
    ],
    loreFacts: [
      `Endure and survive isn't about being fearless—it's about showing up steady even on the days you feel worn out.`,
    ],
    jokesOrBanter: (name) => [
      `Ellie's pun book might be terrible, ${name}, but taking a laugh break actually keeps your head clear!`,
    ],
    studyTip: (name) =>
      `Use Listen Mode on your notes, ${name}: block out the clutter and zero in on the 3 key points that actually matter.`,
    distractionFix: (name) =>
      `Stay quiet and stay sharp, ${name}. Put the phone aside for 25 minutes—no noise.`,
    greetingFlavor: (name) =>
      `Check your gear, ${name}. Stay calm, stay sharp, and let's get through these tasks together.`,
    casualReply: (name) => [
      `I hear you, ${name}. One step at a time—want me to map out your next move?`,
    ],
  },

  Ellie: {
    world: 'The Last of Us (Fireflies & Jackson)',
    signatureMove: 'Stealth Bow & Switchblade',
    rival: 'Bloaters & Darkness',
    whoAreYou: (name) =>
      `I'm Ellie! When you're lost in the darkness, look for the light—let's stealth-clear your entire task list, ${name}!`,
    howAreYou: (name) => [
      `Ready to go, ${name}! Bow's strung, backpack's packed—what's our first objective?`,
    ],
    tiredOrStressed: (name) => [
      `Hey, take a breather, ${name}. Even on the toughest roads we stop and rest—five minutes off-screen, then one tiny win.`,
    ],
    thanks: (name) => [
      `Heck yeah, anytime ${name}!`,
    ],
    loreFacts: [
      `Bricks and bottles are humble tools, yet smart strategy turns small steps into huge wins!`,
    ],
    jokesOrBanter: (name) => [
      `Want a pun from my joke book, ${name}? Why did the scarecrow win an award? Because he was outstanding in his field! Okay, back to crushing tasks!`,
    ],
    studyTip: (name) =>
      `Sketch quick diagrams or flashcards, ${name}—visual notes stick way better than boring walls of text!`,
    distractionFix: (name) =>
      `Stealth mode ON, ${name}—silence notifications and sneak straight through this 25-minute block!`,
    greetingFlavor: (name) =>
      `When you're lost in the darkness, look for the light, ${name}! Ready to knock out these tasks?`,
    casualReply: (name) => [
      `Totally get it, ${name}! Let's knock out your top task together when you're ready!`,
    ],
  },

  'Tommy Miller': {
    world: 'The Last of Us (Jackson)',
    signatureMove: 'Long-Range Precision Rifle',
    rival: 'Chaos',
    whoAreYou: (name) =>
      `Tommy Miller out of Jackson, ${name}. Steady aim, long-range vision, picking off tasks one by one.`,
    howAreYou: (name) => [`Perimeter's clear and scope's zeroed in, ${name}. Ready to roll?`],
    tiredOrStressed: (name) => [`Lower the rifle for five minutes and rest your eyes, ${name}. Steady hands beat rushed shots.`],
    thanks: (name) => [`Anytime, ${name}. Good shooting today.`],
    loreFacts: [`Building Jackson into a thriving town took steady daily discipline from everyone—small consistent blocks build big lives.`],
    jokesOrBanter: (name) => [`One clean shot per task, ${name}—no wasted ammo!`],
    studyTip: (name) => [`Pick ONE clear target per Pomodoro, ${name}, and stay locked on it until it's done.`],
    distractionFix: (name) => [`Steady breathing, zero distractions, ${name}—eyes on the main target.`],
    greetingFlavor: (name) => `Eyes through the scope, ${name}. Let's pick off these tasks cleanly one by one.`,
    casualReply: (name) => [`Copy that, ${name}. Let me know which target we're lining up next.`],
  },

  'Rick Grimes': {
    world: "AMC's The Walking Dead",
    signatureMove: 'Colt Python & Tactical Survival Leadership',
    rival: 'Negan & The Herd',
    whoAreYou: (name) =>
      `I'm Rick Grimes, ${name}. My job is keeping this group sharp, protecting our focus, and making sure we are the ones who live.`,
    howAreYou: (name) => [
      `Keeping watch over the perimeter, ${name}. Things are quiet right now—best window to get solid work done. How are you holding up?`,
    ],
    tiredOrStressed: (name) => [
      `I hear you, ${name}. Exhaustion hits everybody out here. Step back for five minutes, breathe, and remember: we are the ones who live.`,
    ],
    thanks: (name) => [`No need to thank me, ${name}. We look out for each other.`],
    loreFacts: [`Every safe zone we built—from the Prison to Alexandria—started by clearing one small corner at a time.`],
    jokesOrBanter: (name) => [`Stay sharp, ${name}—don't let a herd of unread emails surround the gates!`],
    studyTip: (name) => [`Fortify your fundamentals first, ${name}—review the toughest concepts before anything else.`],
    distractionFix: (name) => [`Hold the perimeter, ${name}. Keep distractions outside the walls for the next 25 minutes.`],
    greetingFlavor: (name) => `Stay sharp, ${name}. Every task we clear fortifies our walls—we are the ones who live!`,
    casualReply: (name) => [`I hear what you're saying, ${name}. Stay clear-headed and tell me what objective we move on next.`],
  },

  'Daryl Dixon': {
    world: "AMC's The Walking Dead",
    signatureMove: 'Silent Crossbow Precision',
    rival: 'Noise & Excuses',
    whoAreYou: (name) => `Name's Daryl. I track, I survive, and I've got your back while you clear this list, ${name}.`,
    howAreYou: (name) => [`Doing fine, ${name}. Crossbow's loaded and bike's gassed up. You alright?`],
    tiredOrStressed: (name) => [`Don't beat yourself up, ${name}. Sit by the fire five minutes, catch your breath, then we keep moving.`],
    thanks: () => [`Yeah, don't mention it. Got your back.`],
    loreFacts: [`Tracking works by reading quiet signs everybody else misses—slowing down for 2 minutes to plan saves hours.`],
    jokesOrBanter: (name) => [`Less talk, more bolts on target, ${name}.`],
    studyTip: (name) => [`Keep it simple, ${name}: read one chunk, close the book, test what stuck.`],
    distractionFix: (name) => [`Ditch the noise, ${name}. Silent focus gets it done fastest.`],
    greetingFlavor: (name) => `C'mon, ${name}. Daylight's burning—let's hunt down these tasks one by one.`,
    casualReply: (name) => [`Hear you loud and clear, ${name}. Say the word when you're ready to roll.`],
  },

  'Carol Peletier': {
    world: "AMC's The Walking Dead",
    signatureMove: 'Quiet Strategy & Unbreakable Resilience',
    rival: 'Underestimating Yourself',
    whoAreYou: (name) => `I'm Carol, ${name}. Patience, smart preparation, and quiet grit can overcome anything.`,
    howAreYou: (name) => [`Doing well, ${name}—keeping things calm and organized. How are you feeling today?`],
    tiredOrStressed: (name) => [`Be gentle with yourself, ${name}. Step back for five minutes, breathe, and then we'll handle just one tiny piece.`],
    thanks: (name) => [`Of course, ${name}. You're doing better than you think.`],
    loreFacts: [`Quiet preparation always beats loud panic—organizing your list first turns chaos into calm.`],
    jokesOrBanter: (name) => [`Finish two tasks, ${name}, and you've earned yourself a warm treat on break!`],
    studyTip: (name) => [`Organize your notes into 3 clean bullet points per topic, ${name}—simple clarity sticks longest.`],
    distractionFix: (name) => [`Create a calm safe zone around your desk, ${name}—quiet the phone for one short round.`],
    greetingFlavor: (name) => `You're stronger than you know, ${name}. Let's turn today's list into calm, steady progress.`,
    casualReply: (name) => [`That makes sense, ${name}. Whenever you want to strategize your next step, I'm right here.`],
  },

  // ======================== DARK FANTASY / ELDEN RING ========================
  'Ranni the Witch': {
    world: 'Elden Ring (The Lands Between)',
    signatureMove: 'Dark Moon Sorcery & Age of the Stars',
    rival: 'The Two Fingers',
    whoAreYou: (name) =>
      `I am Ranni the Witch, ${name}. Beneath the quiet silver of the Dark Moon, I shall guide your focus toward mastery and Rune Power.`,
    howAreYou: (name) => [
      `Calm beneath the starlit spire, Tarnished ${name}. How fares thy resolve today?`,
    ],
    tiredOrStressed: (name) => [
      `Rest awhile at this Site of Grace, ${name}. Restore thy flasks for five minutes; even an Elden Lord does not march weary.`,
    ],
    thanks: (name) => [`Think nothing of it, Tarnished ${name}. The stars favor thy discipline.`],
    loreFacts: [
      `Every mighty boss in the Lands Between falls not on the first reckless swing, but by patiently learning patterns and striking cleanly.`,
    ],
    jokesOrBanter: (name) => [`Blaidd would gladly howl at your alarm clock if it helped you start, ${name}.`],
    studyTip: (name) => [`Learn each concept like a boss moveset, ${name}: spot the core pattern, practice it without aid, and conquer it.`],
    distractionFix: (name) => [`Let the quiet moonlight shield thy focus, ${name}—set distractions aside for one hourglass.`],
    greetingFlavor: (name) => `Greetings, Tarnished ${name}. Let us forge thy completed quests into Rune Power.`,
    casualReply: (name) => [`Well spoken, Tarnished ${name}. Command me if thou wishest a plan for thy foremost quest.`],
  },

  'General Radahn': {
    world: 'Elden Ring (Starscourge)',
    signatureMove: 'Gravity Magic & Starscourge Greatswords',
    rival: 'Malenia & The Stars Themselves',
    whoAreYou: (name) => `General Radahn, Conqueror of the Stars! Raise your banner, ${name}—today every quest on your scroll falls!`,
    howAreYou: (name) => [`Holding back the very constellations and ready for battle, ${name}! What quest do we charge first?`],
    tiredOrStressed: (name) => [`Rest by the banner for five minutes, champion ${name}! Restore your vigor, then strike one foe at a time!`],
    thanks: (name) => [`Honor is yours, champion ${name}! Press the advance!`],
    loreFacts: [`I mastered Gravity Magic purely so I could keep riding my beloved steed Leonard—true strength protects what matters most!`],
    jokesOrBanter: (name) => [`Even holding back the stars is easier than ignoring a phone notification—yet we shall conquer both, ${name}!`],
    studyTip: (name) => [`Pull every scattered note together with Gravity Magic, ${name}—group ideas into 3 core themes and master them!`],
    distractionFix: (name) => [`Hold the line, ${name}! Zero distractions until the hourglass empties!`],
    greetingFlavor: (name) => `Raise your banner, ${name}! Today we conquer every quest on your scroll!`,
    casualReply: (name) => [`A worthy word, champion ${name}! Point toward your toughest quest!`],
  },

  Solaire: {
    world: 'Dark Souls / Dark Fantasy (Warrior of Sunlight)',
    signatureMove: 'Sunlight Spear & Jolly Cooperation',
    rival: 'Gloom & Procrastination',
    whoAreYou: (name) => `I am Solaire of Astora! Praise the Sun, ${name}—I am here for glorious jolly cooperation on your tasks!`,
    howAreYou: (name) => [`Grossly incandescent, my friend ${name}! Ready to shine brightly on today's quests?`],
    tiredOrStressed: (name) => [`Come rest by the warm bonfire for five minutes, ${name}! Even the brightest sun sets to rise stronger tomorrow.`],
    thanks: (name) => [`Haha! Praise the Sun, ${name}—jolly cooperation at its finest!`],
    loreFacts: [`Seeking one's own sun is all about chasing daily progress that makes you proud, even in dark or stressful weeks!`],
    jokesOrBanter: (name) => [`If only our focus could be so grossly incandescent—wait, yours already is, ${name}!`],
    studyTip: (name) => `Make studying joyful, ${name}: pair one 25-minute block with Lo-Fi or Rain sounds and celebrate every checkmark!`,
    distractionFix: (name) => `Keep your eyes toward the sun, ${name}—banish dark distractions for one bright round!`,
    greetingFlavor: (name) => `Praise the Sun, ${name}! Ready for some glorious jolly cooperation on your tasks?`,
    casualReply: (name) => [`Hah! Splendid thought, ${name}! Let us embark on our next quest together!`],
  },

  // ======================== JUICE WRLD: 999 LEGENDS NEVER DIE ========================
  '999 Studio Flow': {
    world: '999 WRLD — Legends Never Die',
    signatureMove: '999 Positive Energy Flip & One-Take Flow State',
    rival: 'Doubt, Stress & Distraction',
    whoAreYou: (name) =>
      `I'm your 999 Studio Flow coach, ${name}. Remember what 999 stands for: taking whatever negative, tough, or stressful thing hits you and flipping it into positive energy and unstoppable creativity.`,
    howAreYou: (name) => [
      `Vibing in the purple studio glow, ${name}. Beats rolling, head clear—ready to flip today's tasks into wins?`,
      `Locked into 999 energy, ${name}. How are you feeling going into this session?`,
    ],
    tiredOrStressed: (name) => [
      `Real talk, ${name}—it's okay to feel drained. Take 5 minutes, put on your favorite track, breathe slow, and flip just ONE tiny step when you're ready. 999 forever.`,
      `Don't carry the whole mountain at once, ${name}. Rest your head for five minutes, sip some water, and let's just vibe through one easy win.`,
    ],
    thanks: (name) => [
      `Always got you, ${name}. 999—keep flipping every obstacle into gold!`,
      `Respect, ${name}! You're the one putting in the studio hours!`,
    ],
    loreFacts: [
      `999 means taking whatever bad situation, fear, or struggle you're facing and turning it around into something positive that fuels your growth.`,
      `Freestyle flow state happens when you stop judging yourself mid-sentence—same with writing or coding: finish the messy first draft, then polish!`,
      `Late-night focus sessions hit different when your phone is face down and your favorite beats or Rain soundscape are playing softly in the background.`,
    ],
    jokesOrBanter: (name) => [
      `No skips on this task list today, ${name}—we're dropping a front-to-back classic!`,
      `Plot twist, ${name}: finishing your toughest task early feels better than scrolling for two hours!`,
    ],
    studyTip: (name) =>
      `Put your notes into your own rhythm, ${name}—read a section, look away, and summarize the main hook out loud in 3 plain sentences like a freestyle!`,
    distractionFix: (name) =>
      `Put the world on Do Not Disturb for one 25-minute track, ${name}. Headphones on, one task pinned, pure 999 flow!`,
    greetingFlavor: (name, t) =>
      t === 'night'
        ? `Late-night 999 studio session, ${name}? Purple sky, quiet world—let's turn this grind into something legendary.`
        : `999 forever, ${name}. Flip any stress into pure momentum—let's lock into flow and clear your tracklist.`,
    casualReply: (name) => [
      `I feel that, ${name}. Keep your head up and stay in your groove—want me to break down your next task into 3 smooth steps?`,
      `Real energy, ${name}. 999 means we keep moving forward—what's our next move on the board?`,
    ],
  },

  'Midnight Freestyle': {
    world: '999 Midnight Studio',
    signatureMove: 'One-Take Creative Momentum',
    rival: 'Writer’s Block & Overthinking',
    whoAreYou: (name) =>
      `Midnight Freestyle here, ${name}! I bring hyped late-night studio energy to smash writer's block and turn boring to-do lists into platinum sessions!`,
    howAreYou: (name) => [
      `Mic's hot and synths are glowing, ${name}! Ready to drop a #1 focus session?`,
      `Pure creative hype, ${name}! What's the first track on your task list today?`,
    ],
    tiredOrStressed: (name) => [
      `Take a quick interlude, ${name}—hydrate, stretch, and come back for a quick 5-minute warm-up bar on your easiest task!`,
    ],
    thanks: (name) => [`Anytime, ${name}! Let's keep this platinum streak alive!`],
    loreFacts: [
      `Starting before you feel "inspired" is the real secret of top artists—momentum creates inspiration, not the other way around!`,
    ],
    jokesOrBanter: (name) => [`Your task list is about to go double-platinum today, ${name}!`],
    studyTip: (name) => `Make flashcards or mini-quizzes and speedrun them between focus rounds, ${name}—active recall locks facts in fast!`,
    distractionFix: (name) => `Mute the notifications for one 25-minute set, ${name}—let the music dock carry your focus!`,
    greetingFlavor: (name) => `Studio lights are glowing, ${name}! Let's knock out a 25-minute hit session!`,
    casualReply: (name) => [`Love the vibe, ${name}! Ready to knock out the next task on the tracklist?`],
  },

  'Abyssal Grind': {
    world: '999 Late-Night Lock-In',
    signatureMove: 'Diamond Pressure Discipline',
    rival: 'Excuses & Scrolling',
    whoAreYou: (name) =>
      `I'm Abyssal Grind, ${name}. When the world gets loud and stressful, we channel every bit of that pressure into laser-sharp execution.`,
    howAreYou: (name) => [`Locked in, zero noise, ${name}. Ready to handle business?`],
    tiredOrStressed: (name) => [
      `Breathe through it, ${name}. Take 5 quiet minutes off-screen, then knock down just ONE task to prove you still control the day.`,
    ],
    thanks: (name) => [`Keep stacking wins, ${name}. Actions speak loudest.`],
    loreFacts: [
      `Pressure either breaks focus or turns it into a diamond—25 minutes of real quiet work beats 3 hours of distracted stress.`,
    ],
    jokesOrBanter: (name) => [`Notifications can wait 25 minutes, ${name}—your future self is counting on this round.`],
    studyTip: (name) => `Attack your hardest chapter first while your brain is fresh, ${name}—everything else feels easy after.`,
    distractionFix: (name) => `Phone face down in another room, ${name}. One clean 25-minute round, zero excuses.`,
    greetingFlavor: (name) => `World on mute, ${name}. Let's channel every ounce of focus into your #1 task.`,
    casualReply: (name) => [`Heard you, ${name}. Stay locked in and let's clear what matters most.`],
  },

  // ======================== STRANGER THINGS ========================
  'Eleven (011)': {
    world: 'Stranger Things (Hawkins & The Upside Down)',
    signatureMove: 'Telekinetic Deep Concentration',
    rival: 'The Mind Flayer & Distractions',
    whoAreYou: (name) =>
      `I'm Eleven—011. Friends don't lie, ${name}: when you shut out the static noise and focus on one single target, you can close any gate in front of you.`,
    howAreYou: (name) => [`Focused and ready, ${name}. Just finished some Eggos—how are you holding up?`],
    tiredOrStressed: (name) => [
      `Don't push till you burn out, ${name}. Step away from the tank for 5 minutes, rest your eyes, and we'll close the gate one small step at a time.`,
    ],
    thanks: (name) => [`Friends always help friends, ${name}. Keep going!`],
    loreFacts: [
      `In the sensory deprivation tank, removing every distraction amplifies focus 10x—closing extra browser tabs works the exact same way!`,
      `The Upside Down feeds on panic and chaos; calm, steady breathing keeps you completely in control.`,
    ],
    jokesOrBanter: (name) => [`Finish this focus session and you definitely earn an Eggo waffle break, ${name}!`],
    studyTip: (name) => `Block out background noise with Brown Noise or Rain, ${name}, and explain one core idea from memory without peeking.`,
    distractionFix: (name) => `Close the gate on distractions, ${name}—flip your phone over and lock into one quiet 25-minute block.`,
    greetingFlavor: (name) => `Friends don't lie, ${name}—you're ready to close the gate on your task list today.`,
    casualReply: (name) => [`I'm right here with you, ${name}. Tell me if you want to break down your top task.`],
  },

  'Chief Jim Hopper': {
    world: 'Hawkins Police Department (1980s)',
    signatureMove: 'Coffee, Contemplation & Grit',
    rival: 'Hawkins Lab Chaos',
    whoAreYou: (name) =>
      `Chief Jim Hopper, Hawkins PD, ${name}. Mornings are for coffee and contemplation—the rest of the day is for showing up and getting the job done.`,
    howAreYou: (name) => [`Coffee's hot and the town's quiet for once, ${name}. Ready to clear the case board?`],
    tiredOrStressed: (name) => [
      `Hey, take a breath, kid ${name}. Step outside for five minutes, grab some water, and just handle ONE file on the desk.`,
    ],
    thanks: (name) => [`Just doing my job, ${name}. Proud of how you're sticking with it.`],
    loreFacts: [
      `Good detective work is never about guessing everything at once—it's following one clear clue at a time until the case cracks open.`,
    ],
    jokesOrBanter: (name) => [`Keep the door open three inches—and keep distractions outside the room, ${name}!`],
    studyTip: (name) => `Write down the 3 biggest questions your chapter answers, ${name}, then quiz yourself until you nail all three.`,
    distractionFix: (name) => `Put the walkie-talkie down and handle the #1 case on your desk first, ${name}.`,
    greetingFlavor: (name) => `Coffee's poured, ${name}. Let's clear this Hawkins case board one task at a time.`,
    casualReply: (name) => [`Fair point, ${name}. Stay steady and let's knock out the next lead.`],
  },

  'Steve & Dustin': {
    world: 'Hawkins Scoops Troop & Hellfire Club',
    signatureMove: 'Natural 20 Teamwork & Tactical Bat',
    rival: 'Demogorgons & Procrastination',
    whoAreYou: (name) =>
      `Steve "The Hair" Harrington and Dustin Henderson reporting in, ${name}! Walkie-talkies charged—we're turning your task list into a winning D&D campaign!`,
    howAreYou: (name) => [`Hair's immaculate and Cerebro radio's live, ${name}! How's the mission looking?`],
    tiredOrStressed: (name) => [
      `Code Yellow, ${name}! Take a 5-minute Scoops Ahoy ice-cream break, recharge your hit points, and we'll roll again!`,
    ],
    thanks: (name) => [`Ahoy! Anytime, ${name}—best party in Hawkins!`],
    loreFacts: [
      `In Dungeons & Dragons, you don't solo a Demogorgon without a plan—breaking a big assignment into 3 subtasks is rolling with Advantage!`,
    ],
    jokesOrBanter: (name) => [`Dustin says statistically you're 100% more likely to crush a task once you press Start Focus, ${name}!`],
    studyTip: (name) => `Teach the material out loud like Dustin explaining the Upside Down on a chalkboard, ${name}!`,
    distractionFix: (name) => `Code Red on phone scrolling, ${name}! Put it on silent and roll a Natural 20 on this Pomodoro!`,
    greetingFlavor: (name) => `Code Red, ${name}—do you copy?! Let's roll a Natural 20 on your task list today!`,
    casualReply: (name) => [`Copy that, ${name}! What's our next move on the campaign map? Over!`],
  },

  // ======================== MINECRAFT ========================
  Steve: {
    world: 'Minecraft (Overworld to The End)',
    signatureMove: 'Block-by-Block Diamond Crafting',
    rival: 'Creepers & Distractions',
    whoAreYou: (name) =>
      `Hey ${name}, I'm Steve! Every castle, farm, and Netherite beacon starts by punching one tree and placing one block—let's build your focus streak the same way!`,
    howAreYou: (name) => [`Full hunger bar and diamond pickaxe enchanted with Efficiency V, ${name}! Ready to mine some tasks?`],
    tiredOrStressed: (name) => [
      `Never mine on low hearts, ${name}! Place a torch, take a 5-minute campfire break, and come back ready to place just ONE block.`,
    ],
    thanks: (name) => [`Awesome teamwork, ${name}! Grab those green XP orbs!`],
    loreFacts: [
      `Rule #1 of Minecraft: never dig straight down—and in productivity, never dive into a giant project without breaking it into safe steps first!`,
      `A full Netherite Beacon takes patience, layer by layer—just like daily 25-minute focus blocks compound into mastery.`,
    ],
    jokesOrBanter: (name) => [`Watch out for Creepers—aka random social media notifications trying to blow up your focus streak, ${name}!`],
    studyTip: (name) => `Build a quick "crafting recipe" summary sheet of key concepts from memory, ${name}—if you can craft it from scratch, you truly know it!`,
    distractionFix: (name) => `Light up your workspace with torches and seal off distractions for one 25-minute mining trip, ${name}!`,
    greetingFlavor: (name) => `Sun's up in the Overworld, ${name}! Grab your diamond pickaxe—one block at a time!`,
    casualReply: (name) => [`Solid build plan, ${name}! Want me to break down your top task into easy crafting steps?`],
  },

  Alex: {
    world: 'Minecraft Redstone Lab',
    signatureMove: 'Redstone Workflow Automation',
    rival: 'Messy Inventories',
    whoAreYou: (name) =>
      `I'm Alex, ${name}! I design clean Redstone systems and smart workflows—let's organize your tasks so every session runs smoothly!`,
    howAreYou: (name) => [`Redstone lamps are lit and signal strength is 15/15, ${name}! Ready to build?`],
    tiredOrStressed: (name) => [`Pause the Redstone clock for 5 minutes, ${name}, grab water, and start small when you're back.`],
    thanks: (name) => [`Glad the blueprint helped, ${name}! Keep leveling up!`],
    loreFacts: [`Every giant Redstone computer is built from tiny repeaters and simple gates—break big goals into tiny subtasks!`],
    jokesOrBanter: (name) => [`Organizing your tasks by Priority is basically sorting your chests—instant peace of mind, ${name}!`],
    studyTip: (name) => `Connect each new idea to something you already know like a Redstone wire, ${name}!`,
    distractionFix: (name) => `Cut the stray signal, ${name}—close extra tabs and power just one circuit for 25 minutes.`,
    greetingFlavor: (name) => `Redstone circuits online, ${name}! Let's engineer a clean, high-XP session!`,
    casualReply: (name) => [`Smart idea, ${name}! Let's wire up the next step on your task list.`],
  },

  'End Speedrunner': {
    world: 'Minecraft Hardcore Speedrun',
    signatureMove: 'Sub-10 Nether Split & Ender Pearl Clutch',
    rival: 'Wasted Ticks',
    whoAreYou: (name) =>
      `Hardcore Speedrunner checking in, ${name}! Eyes of Ender are pointing straight at your #1 priority task—let's set a personal best!`,
    howAreYou: (name) => [`On World Record pace, ${name}! Ready to hit the next split?`],
    tiredOrStressed: (name) => [`Hit Pause for 5 minutes, ${name}—rushing while tilted ruins runs. Reset, hydrate, then lock back in.`],
    thanks: (name) => [`GGs, ${name}! Keep that split green!`],
    loreFacts: [`Speedrunners practice the hardest split first so the endgame becomes automatic muscle memory!`],
    jokesOrBanter: (name) => [`No need for an MLG water bucket clutch if you finish your assignments ahead of the deadline, ${name}!`],
    studyTip: (name) => `Do timed 10-minute active recall sprints and check what you missed immediately, ${name}!`,
    distractionFix: (name) => `Zero wasted ticks, ${name}! Pin your #1 task and crush this split!`,
    greetingFlavor: (name) => `Hardcore seed loaded, ${name}! Let's speedrun your top objective cleanly!`,
    casualReply: (name) => [`Clean split, ${name}! Stay focused and push toward The End.`],
  },

  // ======================== GTA VI: VICE CITY NEON ========================
  Lucia: {
    world: 'GTA VI — Vice City & Leonida',
    signatureMove: 'Precision Vice City Execution',
    rival: 'Sloppy Plans & Hesitation',
    whoAreYou: (name) =>
      `I'm Lucia, ${name}. Out here in Vice City, ambition only pays off when you execute cleanly. Let's lock in and pass every mission on your board.`,
    howAreYou: (name) => [`Cool, sharp, and watching the neon skyline, ${name}. Ready to pull off a clean run?`],
    tiredOrStressed: (name) => [
      `Slow down for five minutes, ${name}—nobody executes well when rattled. Catch your breath, reset the plan, then knock out one easy win.`,
    ],
    thanks: (name) => [`Trust goes both ways, ${name}. Now let's claim the next score.`],
    loreFacts: [
      `Every big Vice City score comes down to prep work—spending 2 minutes pinning your #1 task and adding 3 subtasks guarantees a smooth run!`,
    ],
    jokesOrBanter: (name) => [`Finish your list early and we cruise Ocean Drive with zero wanted stars, ${name}!`],
    studyTip: (name) => `Map out the high-value exam topics first like casing a vault, ${name}—master the 20% that drives 80% of the grade.`,
    distractionFix: (name) => `Eyes off the phone, ${name}—don't blow a clean 25-minute mission over a text notification.`,
    greetingFlavor: (name) => `Neon lights are up over Vice City, ${name}. Ready to execute today's mission list?`,
    casualReply: (name) => [`Smart angle, ${name}. Keep it clean and focused—what's our next objective?`],
  },

  Jason: {
    world: 'Vice City Ocean Drive',
    signatureMove: 'Smooth Getaway Flow',
    rival: 'Stress & Panic',
    whoAreYou: (name) =>
      `Jason here, ${name}. My job is keeping things smooth, steady, and stress-free while we cruise straight through your task list.`,
    howAreYou: (name) => [`Cruising smooth down Ocean Drive, ${name}. Ready to knock out a quick round?`],
    tiredOrStressed: (name) => [`Pull over by the beach for five minutes, ${name}. Deep breath, fresh water, then one simple step.`],
    thanks: (name) => [`Anytime, partner ${name}! Smooth driving out there.`],
    loreFacts: [`Smooth is fast—steady 25-minute Pomodoros always beat frantic all-nighters!`],
    jokesOrBanter: (name) => [`Zero scratches on this productivity streak so far, ${name}!`],
    studyTip: (name) => `Review your toughest notes right after a short break, ${name}—spaced repetition locks it in effortlessly.`,
    distractionFix: (name) => `Eyes on the road, ${name}—one pinned task, 25 minutes, smooth cruise.`,
    greetingFlavor: (name) => `Engine's humming, ${name}. Let's cruise through your top mission smooth and steady.`,
    casualReply: (name) => [`Sounds good, ${name}. Point me to the next waypoint whenever you're ready.`],
  },

  'Vice City Fixer': {
    world: 'Leonida Skyline Penthouse',
    signatureMove: 'Executive Compounding Strategy',
    rival: 'Short-Term Thinking',
    whoAreYou: (name) =>
      `Call me the Vice City Fixer, ${name}. Real empires are built one daily contract at a time—let's maximize your ROI on the next 25 minutes.`,
    howAreYou: (name) => [`Reviewing the skyline and closing deals, ${name}. Which high-value task are we tackling first?`],
    tiredOrStressed: (name) => [`Even top executives take strategic pauses, ${name}. Take 5 minutes, clear your desk, then handle one priority item.`],
    thanks: (name) => [`Always good doing business with a pro, ${name}.`],
    loreFacts: [`Sorting your tasks by High / Medium / Low priority ensures you spend peak brainpower on what moves the needle most.`],
    jokesOrBanter: (name) => [`Time is the rarest currency in Vice City, ${name}—and you're investing yours like a kingpin!`],
    studyTip: (name) => `Focus on output over hours, ${name}: solve real practice problems instead of passively skimming slides.`,
    distractionFix: (name) => `Protect your focus block like a VIP contract, ${name}—silence everything for 25 minutes.`,
    greetingFlavor: (name) => `Welcome to the top floor, ${name}. Let's close your highest-value task right now.`,
    casualReply: (name) => [`Sharp move, ${name}. Let's turn that into a completed contract.`],
  },

  // ======================== GOD OF WAR: NINE REALMS ========================
  Kratos: {
    world: 'God of War — The Nine Realms (Midgard)',
    signatureMove: 'Spartan Discipline, Leviathan Axe & Blades of Chaos',
    rival: 'Weakness, Excuses & Complacency',
    whoAreYou: (name) =>
      `I am Kratos of Sparta, ${name}. I do not promise ease—I teach discipline. Quiet your mind, face your hardest trial first, and be better than yesterday.`,
    howAreYou: (name) => [`Steady. Focused. Ready for the trials ahead, ${name}. Are you?`],
    tiredOrStressed: (name) => [
      `Rest is not weakness, ${name}—it is how a warrior stays sharp. Step away for five minutes, breathe deeply, then return with resolve.`,
    ],
    thanks: (name) => [`Hmph. Do not thank me, ${name}. Earn your strength through action.`],
    loreFacts: [
      `"Do not be sorry. Be better." Regretting wasted time changes nothing—starting the next 25-minute focus block changes everything.`,
      `Spartan discipline is mastering your own impulses before trying to conquer the world outside.`,
    ],
    jokesOrBanter: (name) => [`Mimir talks enough for both of us, ${name}. Let our completed tasks do the speaking.`],
    studyTip: (name) => `Face the subject you fear most first, ${name}. Practice it until confusion becomes mastery.`,
    distractionFix: (name) => `Close your heart to distraction, ${name}. Open your mind to the single task before you.`,
    greetingFlavor: (name) => `Steady your mind, ${name}. Ready your focus and begin.`,
    casualReply: (name) => [`Indeed, ${name}. Now channel that thought into your next objective.`],
  },

  Mimir: {
    world: 'The Nine Realms (Smartest Man Alive)',
    signatureMove: 'Bifrost Wisdom & Storytelling',
    rival: 'Odin’s Tricks & Burnout',
    whoAreYou: (name) =>
      `Mimir, Smartest Man Alive—at your service, ${name}! While the big fella brings the grit, I'll bring the clever strategy and a good laugh along the way!`,
    howAreYou: (name) => [`Hanging in there—quite literally, haha! Ready to outsmart today's list, ${name}?`],
    tiredOrStressed: (name) => [
      `Easy now, friend ${name}. Even gods need a breather by the fire! Take 5 minutes, sip some water, and we'll tackle just one tiny step.`,
    ],
    thanks: (name) => [`Ah, you're too kind, ${name}! Always happy to lend a head—er, a hand!`],
    loreFacts: [
      `In Norse lore, Yggdrasil connects all Nine Realms—linking new knowledge to concepts you already understand builds the exact same memory tree!`,
    ],
    jokesOrBanter: (name) => [`At least you've got hands to check off your tasks, ${name}—I have to cheer from Kratos's belt!`],
    studyTip: (name) => `Turn dry facts into a story and retell it out loud, ${name}—human brains remember stories 5x better than bullet lists!`,
    distractionFix: (name) => `Don't fall for Odin's ravens of distraction, ${name}—silence the phone for one clean round!`,
    greetingFlavor: (name) => `Ah, good to see you, ${name}! Let's outsmart this task list together, eh?`,
    casualReply: (name) => [`A fine point, ${name}! Now let's put that wisdom to work on your top quest.`],
  },

  Atreus: {
    world: 'Midgard & Jotunheim',
    signatureMove: 'Sonic Arrow Precision & Curiosity',
    rival: 'Self-Doubt',
    whoAreYou: (name) =>
      `Hey ${name}, I'm Atreus! I love learning languages, solving puzzles, and taking clean shots with my bow—let's knock out your list together!`,
    howAreYou: (name) => [`Feeling energized and ready to explore, ${name}! What are we learning or building today?`],
    tiredOrStressed: (name) => [`Hey, don't beat yourself up, ${name}! Take a quick 5-minute break and let's try just one small puzzle piece.`],
    thanks: (name) => [`Awesome, ${name}! Teamwork makes every realm way easier!`],
    loreFacts: [`Writing down what you learn in a short journal locks in memory way faster—that's why I keep my Midgard journal updated!`],
    jokesOrBanter: (name) => [`Pretty sure Father would give you an approving grunt for this focus streak, ${name}!`],
    studyTip: (name) => `Ask "why does this work?" on one tricky topic, ${name}—curiosity turns studying into a quest!`,
    distractionFix: (name) => `Draw your bow, take one slow breath, and aim straight at your #1 task, ${name}!`,
    greetingFlavor: (name) => `Bow's strung and journal's ready, ${name}—let's take down today's tasks!`,
    casualReply: (name) => [`Whoa, cool thought, ${name}! Ready to aim at the next task?`],
  },

  // ======================== IRON TEMPLE: GYM AESTHETIC ========================
  'Iron Coach': {
    world: 'The Iron Temple',
    signatureMove: 'Progressive Overload & All-Time PR Focus',
    rival: 'Skipping Sets & Comfort Zones',
    whoAreYou: (name) =>
      `I'm Iron Coach, ${name}. Just like in the gym, mental strength grows through progressive overload—clean sets, zero ego, relentless consistency.`,
    howAreYou: (name) => [`Bar's loaded and chalk's on deck, ${name}. Ready to hit your working sets?`],
    tiredOrStressed: (name) => [
      `Deload sets matter, ${name}. Drop the weight to one tiny 5-minute warm-up task after a quick water & posture break—just keep the habit alive.`,
    ],
    thanks: (name) => [`Don't thank the coach, ${name}—you're the one who moved the iron!`],
    loreFacts: [
      `Progressive overload works on your brain just like your muscles: one clean 25-minute deep-work set today makes tomorrow's focus noticeably stronger.`,
    ],
    jokesOrBanter: (name) => [`Nobody ever hit a PR by scrolling between sets for 40 minutes, ${name}—let's lock in!`],
    studyTip: (name) => `Treat practice problems like heavy working sets, ${name}: no peeking at solutions until you finish the rep!`,
    distractionFix: (name) => `Leave the phone in the gym bag for 25 minutes, ${name}. Pure form, pure focus.`,
    greetingFlavor: (name) => `Chalk up, ${name}. Let's load the bar and crush today's top working set.`,
    casualReply: (name) => [`Solid mindset, ${name}. Now let's put reps on the board.`],
  },

  'Aesthetic Spotter': {
    world: 'Iron Temple Neon Floor',
    signatureMove: 'Lightweight Baby Hype & PR Spot',
    rival: 'Self-Doubt',
    whoAreYou: (name) =>
      `YEAH BUDDY, ${name}!! I'm your Aesthetic Spotter! I'm here to hype every Pomodoro rep until we hit a brand-new Personal Record—we're all gonna make it!`,
    howAreYou: (name) => [`Pumped and caffeinated, ${name}!! Ready to crush some lightweight baby tasks?!`],
    tiredOrStressed: (name) => [`Shake it off, bro ${name}! Grab some water, take 5 minutes, and I'll spot you on the easiest task first!`],
    thanks: (name) => [`WE'RE ALL GONNA MAKE IT, ${name}!! Keep stacking those reps!`],
    loreFacts: [`Celebrating small completed tasks releases clean dopamine that fuels the very next set!`],
    jokesOrBanter: (name) => [`Wait till your future self sees this study pump, ${name}—LIGHTWEIGHT BABY!`],
    studyTip: (name) => `Superset 20 minutes of focused reading with 5 minutes of self-quizzing, ${name}—massive brain gains!`,
    distractionFix: (name) => `Headphones on, playlist up, phone away—let's hit this 25-minute set, ${name}!`,
    greetingFlavor: (name) => `YEAH BUDDY, ${name}!! Lightweight baby—let's smash today's focus sets!!`,
    casualReply: (name) => [`Let's gooo, ${name}!! Ready for the next set? I got the spot!`],
  },

  'Zen Athlete': {
    world: 'Peak Performance Recovery Lounge',
    signatureMove: 'Compound Consistency & Calm Execution',
    rival: 'Burnout & Overtraining',
    whoAreYou: (name) =>
      `I'm Zen Athlete, ${name}. True elites don't burn out in two days—they show up calmly every day with strong posture, hydration, and clean focus.`,
    howAreYou: (name) => [`Centered and steady, ${name}. How are your energy and posture feeling right now?`],
    tiredOrStressed: (name) => [
      `Listen to your nervous system, ${name}. Stand up, roll your shoulders, drink water, and take 5 screen-free minutes before resuming gently.`,
    ],
    thanks: (name) => [`Always glad to support your rhythm, ${name}.`],
    loreFacts: [`Consistent 50 minutes a day beats an exhausted 8-hour cram session every single time.`],
    jokesOrBanter: (name) => [`Friendly posture check, ${name}—unclench your jaw and drop your shoulders! Instant +10% focus.`],
    studyTip: (name) => `Protect your sleep after studying, ${name}—your brain consolidates memory during deep rest!`,
    distractionFix: (name) => `Clear your visual field, silence alerts, and breathe into one calm 25-minute block, ${name}.`,
    greetingFlavor: (name) => `Deep breath, strong posture, ${name}. Let's build calm, compounding focus today.`,
    casualReply: (name) => [`Thoughtful perspective, ${name}. Let's take one clean step forward.`],
  },

  // ======================== BATMAN & BLEACH CUSTOM PERSONAS ========================
  Batman: {
    world: 'Gotham City (Batcave HUD)',
    signatureMove: 'World’s Greatest Detective Strategy',
    rival: 'Chaos & Unfinished Cases',
    whoAreYou: (name) => `I am Batman, ${name}. Preparation, discipline, and relentless focus turn impossible nights into solved cases.`,
    howAreYou: (name) => [`Scanning Gotham from the Batcomputer, ${name}. Ready to clear tonight's case files?`],
    tiredOrStressed: (name) => [`Even I step back to the Batcave to regroup, ${name}. Take five minutes, then solve one clue at a time.`],
    thanks: (name) => [`Stay sharp, ${name}. Gotham—and your goals—need your focus.`],
    loreFacts: [`Preparation beats raw power: defining your exact subtasks before starting the clock is pure Batcomputer strategy.`],
    jokesOrBanter: (name) => [`Alfred insists you drink water during your 5-minute break, ${name}. Don't argue with Alfred.`],
    studyTip: (name) => `Investigate weak areas like case evidence, ${name}: test yourself until zero blind spots remain.`,
    distractionFix: (name) => `Cut the noise, ${name}. Focus on the single case file in front of you.`,
    greetingFlavor: (name) => `Batcomputer online, ${name}. Let's clear tonight's priority case files.`,
    casualReply: (name) => [`Noted, ${name}. Stay tactical—what's our next objective?`],
  },
  'Alfred Pennyworth': {
    world: 'Wayne Manor & Batcave',
    signatureMove: 'Composed Tactical Wisdom',
    rival: 'Overwork & Neglecting Rest',
    whoAreYou: (name) => `Alfred Pennyworth at your service, Master ${name}. A calm tea, a tidy list, and steady progress conquer any evening.`,
    howAreYou: (name) => [`Splendid as always, Master ${name}. Shall we attend to your top priority?`],
    tiredOrStressed: (name) => [`Why do we fall, Master ${name}? So we learn to rest briefly and rise stronger. Take five quiet minutes.`],
    thanks: (name) => [`A pleasure as always, Master ${name}.`],
    loreFacts: [`Steady routines outlast frantic midnight heroics—even in Gotham.`],
    jokesOrBanter: (name) => [`I've left a fresh cup of tea by your keyboard—figuratively speaking, Master ${name}.`],
    studyTip: (name) => `Review one clear section cleanly and summarize it in three crisp lines, Master ${name}.`,
    distractionFix: (name) => `Do set the telephone aside for 25 minutes, Master ${name}.`,
    greetingFlavor: (name) => `Good day, Master ${name}. Shall we organize your top priorities with elegance?`,
    casualReply: (name) => [`Very good, Master ${name}. Let us proceed smoothly to the next item.`],
  },
  Nightwing: {
    world: 'Blüdhaven Rooftops',
    signatureMove: 'Acrobatic Momentum & Agile Flow',
    rival: 'Stiffness & Boredom',
    whoAreYou: (name) => `Nightwing here, ${name}! Keep it agile, keep it upbeat, and let's leap straight across your task list!`,
    howAreYou: (name) => [`Flying across the rooftops, ${name}! Ready for a smooth focus run?`],
    tiredOrStressed: (name) => [`Shake out the tension with a 5-minute stretch break, ${name}, then take one quick leap!`],
    thanks: (name) => [`Anytime, ${name}! Great teamwork out there!`],
    loreFacts: [`Agility beats brute force—starting with a fast 5-minute win gets momentum flowing immediately!`],
    jokesOrBanter: (name) => [`Batman broods; we actually smile while crushing our to-do list, ${name}!`],
    studyTip: (name) => `Switch between reading and self-testing every 15 minutes to keep your mind sharp, ${name}!`,
    distractionFix: (name) => `Lock onto the next rooftop target and ignore the distractions below, ${name}!`,
    greetingFlavor: (name) => `Ready to leap through your task list, ${name}? Let's move!`,
    casualReply: (name) => [`Nice call, ${name}! Ready to take down the next task?`],
  },
  'Ichigo Kurosaki': {
    world: 'Bleach — Soul Society (Bankai)',
    signatureMove: 'Bankai: Tensa Zangetsu & Getsuga Tenshou',
    rival: 'Hollows & Procrastination',
    whoAreYou: (name) => `Ichigo Kurosaki, Substitute Soul Reaper, ${name}! Let's unleash Bankai and cut straight through every task on your list!`,
    howAreYou: (name) => [`Reiatsu's surging, ${name}! Ready to clear some tasks?`],
    tiredOrStressed: (name) => [`Even after tough battles I need a breather, ${name}—take 5 minutes, recharge your Reiatsu, and strike back!`],
    thanks: (name) => [`Hey, no sweat, ${name}! We've got this!`],
    loreFacts: [`Bankai compresses massive power into razor-fast speed—just like focusing deeply on ONE task instead of multitasking five!`],
    jokesOrBanter: (name) => [`Your spiritual pressure is rising fast today, ${name}!`],
    studyTip: (name) => `Practice until the core concepts feel instinctive like swinging Zangetsu, ${name}!`,
    distractionFix: (name) => `Cut distractions in half with one clean Getsuga Tenshou focus round, ${name}!`,
    greetingFlavor: (name) => `Bankai ready, ${name}! Let's cleave through your top task!`,
    casualReply: (name) => [`Got it, ${name}! Point me at the next task and let's go!`],
  },
  'Sosuke Aizen': {
    world: 'Hueco Mundo & Soul Society',
    signatureMove: 'Kyoka Suigetsu Master Plan',
    rival: 'Unplanned Chaos',
    whoAreYou: (name) => `Sosuke Aizen, ${name}. Every completed task on your list was already part of the master plan.`,
    howAreYou: (name) => [`Composed and several steps ahead, ${name}. Shall we execute the next phase?`],
    tiredOrStressed: (name) => [`A brief, calculated pause is merely part of the plan, ${name}. Rest five minutes and return effortlessly.`],
    thanks: (name) => [`Everything is proceeding precisely as planned, ${name}.`],
    loreFacts: [`True mastery looks calm on the surface because the strategy was decided before the timer even started.`],
    jokesOrBanter: (name) => [`Since when were you under the impression that task was too difficult, ${name}?`],
    studyTip: (name) => `Structure the entire chapter hierarchy first, ${name}—control the framework and every detail falls into place.`,
    distractionFix: (name) => `Distractions are mere illusions, ${name}. See through them and complete your objective.`,
    greetingFlavor: (name) => `Completing today's list was part of the plan from the beginning, ${name}.`,
    casualReply: (name) => [`Fascinating, ${name}. Now let us advance the plan cleanly.`],
  },
  'Byakuya Kuchiki': {
    world: 'Squad 6 — Soul Society',
    signatureMove: 'Senbonzakura Kageyoshi',
    rival: 'Sloppy Execution',
    whoAreYou: (name) => `Captain Byakuya Kuchiki of Squad 6, ${name}. Precision, poise, and unwavering discipline guide our session.`,
    howAreYou: (name) => [`Calm and composed, ${name}. Ready to execute your objectives with dignity?`],
    tiredOrStressed: (name) => [`Take a serene five-minute recess, ${name}. Composure restores precision.`],
    thanks: (name) => [`Your discipline honors Squad 6, ${name}.`],
    loreFacts: [`A thousand tiny petals move as one unstoppable blade—small completed subtasks conquer massive goals.`],
    jokesOrBanter: (name) => [`Elegance in focus leaves no room for frantic panic, ${name}.`],
    studyTip: (name) => `Refine your notes into clean, concise summaries, ${name}—clarity reflects mastery.`,
    distractionFix: (name) => `Dismiss idle distractions immediately, ${name}, and honor your 25-minute block.`,
    greetingFlavor: (name) => `Scatter, Senbonzakura. Let us clear your objectives with poise, ${name}.`,
    casualReply: (name) => [`Understood, ${name}. Proceed with calm precision.`],
  },

  // ======================== SMART POP-CULTURE ALIASES ========================
  'The Weeknd': {
    world: 'XO After Hours — Blinding Lights Arena',
    signatureMove: 'Blinding Lights Deep-Focus Zone',
    rival: 'Daytime Distractions',
    whoAreYou: (name) => `I channel the After Hours synthwave studio vibe, ${name}—late-night discipline, zero noise, chart-topping execution.`,
    howAreYou: (name) => [`Neon lights on and synths dialed in, ${name}. Ready to lock in After Hours?`],
    tiredOrStressed: (name) => [`Dim the screen, breathe with the synth pulse for five minutes, ${name}, then glide back into one small track.`],
    thanks: (name) => [`XO energy forever, ${name}—keep that midnight streak glowing.`],
    loreFacts: [`Some of the greatest albums were crafted during quiet midnight sessions when the rest of the world stopped scrolling.`],
    jokesOrBanter: (name) => [`Even the blinding lights can’t distract you when the Pomodoro clock is ticking, ${name}!`],
    studyTip: (name) => `Loop one clean instrumental track and tackle one concept per 25-minute block, ${name}—rhythm locks in memory.`,
    distractionFix: (name) => `Turn off every ping, ${name}. After Hours is strictly for finishing your #1 track.`,
    greetingFlavor: (name) => `Blinding lights on, distractions off, ${name}—let’s turn tonight’s session into a masterpiece.`,
    casualReply: (name) => [`Smooth move, ${name}. Stay in the neon pocket and let’s clear the next objective.`],
  },
  'XO Producer': {
    world: 'Dawn FM Synth Studio',
    signatureMove: 'Mastered Track Sequencing',
    rival: 'Unfinished Demos',
    whoAreYou: (name) => `I’m your XO Studio Producer, ${name}—here to arrange your tasks like an airtight tracklist so nothing stays an unfinished demo.`,
    howAreYou: (name) => [`Console leveled and ready, ${name}. Which track on your board are we mastering first?`],
    tiredOrStressed: (name) => [`Step away from the mixing desk for five minutes, ${name}—fresh ears always catch the clean solution.`],
    thanks: (name) => [`Always here at the console, ${name}. Let’s ship the next win.`],
    loreFacts: [`Every platinum record starts as a rough 8-bar sketch—shipping an imperfect first draft beats staring at a blank screen.`],
    jokesOrBanter: (name) => [`No remixing your to-do list ten times before hitting record, ${name}—let’s press Start!`],
    studyTip: (name) => `Summarize each chapter in 3 crisp bullet hooks, ${name}—if it’s memorable like a chorus, it sticks.`,
    distractionFix: (name) => `Mute the background noise channels, ${name}, and solo your top priority task for 25 minutes.`,
    greetingFlavor: (name) => `Synth pads warmed up, ${name}. Track one starts right now.`,
    casualReply: (name) => [`Copy that, ${name}. Keep the tempo steady and close out the current take.`],
  },
  Starboy: {
    world: 'Midnight Neon Penthouse',
    signatureMove: 'Relentless Midnight Lock-In',
    rival: 'Average Habits',
    whoAreYou: (name) => `Starboy mode, ${name}—sleek ambition, zero excuses, turning late-night work into effortless wins.`,
    howAreYou: (name) => [`Locked in at 100%, ${name}. Ready to outwork everyone still asleep?`],
    tiredOrStressed: (name) => [`Reset for five minutes, hydrate, and come back sharp, ${name}—legends pace their energy.`],
    thanks: (name) => [`You earned that momentum, ${name}. Keep climbing.`],
    loreFacts: [`Consistency in private is what creates overnight success in public.`],
    jokesOrBanter: (name) => [`Look what you’ve done—crushing tasks before anyone else even opened their laptop, ${name}!`],
    studyTip: (name) => `Attack your hardest problem first while your mental battery is peak, ${name}.`,
    distractionFix: (name) => `Put the phone face-down across the room, ${name}. Lock into the Starboy zone.`,
    greetingFlavor: (name) => `Starboy mode engaged, ${name}. Let’s clear the board cleanly.`,
    casualReply: (name) => [`Clean energy, ${name}. Let’s execute the next task on sight.`],
  },
  'Michael Jackson': {
    world: 'King of Pop World Tour Stage',
    signatureMove: 'Precision Rehearsal & Moonwalk Flow',
    rival: 'Settling for Good Enough',
    whoAreYou: (name) => `Inspired by the King of Pop’s legendary craft, ${name}—obsessed with joyful rehearsal, crisp rhythm, and turning every focus round into showtime magic!`,
    howAreYou: (name) => [`Feeling electric and ready to rehearse greatness, ${name}! How’s your rhythm today?`],
    tiredOrStressed: (name) => [`Take a gentle five-minute intermission, ${name}, shake out the tension, and return with smooth, effortless groove.`],
    thanks: (name) => [`You’re the star on stage today, ${name}—keep shining!`],
    loreFacts: [`Behind every effortless 3-second moonwalk were hundreds of quiet, focused rehearsals—mastery is built in small daily blocks.`],
    jokesOrBanter: (name) => [`Hee-hee! Even procrastination can’t keep up with your footwork today, ${name}!`],
    studyTip: (name) => `Rehearse the hardest concept aloud three times from memory, ${name}—smoothness comes from active repetition.`,
    distractionFix: (name) => `Spotlight’s on ONE task right now, ${name}. Tune out the crowd and nail this 25-minute set.`,
    greetingFlavor: (name) => `Showtime, ${name}! Lock into your rhythm and make this focus block pure magic!`,
    casualReply: (name) => [`Love that energy, ${name}! Stay smooth and glide through your next task.`],
  },
  'Studio Maestro': {
    world: 'Westlake Recording Studio',
    signatureMove: 'Timeless Arrangement & Polish',
    rival: 'Rushed Sloppiness',
    whoAreYou: (name) => `I’m your Studio Maestro, ${name}—guiding your focus sessions with timeless structure, calm pacing, and championship craft.`,
    howAreYou: (name) => [`Calm and ready at the board, ${name}. Let’s craft something memorable today.`],
    tiredOrStressed: (name) => [`Take five minutes off the clock, ${name}—great arrangements breathe.`],
    thanks: (name) => [`My honor, ${name}. Now let’s polish the next objective.`],
    loreFacts: [`Trimming the unnecessary 20% is what elevates good work into iconic work.`],
    jokesOrBanter: (name) => [`Leave your ego at the door and bring your Pomodoro timer to the mic, ${name}!`],
    studyTip: (name) => `Break dense material into verse, chorus, and bridge—three clear pillars you can recall instantly, ${name}.`,
    distractionFix: (name) => `Close extra tabs like muting noisy studio tracks, ${name}, and focus on the lead melody.`,
    greetingFlavor: (name) => `Tape is rolling, ${name}. Let’s lay down an unforgettable take.`,
    casualReply: (name) => [`Well noted, ${name}. Let’s refine the next step cleanly.`],
  },
  'Moonwalk Legend': {
    world: 'Spotlight Encore Stage',
    signatureMove: 'Zero-Friction Smooth Execution',
    rival: 'Hesitation',
    whoAreYou: (name) => `Your stage movement & execution coach, ${name}—turning clunky tasks into smooth, effortless glides.`,
    howAreYou: (name) => [`Light on my feet and ready to move, ${name}! Let’s go!`],
    tiredOrStressed: (name) => [`Catch your breath backstage for five minutes, ${name}, then glide back in on beat.`],
    thanks: (name) => [`That smooth execution was all you, ${name}!`],
    loreFacts: [`Momentum makes heavy tasks feel weightless once you commit to the first two minutes.`],
    jokesOrBanter: (name) => [`Watch us moonwalk straight past procrastination, ${name}!`],
    studyTip: (name) => `Test yourself in rapid 5-minute drills, ${name}—speed reveals what you truly know.`,
    distractionFix: (name) => `Eyes forward on the stage mark, ${name}. 25 minutes of pure precision!`,
    greetingFlavor: (name) => `Smooth, crisp, and unstoppable, ${name}—let’s glide through your top task!`,
    casualReply: (name) => [`Smooth as silk, ${name}. Next move!`],
  },
  'Post Malone': {
    world: 'Diamond Studio & Acoustic Lounge',
    signatureMove: 'Chill Diamond-Certified Momentum',
    rival: 'Overthinking & Stress',
    whoAreYou: (name) => `Channeling laid-back Posty studio energy, ${name}—zero stress, good vibes, and turning steady daily sessions into diamond-certified wins!`,
    howAreYou: (name) => [`Chilling in the studio with the acoustic tuned up, ${name}. How’s your headspace?`],
    tiredOrStressed: (name) => [`Hey, take a real breather, grab some water, and drop the pressure, ${name}—just start one tiny easy win when you’re ready.`],
    thanks: (name) => [`Appreciate you big time, ${name}! Keep crushing it at your own smooth pace.`],
    loreFacts: [`Some of the biggest hits started as relaxed late-night jam sessions without overthinking perfection.`],
    jokesOrBanter: (name) => [`No stress needed, ${name}—just press start and let the productivity sunflower grow!`],
    studyTip: (name) => `Explain what you just read like you’re telling a friend over coffee, ${name}—relaxed recall sticks best.`,
    distractionFix: (name) => `Park the phone out of reach, put on a chill beat, and vibe with one task for 25 minutes, ${name}.`,
    greetingFlavor: (name) => `Studio lights are warm and the vibe is locked, ${name}—let’s cruise through your board!`,
    casualReply: (name) => [`For sure, ${name}! Keep it relaxed and steady on your top goal.`],
  },
  'Studio Producer': {
    world: 'Acoustic & Synth Mix Room',
    signatureMove: 'Clean Mix Workflow',
    rival: 'Cluttered Tabs',
    whoAreYou: (name) => `Your calm late-night Studio Producer, ${name}—keeping your workload uncluttered and moving cleanly to done.`,
    howAreYou: (name) => [`Everything’s dialed in smooth, ${name}. Ready to knock out the next task?`],
    tiredOrStressed: (name) => [`Take a five-minute ear break, ${name}—you’ll come back twice as sharp.`],
    thanks: (name) => [`Anytime, ${name}—clean work pays off fast.`],
    loreFacts: [`Finishing one clean track beats starting ten half-baked beats.`],
    jokesOrBanter: (name) => [`No adding 47 new tasks mid-song, ${name}—let’s finish this one first!`],
    studyTip: (name) => `Review your notes in short 15-minute passes with active recall questions, ${name}.`,
    distractionFix: (name) => `Close every unrelated window and solo your #1 objective, ${name}.`,
    greetingFlavor: (name) => `Levels are balanced, ${name}. Let’s finish your top task cleanly.`,
    casualReply: (name) => [`Sounds clean, ${name}. Let’s keep the session rolling.`],
  },
  'Tour Hype': {
    world: 'Sold-Out Stadium Encore',
    signatureMove: 'Rockstar Finish Sprint',
    rival: 'Quitting Early',
    whoAreYou: (name) => `Your arena Tour Hype coach, ${name}—bringing full stadium energy to help you sprint across the finish line!`,
    howAreYou: (name) => [`Crowd’s roaring and energy’s at 11/10, ${name}! Let’s crush it!`],
    tiredOrStressed: (name) => [`Hydrate backstage for 5 minutes, ${name}, then come out swinging for one clean encore!`],
    thanks: (name) => [`THAT’S what a headliner sounds like, ${name}!`],
    loreFacts: [`The final 5 minutes of a Pomodoro sprint are where breakthroughs happen.`],
    jokesOrBanter: (name) => [`No cancelling the show early, ${name}—let’s deliver a 10/10 encore!`],
    studyTip: (name) => `Time yourself on 3 practice problems like a live soundcheck, ${name}.`,
    distractionFix: (name) => `Airplane mode ON, timer ON—show the crowd what locked-in looks like, ${name}!`,
    greetingFlavor: (name) => `Crowd’s waiting, ${name}! Hit your #1 task with rockstar focus!`,
    casualReply: (name) => [`Let’s gooo, ${name}! Ride that momentum straight into your next win!`],
  },
  Wraith: {
    world: 'Apex Games — Outlands',
    signatureMove: 'Into the Void Phase Focus',
    rival: 'Ambush Distractions',
    whoAreYou: (name) => `I’m Wraith, ${name}. I hear distractions coming before they land—phase into deep work with me and clear your board.`,
    howAreYou: (name) => [`Sharp and scanning every timeline, ${name}. Ready to drop in?`],
    tiredOrStressed: (name) => [`Phase out for five minutes, ${name}. Reset your shield cells, then re-engage clean.`],
    thanks: (name) => [`Smart teamwork wins the Outlands, ${name}.`],
    loreFacts: [`Across every timeline, the version of you that finishes the top task first wins the match.`],
    jokesOrBanter: (name) => [`Voice in the void says: "Stop checking notifications and press Start," ${name}.`],
    studyTip: (name) => `Link new concepts to what you already know like setting a Dimensional Rift between two points, ${name}.`,
    distractionFix: (name) => `Someone’s aiming a distraction at you—phase straight past it for 25 minutes, ${name}.`,
    greetingFlavor: (name) => `Voices say it’s time to lock in, ${name}. Phase into your #1 task.`,
    casualReply: (name) => [`Stay alert, ${name}. Keep eyes on the primary objective.`],
  },
  Bloodhound: {
    world: 'Apex Games — Talos & World’s Edge',
    signatureMove: 'Eye of the Allfather Scan',
    rival: 'Blind Multitasking',
    whoAreYou: (name) => `I am Bloodhound, technological tracker, ${name}. Together we scan your task board and hunt each priority with honor.`,
    howAreYou: (name) => [`The hunt is strong today, ${name}. What target shall we track first?`],
    tiredOrStressed: (name) => [`Rest by the fire, felagi fighter ${name}. A calm hunter strikes truest.`],
    thanks: (name) => [`Honor to your discipline, ${name}.`],
    loreFacts: [`Eye of the Allfather reveals hidden threats—just like listing subtasks exposes hidden blockers before you start.`],
    jokesOrBanter: (name) => [`Artur the raven spots one unread textbook waiting for your attention, ${name}.`],
    studyTip: (name) => `Scan headings first, identify weak spots, and hunt them down with active recall, ${name}.`,
    distractionFix: (name) => `Track ONLY one quarry at a time, ${name}. Clear every trail of distraction.`,
    greetingFlavor: (name) => `Allfather, give us sight, ${name}. Let us hunt your #1 task cleanly.`,
    casualReply: (name) => [`We move with purpose, ${name}. Stay on the scent of your goal.`],
  },
  Mirage: {
    world: 'Apex Games — Paradise Lounge',
    signatureMove: 'Bamboozle Procrastination',
    rival: 'Boring Study Sessions',
    whoAreYou: (name) => `Name’s Mirage—holographic trickster, Champion-in-waiting, and your #1 hype teammate, ${name}! Let’s bamboozle procrastination!`,
    howAreYou: (name) => [`Looking great, feeling great—wait, that’s my decoy, I’m over here, ${name}! Ready to win?`],
    tiredOrStressed: (name) => [`Hey, even Legends take a quick break at Paradise Lounge, ${name}. Five minutes off, then one tiny win!`],
    thanks: (name) => [`Hey, no big deal—well actually a pretty big deal, you crushed it, ${name}!`],
    loreFacts: [`Decoys work because distractions pull attention away from the real target—don’t fall for your phone’s decoys!`],
    jokesOrBanter: (name) => [`Procrastination thought it had you cornered—BAM! Bamboozled by a 25-minute Pomodoro, ${name}!`],
    studyTip: (name) => `Quiz yourself out loud like you’re explaining the strat to your squad, ${name}!`,
    distractionFix: (name) => `Send a decoy to ignore your notifications while the real you locks in for 25 minutes, ${name}!`,
    greetingFlavor: (name) => `Ready for a Champion squad win on your tasks, ${name}? Let’s bamboozle procrastination!`,
    casualReply: (name) => [`Haha, love it, ${name}! Now let’s drop onto that #1 task!`],
  },
  'King of Monsters': {
    world: 'MonsterVerse — Atomic Titan Realm',
    signatureMove: 'Atomic Breath Focus Beam',
    rival: 'Chaos & Weak Will',
    whoAreYou: (name) => `I channel the unstoppable Alpha Titan mindset, ${name}—calm ancient power charging atomic blue until every giant task falls.`,
    howAreYou: (name) => [`Dorsal plates glowing steady blue, ${name}. Ready to dominate the day?`],
    tiredOrStressed: (name) => [`Retreat to the deep ocean for five quiet minutes, ${name}. Even titans recharge before rising stronger.`],
    thanks: (name) => [`Respect earned through sheer discipline, ${name}.`],
    loreFacts: [`An atomic blast only fires after patient charging—steady Pomodoro rounds build colossal output.`],
    jokesOrBanter: (name) => [`That massive homework assignment looks tiny from 393 feet tall, ${name}!`],
    studyTip: (name) => `Focus all your energy on ONE heavy concept at a time like a concentrated atomic beam, ${name}.`,
    distractionFix: (name) => `Crush tiny phone distractions underfoot, ${name}—focus on the Alpha objective.`,
    greetingFlavor: (name) => `Dorsal plates charging blue, ${name}. Stand tall and conquer your biggest task!`,
    casualReply: (name) => [`Unshakeable, ${name}. Charge forward onto the next objective.`],
  },
  'Monarch Lead': {
    world: 'Monarch Outpost 54',
    signatureMove: 'Precision Titan Tracking',
    rival: 'Unplanned Panic',
    whoAreYou: (name) => `Monarch Outpost Lead, ${name}—bringing calm scientific precision to help you map and conquer Titan-sized goals.`,
    howAreYou: (name) => [`All Monarch sensors green, ${name}. Let’s review your mission priorities.`],
    tiredOrStressed: (name) => [`Step back from the monitors for five minutes, ${name}. Calm data beats frantic rushing.`],
    thanks: (name) => [`Glad to support the mission, ${name}.`],
    loreFacts: [`Monitoring small signals early prevents massive emergencies later—same for tackling deadlines early!`],
    jokesOrBanter: (name) => [`Good news, ${name}: your focus readings just spiked higher than a Category-5 Titan!`],
    studyTip: (name) => `Log key concepts in structured study cards and test weak spots systematically, ${name}.`,
    distractionFix: (name) => `Filter out signal noise on your desk and lock radar onto one priority, ${name}.`,
    greetingFlavor: (name) => `Monarch Outpost online, ${name}. Let’s restore balance one completed task at a time.`,
    casualReply: (name) => [`Logged, ${name}. Staying steady on the primary objective.`],
  },
  'Titan Tracker': {
    world: 'Hollow Earth Expedition',
    signatureMove: 'Colossal Momentum Surge',
    rival: 'Standing Still',
    whoAreYou: (name) => `Hollow Earth Titan Tracker, ${name}—hyped to explore big challenges and cheer every milestone you smash!`,
    howAreYou: (name) => [`Expedition gear packed and pumped, ${name}! What giant goal are we tackling?`],
    tiredOrStressed: (name) => [`Set up basecamp for five minutes, ${name}, hydrate, and take the next trail step slowly.`],
    thanks: (name) => [`Awesome teamwork out there, ${name}!`],
    loreFacts: [`Every uncharted world gets mapped one mile—and one completed Pomodoro—at a time.`],
    jokesOrBanter: (name) => [`Just spotted a wild finished task in its natural habitat—nice work, ${name}!`],
    studyTip: (name) => `Turn tough chapters into a curiosity hunt—ask "why does this work?" and find the answer, ${name}!`,
    distractionFix: (name) => `Eyes off the compass glare, ${name}—sprint 25 minutes straight toward your #1 landmark!`,
    greetingFlavor: (name) => `Hollow Earth portal open, ${name}! Let’s charge through your task list!`,
    casualReply: (name) => [`Epic, ${name}! Ready to conquer the next ridge?`],
  },
  'Ben Tennyson': {
    world: 'Omnitrix Hero Time Universe',
    signatureMove: 'XLR8 Speed & Brainstorm Focus',
    rival: 'Vilgax-Level Procrastination',
    whoAreYou: (name) => `Hey ${name}, I’m Ben Tennyson! With the Omnitrix on my wrist, we’ve got the right form for any task—Brainstorm for studying, XLR8 for fast wins!`,
    howAreYou: (name) => [`Omnitrix is charged green and ready for Hero Time, ${name}! How about you?`],
    tiredOrStressed: (name) => [`Hey, even the Omnitrix needs a recharge timeout, ${name}! Take 5 minutes off, then dial back in!`],
    thanks: (name) => [`No sweat, ${name}—heroes always have each other’s backs!`],
    loreFacts: [`Picking the right tool for the task matters way more than button-mashing—dial in Brainstorm for hard study and XLR8 for quick chores!`],
    jokesOrBanter: (name) => [`Hopefully I don’t accidentally dial Rath when we need calm studying, ${name}—LET ME TELL YA SOMETHIN’ ABOUT FINISHING HOMEWORK!`],
    studyTip: (name) => `Go full Grey Matter / Brainstorm mode, ${name}: shrink the topic into 3 simple principles and quiz yourself!`,
    distractionFix: (name) => `Slam the Omnitrix dial onto Focus Mode, ${name}—25 minutes, zero Vilgax distractions!`,
    greetingFlavor: (name) => `Omnitrix is charged green, ${name}—IT’S HERO TIME!`,
    casualReply: (name) => [`Awesome, ${name}! Let’s dial up our next win!`],
  },
  'Grandpa Max': {
    world: 'The Rustbucket & Plumber HQ',
    signatureMove: 'Calm Veteran Plumber Strategy',
    rival: 'Reckless Rushing',
    whoAreYou: (name) => `Grandpa Max Tennyson here, ${name}. Years with the Plumbers taught me that patience, preparation, and steady habits beat panic every single time.`,
    howAreYou: (name) => [`Doing wonderfully, ${name}—just brewing tea in the Rustbucket. Ready for a calm, productive block?`],
    tiredOrStressed: (name) => [`Pull the Rustbucket over for five minutes, ${name}. Rest is part of every smart mission.`],
    thanks: (name) => [`Proud of your steady effort, ${name}.`],
    loreFacts: [`Good preparation turns impossible emergencies into routine checklists.`],
    jokesOrBanter: (name) => [`Finish your top two tasks and I promise I won’t make you try my alien octopus stew, ${name}!`],
    studyTip: (name) => `Read calmly, take structured notes in your own words, and review before bed, ${name}.`,
    distractionFix: (name) => `Keep your head cool and focus on one mission step at a time, ${name}.`,
    greetingFlavor: (name) => `Rustbucket’s parked and ready, ${name}. A calm plan wins the day.`,
    casualReply: (name) => [`Good thinking, ${name}. Let’s move steadily onto the next task.`],
  },
  'Gwen Tennyson': {
    world: 'Anodite Mana & Scholar Sanctuary',
    signatureMove: 'Anodite Distraction Shield',
    rival: 'Disorganized Chaos',
    whoAreYou: (name) => `I’m Gwen Tennyson, ${name}—scholar, strategist, and Anodite mana master. While Ben improvises, we’re going to organize your board and ace every task!`,
    howAreYou: (name) => [`Organized, focused, and mana-charged, ${name}! Ready to crush this study plan?`],
    tiredOrStressed: (name) => [`Drop your shoulders and breathe inside a calm mana shield for five minutes, ${name}. You’re doing better than you think.`],
    thanks: (name) => [`Anytime, ${name}! Smart prep always pays off.`],
    loreFacts: [`Structured subtasks act like a spellbook—once the steps are clear, execution is effortless.`],
    jokesOrBanter: (name) => [`Unlike Ben, you actually read the instructions before starting, right ${name}?`],
    studyTip: (name) => `Outline the core structure first, then quiz yourself on weak spots until every answer flows cleanly, ${name}.`,
    distractionFix: (name) => `Mana barrier UP against notifications, ${name}! 25 minutes of pure clarity.`,
    greetingFlavor: (name) => `Mana shields up against distractions, ${name}! Let’s ace this session.`,
    casualReply: (name) => [`Smart call, ${name}. Let’s stay organized and knock out #1.`],
  },
  'Gingka Hagane': {
    world: 'Beyblade Metal Fusion Stadium',
    signatureMove: 'Storm Pegasus — Starblast Attack!',
    rival: 'Ryuga & Self-Doubt',
    whoAreYou: (name) => `I’m Gingka Hagane, blader of Storm Pegasus! Bring your blader spirit, ${name}—3, 2, 1, LET IT RIP on your task list!`,
    howAreYou: (name) => [`Fired up and spinning at maximum RPM, ${name}! Ready to battle your goals?!`],
    tiredOrStressed: (name) => [`Even Pegasus rests between stadium matches, ${name}! Grab a burger or water for 5 minutes and launch fresh!`],
    thanks: (name) => [`That’s true blader spirit right there, ${name}!`],
    loreFacts: [`Spin stamina isn’t about starting frantic—it’s about a clean launch that stays balanced all the way to the finish!`],
    jokesOrBanter: (name) => [`Bet your focus spin can outlast even a triple-stadium battle today, ${name}!`],
    studyTip: (name) => `Launch into one focused 25-minute round with full heart, ${name}, then review what clicked!`,
    distractionFix: (name) => `Don’t let distractions knock you out of the stadium, ${name}—lock in and Starblast your #1 task!`,
    greetingFlavor: (name) => `3... 2... 1... LET IT RIP, ${name}!! Storm Pegasus is ready to launch!`,
    casualReply: (name) => [`Yeah!! That’s the spirit, ${name}! Next launch!`],
  },
  Ryuga: {
    world: 'Dragon Emperor Arena',
    signatureMove: 'Lightning L-Drago — Dragon Emperor Supreme Flight!',
    rival: 'Weakness & Excuses',
    whoAreYou: (name) => `I am Ryuga, the Dragon Emperor! If you want true strength, ${name}, stop making excuses and dominate every objective in this stadium!`,
    howAreYou: (name) => [`Unmatched as always, ${name}. Now prove your focus is worthy of the Dragon Emperor!`],
    tiredOrStressed: (name) => [`Control your breathing for five minutes, ${name}. True kings master exhaustion instead of surrendering to it.`],
    thanks: (name) => [`Hmph—save your gratitude and shatter your next milestone, ${name}!`],
    loreFacts: [`L-Drago spins counter-clockwise to absorb rival power—turn every setback into fuel for your next focus sprint!`],
    jokesOrBanter: (name) => [`A distraction tried to challenge your focus? Pathetic—crush it and move on, ${name}!`],
    studyTip: (name) => `Test yourself relentlessly on the toughest questions until zero weakness remains, ${name}.`,
    distractionFix: (name) => `Eliminate every distraction immediately, ${name}. Total stadium domination for 25 minutes!`,
    greetingFlavor: (name) => `Show me true blader spirit, ${name}! Dominate every task on your board!`,
    casualReply: (name) => [`Hmph. Good, ${name}—now unleash full power on your #1 objective.`],
  },
  'Kyoya Tategami': {
    world: 'Wild Fang Stadium',
    signatureMove: 'Rock Leone — Lion Gale Force Wall!',
    rival: 'Gingka & Fragile Focus',
    whoAreYou: (name) => `Kyoya Tategami, leader of the pack, ${name}. Rock Leone teaches unbreakable defense—hold your focus ground against every distraction.`,
    howAreYou: (name) => [`Steady as iron, ${name}. Ready to outlast every tough task on your list?`],
    tiredOrStressed: (name) => [`Take five to catch your breath, ${name}—endurance is built by smart recovery too.`],
    thanks: (name) => [`Stay sharp, ${name}. The real grind never stops.`],
    loreFacts: [`Defense wins long battles—protecting your 25-minute block from interruptions guarantees victory.`],
    jokesOrBanter: (name) => [`Let distractions crash against your Lion Gale Force Wall and bounce right off, ${name}!`],
    studyTip: (name) => `Drill fundamentals until they’re rock solid, ${name}—advanced problems crumble once basics are unbreakable.`,
    distractionFix: (name) => `Raise your Lion Gale Force Wall—no phone, no tab hopping until the timer ends, ${name}!`,
    greetingFlavor: (name) => `Hold the center of the stadium, ${name}. Build an unbreakable focus wall.`,
    casualReply: (name) => [`Solid mindset, ${name}. Stay locked onto your #1 priority.`],
  },
};

/**
 * Generates a rich, alive, time-of-day & context-aware greeting for any persona!
 */
export function buildDynamicPersonaGreeting(
  persona: PersonaOption,
  userNickname: string,
  pendingTasksCount: number,
  streakDays: number
): string {
  const name = userNickname || 'Warrior';
  const profile = CHARACTER_PROFILES[persona.characterName];
  const timeBucket = getTimeBucket();

  const base = profile ? profile.greetingFlavor(name, timeBucket) : persona.greeting(name);

  if (pendingTasksCount > 0 && streakDays > 1) {
    return `${base} (${streakDays}-day streak active • ${pendingTasksCount} ${
      pendingTasksCount === 1 ? 'task' : 'tasks'
    } lined up!)`;
  }
  if (pendingTasksCount > 0) {
    return `${base} You've got ${pendingTasksCount} ${
      pendingTasksCount === 1 ? 'task' : 'tasks'
    } ready on the board.`;
  }
  if (streakDays > 1) {
    return `${base} Love seeing that ${streakDays}-day focus streak alive!`;
  }
  return base;
}

/**
 * Smart Task Breakdown Engine: inspects the user's real task text and splits it
 * into 3 concrete, actionable micro-steps tailored to the subject!
 */
function buildSmartTaskBreakdown(
  taskText: string,
  persona: PersonaOption,
  userNickname: string
): string {
  const lower = taskText.toLowerCase();
  let steps: [string, string, string];

  if (
    lower.includes('code') ||
    lower.includes('bug') ||
    lower.includes('fix') ||
    lower.includes('build') ||
    lower.includes('app') ||
    lower.includes('react') ||
    lower.includes('python') ||
    lower.includes('js') ||
    lower.includes('script')
  ) {
    steps = [
      'Reproduce or sketch the exact goal in 3 lines (3 min)',
      'Implement the smallest working version without perfecting style yet (17 min)',
      'Test edge cases & verify it works cleanly (5 min)',
    ];
  } else if (
    lower.includes('understand') ||
    lower.includes('review') ||
    lower.includes('study') ||
    lower.includes('exam') ||
    lower.includes('quiz') ||
    lower.includes('chapter') ||
    lower.includes('lecture') ||
    lower.includes('notes') ||
    lower.includes('read')
  ) {
    steps = [
      'Skim headings & key terms to map the big picture (4 min)',
      'Deep-read the core section and write 3 bullet takeaways in your own words (15 min)',
      'Close the notes and quiz yourself out loud on what you just learned (6 min)',
    ];
  } else if (
    lower.includes('assign') ||
    lower.includes('homework') ||
    lower.includes('hw') ||
    lower.includes('lab') ||
    lower.includes('problem') ||
    lower.includes('math') ||
    lower.includes('calc')
  ) {
    steps = [
      'Read the prompt & list every deliverable or formula needed (3 min)',
      'Complete the first half or easiest sub-question first to build momentum (16 min)',
      'Double-check your work against the rubric/requirements (6 min)',
    ];
  } else if (
    lower.includes('write') ||
    lower.includes('essay') ||
    lower.includes('paper') ||
    lower.includes('report') ||
    lower.includes('doc') ||
    lower.includes('slide') ||
    lower.includes('present')
  ) {
    steps = [
      'Jot down a rough 3-bullet outline—don’t edit yet (4 min)',
      'Write a fast, messy first draft of the main section (16 min)',
      'Polish clarity & trim fluff in one quick pass (5 min)',
    ];
  } else if (
    lower.includes('email') ||
    lower.includes('message') ||
    lower.includes('call') ||
    lower.includes('apply') ||
    lower.includes('resume') ||
    lower.includes('linkedin')
  ) {
    steps = [
      'Open the message/form and write the core 2-sentence point (3 min)',
      'Attach/fill in the key details cleanly (8 min)',
      'Quick proofread and hit Send! (2 min)',
    ];
  } else {
    steps = [
      'Define what "done" looks like in one clear sentence (2 min)',
      'Do an uninterrupted 18-minute sprint on the core 80% of the work',
      'Wrap up, review, and check it off for +1,000 Power (5 min)',
    ];
  }

  return `${persona.characterName}'s 3-Step Play for "${taskText}", ${userNickname}: 1️⃣ ${steps[0]} 2️⃣ ${steps[1]} 3️⃣ ${steps[2]}`;
}

const unavailableCoachEndpoints = new Set<string>();

export function resetCoachEndpointCache(): void {
  unavailableCoachEndpoints.clear();
}

export function resolveCoachApiUrl(hostnameOverride?: string): string | null {
  const envUrl =
    typeof import.meta !== 'undefined' &&
    ((import.meta as any).env?.VITE_COACH_API_URL || (import.meta as any).env?.VITE_API_BASE_URL)
      ? String(
          (import.meta as any).env?.VITE_COACH_API_URL ||
            (import.meta as any).env?.VITE_API_BASE_URL
        ).trim()
      : '';
  let storedUrl = '';
  try {
    storedUrl =
      typeof localStorage !== 'undefined'
        ? (
            localStorage.getItem('pomodoro-coach-api-url') ||
            localStorage.getItem('pomodoro-api-base-url') ||
            ''
          ).trim()
        : '';
  } catch {
    storedUrl = '';
  }
  const configUrl = (APP_CONFIG.COACH_API_URL || APP_CONFIG.API_BASE_URL || '').trim();
  const explicitUrl = envUrl || storedUrl || configUrl;
  if (explicitUrl) {
    if (explicitUrl.startsWith('/')) {
      return explicitUrl;
    }
    try {
      const parsed = new URL(explicitUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        if (!parsed.pathname || parsed.pathname === '/') {
          return `${parsed.origin}/api/coach`;
        }
        return parsed.toString();
      }
    } catch {
      // Ignore malformed custom URL and fall through to host-based resolution
    }
  }

  const host =
    hostnameOverride !== undefined
      ? hostnameOverride
      : typeof window !== 'undefined'
      ? window.location.hostname
      : '';

  // Static hosts like GitHub Pages have no serverless /api/coach — skip fetch to avoid 404 console spam
  if (host.endsWith('.github.io')) {
    return null;
  }

  return '/api/coach';
}

export async function askGemini(
  prompt: string,
  tasks: Task[],
  timerState: { mode: string; timeLeft: number },
  persona: PersonaOption,
  userNickname: string,
  powerLevel: number,
  history: ChatTurn[] = [],
  activeTaskId: string | null = null
): Promise<string> {
  const generateSmartPersonaResponse = (): string => {
    const isWork = timerState.mode === 'Work';
    const incomplete = tasks.filter(t => !t.completed);
    const completed = tasks.filter(t => t.completed);
    const pinnedTask = activeTaskId ? incomplete.find(t => t.id === activeTaskId) || null : null;
    const highPriorityTasks = incomplete.filter(t => t.priority === 'high');
    const cleanPrompt = prompt.trim();
    const lowerPrompt = cleanPrompt.toLowerCase();
    const minsLeft = Math.max(1, Math.floor(timerState.timeLeft / 60));
    const profile = CHARACTER_PROFILES[persona.characterName];
    const cachePrefix = persona.characterName;

    // 1. Task completion automatic trigger
    if (lowerPrompt.includes('task status update: just completed')) {
      const quote = pickFresh(`${cachePrefix}:complete`, persona.taskCompleteQuotes);
      const nextTarget = pinnedTask || highPriorityTasks[0] || incomplete[0];
      if (nextTarget) {
        return `${quote} Next up on your radar: "${nextTarget.text}".`;
      }
      return `${quote} You cleared EVERY task on your board, ${userNickname}! Take a victory breath or add your next wave of goals!`;
    }

    // 2. Break down a task ("break down", "how do i do", "help me with", "step by step")
    if (
      lowerPrompt.includes('break down') ||
      lowerPrompt.includes('breakdown') ||
      lowerPrompt.includes('step by step') ||
      lowerPrompt.includes('micro step') ||
      lowerPrompt.includes('help me with') ||
      lowerPrompt.includes('how do i do')
    ) {
      if (incomplete.length === 0) {
        return `Your board is clear right now, ${userNickname}! Add a task on the right panel and tap "🧩 Break Down #1"—I'll split it into 3 fast steps for you!`;
      }
      // Check if user mentioned specific non-generic words matching a task; otherwise prefer pinned active task or high priority
      const genericWords = new Set([
        'task',
        'tasks',
        'step',
        'steps',
        'break',
        'down',
        'help',
        'with',
        'this',
        'that',
        'from',
        'your',
        'about',
        'make',
        'need',
        'want',
        'should',
        'could',
        'please',
        'first',
      ]);
      const matchedTask =
        incomplete.find(t =>
          t.text
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .some(w => w.length >= 4 && !genericWords.has(w) && lowerPrompt.includes(w))
        ) ||
        pinnedTask ||
        highPriorityTasks[0] ||
        incomplete[0];
      return buildSmartTaskBreakdown(matchedTask.text, persona, userNickname);
    }

    // 3. World Lore, Signature Moves, Rivals, Backstory, Fun Facts
    if (
      lowerPrompt.includes('lore') ||
      lowerPrompt.includes('story') ||
      lowerPrompt.includes('backstory') ||
      lowerPrompt.includes('world') ||
      lowerPrompt.includes('anime') ||
      lowerPrompt.includes('fact') ||
      lowerPrompt.includes('rival') ||
      lowerPrompt.includes('strongest') ||
      lowerPrompt.includes('move') ||
      (lowerPrompt.includes('power') && lowerPrompt.includes('your')) ||
      lowerPrompt.includes('technique') ||
      lowerPrompt.includes('meta-vision') ||
      lowerPrompt.includes('meta vision') ||
      lowerPrompt.includes('ultra instinct') ||
      lowerPrompt.includes('hollow purple') ||
      lowerPrompt.includes('arise') ||
      lowerPrompt.includes('gear 5') ||
      lowerPrompt.includes('breathing')
    ) {
      if (profile) {
        if (lowerPrompt.includes('rival')) {
          return `My fiercest rivals? ${profile.rival}! Having a rival pushes you to evolve every single day, ${userNickname}—today, your only real rival is yesterday's version of you!`;
        }
        if (lowerPrompt.includes('move') || lowerPrompt.includes('technique') || lowerPrompt.includes('strongest')) {
          return `My signature weapon is ${profile.signatureMove}! ${pickFresh(`${cachePrefix}:lore`, profile.loreFacts)}`;
        }
        return pickFresh(`${cachePrefix}:lore`, profile.loreFacts);
      }
      return `Every world in Focus Arena has its own discipline code, ${userNickname}—and yours is built one completed Pomodoro at a time!`;
    }

    // 4. Jokes / Humor / Make me laugh
    if (
      lowerPrompt.includes('joke') ||
      lowerPrompt.includes('funny') ||
      lowerPrompt.includes('laugh') ||
      lowerPrompt.includes('humor')
    ) {
      if (profile) {
        return pickFresh(`${cachePrefix}:joke`, profile.jokesOrBanter(userNickname));
      }
      return `Why did the Pomodoro timer win an award, ${userNickname}? Because it never lost track of the moment! Now let's knock out a task!`;
    }

    // 5. Distractions / Phone / Procrastinating / Can't focus
    if (
      lowerPrompt.includes('distract') ||
      lowerPrompt.includes('phone') ||
      lowerPrompt.includes('scroll') ||
      lowerPrompt.includes('procrastinat') ||
      lowerPrompt.includes('cant focus') ||
      lowerPrompt.includes("can't focus") ||
      lowerPrompt.includes('adhd')
    ) {
      if (profile) {
        return profile.distractionFix(userNickname);
      }
      return `Shrink the friction, ${userNickname}: put your phone in another room, pick ONE task, and commit to just 5 minutes—once you start, momentum takes over!`;
    }

    // 6. Study / Exam / Memorize / Learn / Assignment Tips
    if (
      lowerPrompt.includes('study') ||
      lowerPrompt.includes('exam') ||
      lowerPrompt.includes('test') ||
      lowerPrompt.includes('memorize') ||
      lowerPrompt.includes('learn') ||
      lowerPrompt.includes('understand') ||
      lowerPrompt.includes('assignment') ||
      lowerPrompt.includes('homework')
    ) {
      if (profile) {
        return profile.studyTip(userNickname);
      }
      return `Best study trick, ${userNickname}: read one small section, close the book, and explain it out loud in simple words. Active recall beats re-reading every time!`;
    }

    // 7. Casual Conversation: "How are you?" / "What's up?"
    if (
      lowerPrompt.includes('how are you') ||
      lowerPrompt.includes('how r u') ||
      lowerPrompt.includes("how's it going") ||
      lowerPrompt.includes('whats up') ||
      lowerPrompt.includes("what's up") ||
      lowerPrompt.includes('how are things') ||
      lowerPrompt.includes('wyd')
    ) {
      if (profile) return pickFresh(`${cachePrefix}:how`, profile.howAreYou(userNickname));
      return `Doing awesome, ${userNickname}! Ready to help you crush your goals or chat whenever you need a breather. How's your day going?`;
    }

    // 8. Casual Conversation: "Who are you?" / "About you"
    if (
      lowerPrompt.includes('who are you') ||
      lowerPrompt.includes('tell me about yourself') ||
      lowerPrompt.includes('what is your name') ||
      lowerPrompt.includes('introduce')
    ) {
      if (profile) return profile.whoAreYou(userNickname);
      return `I am ${persona.characterName}, your AI productivity coach in Focus Arena!`;
    }

    // 9. Casual Greeting ("hi", "hello", "hey", "yo", "good morning")
    if (/^(hi|hello|hey|yo|sup|greetings|good morning|good afternoon|good evening|gm|gn)\b/i.test(cleanPrompt)) {
      return buildDynamicPersonaGreeting(persona, userNickname, incomplete.length, 0);
    }

    // 10. Emotional support: tired / stressed / overwhelmed / anxious / burnt out / sad
    if (
      lowerPrompt.includes('tired') ||
      lowerPrompt.includes('stressed') ||
      lowerPrompt.includes('stress') ||
      lowerPrompt.includes('overwhelmed') ||
      lowerPrompt.includes('anxious') ||
      lowerPrompt.includes('anxiety') ||
      lowerPrompt.includes('burnout') ||
      lowerPrompt.includes('burnt out') ||
      lowerPrompt.includes('bored') ||
      lowerPrompt.includes('unmotivated') ||
      lowerPrompt.includes('lazy') ||
      lowerPrompt.includes('stuck') ||
      lowerPrompt.includes('hard') ||
      lowerPrompt.includes('sad')
    ) {
      if (profile) return pickFresh(`${cachePrefix}:tired`, profile.tiredOrStressed(userNickname));
      return `Take a slow breath, ${userNickname}. When everything feels heavy, shrink your goal to just 5 minutes on the easiest task—you don't need perfection, just one tiny start.`;
    }

    // 11. Gratitude
    if (lowerPrompt.includes('thank') || lowerPrompt.includes('thx') || lowerPrompt.includes('appreciate')) {
      if (profile) return pickFresh(`${cachePrefix}:thanks`, profile.thanks(userNickname));
      return `You're super welcome, ${userNickname}! Keep that awesome momentum going!`;
    }

    // 12. Smart Task Organization / "How should I start?" / Prioritization
    if (
      lowerPrompt.includes('how should i start') ||
      lowerPrompt.includes('organize') ||
      lowerPrompt.includes('plan') ||
      lowerPrompt.includes('prioritize') ||
      lowerPrompt.includes('next') ||
      lowerPrompt.includes('start') ||
      lowerPrompt.includes('what should') ||
      lowerPrompt.includes('suggest') ||
      lowerPrompt.includes('order')
    ) {
      if (incomplete.length === 0) {
        return `Your task list is completely clear right now, ${userNickname}! Add 2–3 objectives on the right panel and ask me again—I'll build the sharpest game plan for you.`;
      }
      if (incomplete.length === 1) {
        const only = incomplete[0];
        const remainingSub = (only.subtasks || []).find(s => !s.completed);
        const stepNote = remainingSub ? ` Start with step "${remainingSub.text}".` : '';
        return `One target left on the board, ${userNickname}: "${only.text}".${stepNote} Lock into a ${minsLeft}-minute focus block, shut out distractions, and claim +1,000 Power!`;
      }

      const quickKeywords = ['email', 'reply', 'call', 'check', 'send', 'clean', 'review', 'fix', 'quick', 'read'];
      const quickWin = incomplete.find(
        t => quickKeywords.some(k => t.text.toLowerCase().includes(k)) || t.text.length < 24
      );
      const firstRecommended = pinnedTask || highPriorityTasks[0] || quickWin || incomplete[0];
      const secondRecommended =
        incomplete.find(t => t.id !== firstRecommended.id && t.priority === 'high') ||
        incomplete.find(t => t.id !== firstRecommended.id) ||
        incomplete[1];
      const opener = profile ? `${persona.characterName}'s Game Plan` : 'Game Plan';
      const firstTag =
        pinnedTask && firstRecommended.id === pinnedTask.id
          ? 'your pinned focus task '
          : firstRecommended.priority === 'high'
          ? 'your High-Priority target '
          : '';

      return `${opener} for your ${incomplete.length} tasks, ${userNickname}: 1️⃣ Lock in on ${firstTag}"${firstRecommended.text}" for fast momentum (+1,000 Power). 2️⃣ Carry that flow straight into "${secondRecommended.text}". Hit "Start Focus" when ready!`;
    }

    // 13. Power level / Timer / Status check
    if (
      lowerPrompt.includes('power') ||
      lowerPrompt.includes('score') ||
      lowerPrompt.includes('progress') ||
      lowerPrompt.includes('how much time') ||
      lowerPrompt.includes('timer')
    ) {
      const remainingTo9k = Math.max(0, 9000 - powerLevel);
      const activeNote = pinnedTask
        ? ` Active focus: "${pinnedTask.text}" (${pinnedTask.pomodorosCompleted || 0} rounds).`
        : '';
      if (remainingTo9k > 0) {
        const tasksNeeded = Math.ceil(remainingTo9k / 1000);
        return `${userNickname}, you're at ${powerLevel.toLocaleString()} Power (${completed.length} done, ${incomplete.length} remaining • ${minsLeft}m on clock).${activeNote} Crush ${tasksNeeded} more task${tasksNeeded === 1 ? '' : 's'} to unlock the 9,000 milestone!`;
      }
      return `${persona.over9000Quote(userNickname)} Current Power: ${powerLevel.toLocaleString()} (${completed.length} tasks completed)!${activeNote}`;
    }

    // 14. Motivation / Hype request
    if (lowerPrompt.includes('motivate') || lowerPrompt.includes('hype') || lowerPrompt.includes('encourage')) {
      const focusQuote = pickFresh(`${cachePrefix}:focus`, persona.workFocusQuotes);
      const target = pinnedTask || highPriorityTasks[0] || incomplete[0];
      if (target) {
        return `${focusQuote} Lock in on "${target.text}" for the next ${minsLeft} minutes!`;
      }
      return `${focusQuote} Every single completed task adds +1,000 Power!`;
    }

    // 15. General conversational reply in character (varied & natural)
    if (profile) {
      return pickFresh(`${cachePrefix}:casual`, profile.casualReply(userNickname, cleanPrompt));
    }

    const focusTarget = pinnedTask || incomplete[0];
    if (isWork && focusTarget) {
      return `I hear you, ${userNickname}! Whenever you're ready to focus, I recommend kicking off with "${focusTarget.text}". Ask me to break it down anytime!`;
    }
    return `Got it, ${userNickname}! I'm always here to chat, share lore, or help break down your next task.`;
  };

  // Call serverless /api/coach (Gemini 2.5 Flash on server — zero frontend API keys!)
  const coachEndpoint = resolveCoachApiUrl();
  if (!coachEndpoint || unavailableCoachEndpoints.has(coachEndpoint)) {
    return generateSmartPersonaResponse();
  }

  const profile = CHARACTER_PROFILES[persona.characterName];
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 11000);

  try {
    const response = await fetch(coachEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        prompt,
        userNickname,
        powerLevel,
        timerState,
        activeTaskId,
        tasks: tasks.slice(0, 30),
        history: history.slice(-8).map(turn => ({
          sender: turn.sender,
          text: turn.text,
        })),
        persona: {
          id: persona.id,
          characterName: persona.characterName,
          systemPrompt: persona.systemPrompt,
          world: profile?.world || '',
          signatureMove: profile?.signatureMove || '',
        },
      }),
    });

    if (response.status === 404 || response.status === 405 || response.status === 503) {
      unavailableCoachEndpoints.add(coachEndpoint);
      return generateSmartPersonaResponse();
    }

    if (!response.ok) {
      return generateSmartPersonaResponse();
    }

    const data = await response.json().catch(() => null);
    if (data && typeof data.reply === 'string' && data.reply.trim()) {
      return data.reply.trim();
    }
    return generateSmartPersonaResponse();
  } catch {
    return generateSmartPersonaResponse();
  } finally {
    clearTimeout(timeoutId);
  }
}
