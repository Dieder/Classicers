import type { LessonConfig } from '../types';

export const LESSONS: LessonConfig[] = [
  // Lessons 1–3: Basispositie (a s d f j k l ;)
  {
    id: 1,
    unit: 'Basispositie',
    unitEn: 'Home Row',
    title: { nl: 'Ankertoetsen F en J', en: 'Anchor Keys F and J' },
    description: {
      nl: 'Voel de ribbeltjes op F en J met je wijsvingers. Bouw direct een rustig ritme op.',
      en: 'Feel the bumps on F and J with your index fingers. Build a calm, steady rhythm.',
    },
    newKeys: ['f', 'j'],
    focusKeys: ['f', 'j', ' '],
    targetAccuracy: 95,
    targetWpm: 12,
    exercises: {
      nl: ['fff jjj ff jj fj jf', 'ffj jjf fjf jfj fjj jff', 'f j fj jf ff jj fjf'],
      en: ['fff jjj ff jj fj jf', 'ffj jjf fjf jfj fjj jff', 'f j fj jf ff jj fjf'],
    },
  },
  {
    id: 2,
    unit: 'Basispositie',
    unitEn: 'Home Row',
    title: { nl: 'D, K, S en L', en: 'Keys D, K, S and L' },
    description: {
      nl: 'Breid uit naar je middelvingers (D, K) en ringvingers (S, L). Houd je polsen stil.',
      en: 'Expand to your middle fingers (D, K) and ring fingers (S, L). Keep your wrists steady.',
    },
    newKeys: ['d', 'k', 's', 'l'],
    focusKeys: ['d', 'k', 's', 'l', 'f', 'j'],
    targetAccuracy: 95,
    targetWpm: 14,
    exercises: {
      nl: ['ddd kkk dk kd sss lll sl ls', 'ds kl sd lk fds jkl sdf lkj', 'dsk jkl fsl kjd sld fjk'],
      en: ['ddd kkk dk kd sss lll sl ls', 'ds kl sd lk fds jkl sdf lkj', 'dsk jkl fsl kjd sld fjk'],
    },
  },
  {
    id: 3,
    unit: 'Basispositie',
    unitEn: 'Home Row',
    title: { nl: 'Volledige basisrij: A en ;', en: 'Complete Home Row: A and ;' },
    description: {
      nl: 'Activeer beide pinken voor A en puntkomma. Klaar om Woordenbos vrij te spelen!',
      en: 'Bring both pinkies into play for A and semicolon. Clear to unlock Word Forest!',
    },
    newKeys: ['a', ';'],
    focusKeys: ['a', 's', 'd', 'f', 'j', 'k', 'l', ';'],
    targetAccuracy: 95,
    targetWpm: 16,
    unlocksWorld: 'woordenbos',
    exercises: {
      nl: ['aaa ;;; asdf jkl; fdsa ;lkj', 'als dal kas las jas; dak lak', 'af ad as al jk jl ja; fjk dsl'],
      en: ['aaa ;;; asdf jkl; fdsa ;lkj', 'all fall sad dad lad; ask flask', 'as ad al af jk jl ja; fjk dsl'],
    },
  },

  // Lessons 4–6: Combinaties
  {
    id: 4,
    unit: 'Combinaties',
    unitEn: 'Combinations',
    title: { nl: 'Linkerhand combinaties', en: 'Left-Hand Combos' },
    description: {
      nl: 'Train vloeiende overgangen tussen as, df, sd en fa zonder naar je toetsen te kijken.',
      en: 'Train smooth transitions between as, df, sd and fa without looking down.',
    },
    newKeys: [],
    focusKeys: ['a', 's', 'd', 'f'],
    targetAccuracy: 95,
    targetWpm: 18,
    exercises: {
      nl: ['as df sa fd ad sf ds fa', 'asdf fdsa asdf sadf dfas fads', 'afda sdfa dasf fasd asdf'],
      en: ['as df sa fd ad sf ds fa', 'asdf fdsa asdf sadf dfas fads', 'afda sdfa dasf fasd asdf'],
    },
  },
  {
    id: 5,
    unit: 'Combinaties',
    unitEn: 'Combinations',
    title: { nl: 'Rechterhand combinaties', en: 'Right-Hand Combos' },
    description: {
      nl: 'Bouw spiergeheugen op voor jk, kl, lj en puntkomma met je rechterhand.',
      en: 'Build muscle memory for jk, kl, lj and semicolon on your right hand.',
    },
    newKeys: [],
    focusKeys: ['j', 'k', 'l', ';'],
    targetAccuracy: 95,
    targetWpm: 18,
    exercises: {
      nl: ['jk kl lj kj jl lk j; l;', 'jkl; ;lkj kjl; ljk; jlk;', 'jkjl klk; ljlk jk;l ;jkl'],
      en: ['jk kl lj kj jl lk j; l;', 'jkl; ;lkj kjl; ljk; jlk;', 'jkjl klk; ljlk jk;l ;jkl'],
    },
  },
  {
    id: 6,
    unit: 'Combinaties',
    unitEn: 'Combinations',
    title: { nl: 'Kruiscombinaties & G/H', en: 'Cross Combos & G/H' },
    description: {
      nl: 'Reik vanuit F naar G en vanuit J naar H en keer meteen terug. Ontgrendelt Space Typers!',
      en: 'Reach from F to G and from J to H, then snap back home. Unlocks Space Typers!',
    },
    newKeys: ['g', 'h'],
    focusKeys: ['f', 'g', 'h', 'j', 'a', 's', 'd', 'k', 'l'],
    targetAccuracy: 95,
    targetWpm: 20,
    unlocksWorld: 'ruimtemissie',
    exercises: {
      nl: ['fgf jhj gf hj gh hg fj dk sl', 'dag had glas hals slag lag gaf', 'jas gal kaas haak slaag; glad hagel'],
      en: ['fgf jhj gf hj gh hg fj dk sl', 'had glad half flag lash dash hall', 'ask gas flash glass; fall saga'],
    },
  },

  // Lessons 7–9: Bovenste rij
  {
    id: 7,
    unit: 'Bovenste rij',
    unitEn: 'Top Row',
    title: { nl: 'Midden boven: E, R, T, U, I', en: 'Center Top: E, R, T, U, I' },
    description: {
      nl: 'De meest gebruikte klinkers en medeklinkers van de bovenste rij. Keer altijd terug naar F/J.',
      en: 'The highest-frequency top-row letters. Always return your fingers to the home row.',
    },
    newKeys: ['e', 'r', 't', 'u', 'i'],
    focusKeys: ['e', 'r', 't', 'u', 'i', 'f', 'j'],
    targetAccuracy: 95,
    targetWpm: 22,
    exercises: {
      nl: ['de fr ft ju ki er rt tu ui ir', 'rit tier deur fruit keur ster', 'ruiter gitaar studie tekst lucht'],
      en: ['de fr ft ju ki er rt tu ui ir', 'tire fire true suit star rust', 'first great fruit ride desk'],
    },
  },
  {
    id: 8,
    unit: 'Bovenste rij',
    unitEn: 'Top Row',
    title: { nl: 'Buitenkanten: Q, W, Y, O, P', en: 'Outer Top: Q, W, Y, O, P' },
    description: {
      nl: 'Beheers je ringvingers en pinken op de bovenste rij zonder spanning in je handen.',
      en: 'Control your ring fingers and pinkies on the top row with relaxed shoulders.',
    },
    newKeys: ['q', 'w', 'y', 'o', 'p'],
    focusKeys: ['q', 'w', 'y', 'o', 'p', 'r', 't'],
    targetAccuracy: 95,
    targetWpm: 22,
    exercises: {
      nl: ['aq sw jy lo ;p qw ty op yo wp', 'woud port yoga quiz kop pot', 'power type party query wolk'],
      en: ['aq sw jy lo ;p qw ty op yo wp', 'play word type quiz copy port', 'power party story yellow row'],
    },
  },
  {
    id: 9,
    unit: 'Bovenste rij',
    unitEn: 'Top Row',
    title: { nl: 'Volledige bovenrij flow', en: 'Full Top Row Flow' },
    description: {
      nl: 'Combineer alle tien toetsen van de bovenste rij vloeiend met de basisrij.',
      en: 'Blend all ten top-row keys smoothly back into the home row.',
    },
    newKeys: [],
    focusKeys: ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    targetAccuracy: 95,
    targetWpm: 24,
    exercises: {
      nl: ['qwert yuiop treur sport groep', 'topwerk papier sporter typist', 'de eerste rij loopt door de sportzaal'],
      en: ['qwert yuiop sport group power', 'quiet tower write player spirit', 'your upper row speed grows fast'],
    },
  },

  // Lessons 10–12: Onderste rij
  {
    id: 10,
    unit: 'Onderste rij',
    unitEn: 'Bottom Row',
    title: { nl: 'Linker onderrij: Z, X, C, V', en: 'Left Bottom: Z, X, C, V' },
    description: {
      nl: 'Duik met je linkerhand naar Z, X, C en V. Houd de overige vingers licht op de basisrij.',
      en: 'Dip your left hand cleanly to Z, X, C, and V while resting other fingers lightly.',
    },
    newKeys: ['z', 'x', 'c', 'v'],
    focusKeys: ['z', 'x', 'c', 'v', 'a', 's', 'd', 'f'],
    targetAccuracy: 95,
    targetWpm: 24,
    exercises: {
      nl: ['az sx dc fv zx xc cv vz cx', 'zacht vak extra cafe zich vlot', 'zilver succes actief focus vlieg'],
      en: ['az sx dc fv zx xc cv vz cx', 'zone exit cave very jazz exact', 'voice craft extra silver active'],
    },
  },
  {
    id: 11,
    unit: 'Onderste rij',
    unitEn: 'Bottom Row',
    title: { nl: 'Rechter onderrij: B, N, M', en: 'Right Bottom: B, N, M' },
    description: {
      nl: 'Linkerwijsvinger bedient B, rechterwijsvinger bedient N en M. Blijf consequent.',
      en: 'Left index takes B; right index handles N and M. Stay consistent every time.',
    },
    newKeys: ['b', 'n', 'm'],
    focusKeys: ['b', 'n', 'm', 'f', 'j'],
    targetAccuracy: 95,
    targetWpm: 25,
    exercises: {
      nl: ['fb jn jm bn nb nm mn bm mb', 'man boom naam banen klimmen', 'banaan nummer moment blind'],
      en: ['fb jn jm bn nb nm mn bm mb', 'man name climb moon number', 'brand motion minute number'],
    },
  },
  {
    id: 12,
    unit: 'Onderste rij',
    unitEn: 'Bottom Row',
    title: { nl: 'Heel het alfabet!', en: 'The Whole Alphabet!' },
    description: {
      nl: 'Je kent nu alle 26 letters. Haal 95%+ en ontgrendel Pirateneiland!',
      en: 'You now know all 26 letters. Hit 95%+ to unlock Pirate Island!',
    },
    newKeys: [],
    focusKeys: ['z', 'x', 'c', 'v', 'b', 'n', 'm', 'q'],
    targetAccuracy: 95,
    targetWpm: 26,
    unlocksWorld: 'pirateneiland',
    exercises: {
      nl: ['zxcvb nmqwe rtyui opasd fghjk', 'blind typen met alle vingers', 'van basisrij naar vlot vakwerk'],
      en: ['zxcvb nmqwe rtyui opasd fghjk', 'the quick brown fox jumps over', 'lazy dogs near the quiet harbor'],
    },
  },

  // Lessons 13–15: Eenvoudige woorden
  {
    id: 13,
    unit: 'Eenvoudige woorden',
    unitEn: 'Simple Words',
    title: { nl: 'Korte kernwoorden', en: 'Core Short Words' },
    description: {
      nl: 'Oefen alledaagse drieletterwoorden zodat je ogen sneller vooruit lezen.',
      en: 'Build word recognition so your eyes stay one word ahead of your fingers.',
    },
    newKeys: [],
    focusKeys: ['a', 'e', 'i', 'o', 'u'],
    targetAccuracy: 95,
    targetWpm: 28,
    exercises: {
      nl: ['jas dak man kas bal pen zon vos kat', 'de man zet de jas op het dak', 'een kat en een vos in het bos'],
      en: ['cat dog sun map pen cup hat box run', 'the cat sat on the warm red mat', 'run past the sun to win the map'],
    },
  },
  {
    id: 14,
    unit: 'Eenvoudige woorden',
    unitEn: 'Simple Words',
    title: { nl: 'Vierletter ritme', en: 'Four-Letter Rhythm' },
    description: {
      nl: 'Typ woorden als boek, raam en lamp in één vloeiende beweging.',
      en: 'Type four-letter words as one smooth motion rather than individual keys.',
    },
    newKeys: [],
    focusKeys: ['b', 'k', 'l', 'm', 'r'],
    targetAccuracy: 95,
    targetWpm: 28,
    exercises: {
      nl: ['boek raam deur lamp bank boot kast', 'trap brug ster wolk berg meer stad', 'mijn hond loopt naar het grote park'],
      en: ['book desk lamp road star tree ship', 'wind rain code fast jump play team', 'open your book and read each line'],
    },
  },
  {
    id: 15,
    unit: 'Eenvoudige woorden',
    unitEn: 'Simple Words',
    title: { nl: 'Woordenketting sprint', en: 'Word Chain Sprint' },
    description: {
      nl: 'Eenvoudige woorden zonder pauze achter elkaar. Focus eerst op foutloos typen.',
      en: 'Simple words back to back. Prioritize zero typos over raw rush.',
    },
    newKeys: [],
    focusKeys: ['s', 't', 'n', 'r'],
    targetAccuracy: 95,
    targetWpm: 30,
    exercises: {
      nl: ['fiets trein schip kaart kompas route', 'melk kaas brood soep taak spel team', 'pak je tas en ga snel naar school'],
      en: ['train bike ship card game lock door', 'time gold word note flow line step', 'keep your pace calm and stay sharp'],
    },
  },

  // Lessons 16–18: Langere woorden
  {
    id: 16,
    unit: 'Langere woorden',
    unitEn: 'Longer Words',
    title: { nl: 'School & tech woorden', en: 'School & Tech Words' },
    description: {
      nl: 'Langere woorden vragen vooruitdenken en strakke spatiebalk-timing met je duimen.',
      en: 'Longer words train chunking and crisp thumb timing on the spacebar.',
    },
    newKeys: [],
    focusKeys: ['c', 'p', 't', 'o', 'm'],
    targetAccuracy: 95,
    targetWpm: 30,
    exercises: {
      nl: ['tafel computer scherm toetsen sleutel', 'laptop netwerk signaal camera spiegel', 'de computer staat klaar op de tafel'],
      en: ['table computer screen keyboard signal', 'laptop network camera mirror shadow', 'every screen reacts to your clean speed'],
    },
  },
  {
    id: 17,
    unit: 'Langere woorden',
    unitEn: 'Longer Words',
    title: { nl: 'Uitdagende klinkers', en: 'Challenging Syllables' },
    description: {
      nl: 'Meerdere lettergrepen zonder je basispositie te verliezen.',
      en: 'Multi-syllable words without letting your hands drift off anchor.',
    },
    newKeys: [],
    focusKeys: ['e', 'i', 'g', 'u', 'n'],
    targetAccuracy: 95,
    targetWpm: 32,
    exercises: {
      nl: ['oefening uitdaging wiskunde biologie', 'muziek horloge energie werkstuk project', 'elke oefening bouwt meer snelheid op'],
      en: ['practice challenge science history', 'energy backpack notebook project rhythm', 'steady practice builds lasting rhythm'],
    },
  },
  {
    id: 18,
    unit: 'Langere woorden',
    unitEn: 'Longer Words',
    title: { nl: 'Eindproef lange woorden', en: 'Long Word Mastery' },
    description: {
      nl: 'Slaag met 95%+ om Racewereld (TypeRacer) vrij te spelen!',
      en: 'Clear at 95%+ to unlock Race World (TypeRacer)!',
    },
    newKeys: [],
    focusKeys: ['r', 't', 'n', 'd', 'e'],
    targetAccuracy: 95,
    targetWpm: 34,
    unlocksWorld: 'racewereld',
    exercises: {
      nl: ['toetsenbord blindtypen ontwikkeling', 'concentratie overwinning ruimtevaart', 'programmeren wordt sneller zonder fouten'],
      en: ['keyboarding development concentration', 'championship performance acceleration', 'precision always beats frantic typing'],
    },
  },

  // Lessons 19–21: Hoofdletters (Shift)
  {
    id: 19,
    unit: 'Hoofdletters',
    unitEn: 'Capital Letters',
    title: { nl: 'Shift met de overstaande pink', en: 'Opposite-Hand Shift' },
    description: {
      nl: 'Gebruik rechter-Shift voor linkerhandletters en linker-Shift voor rechterhandletters.',
      en: 'Hold right Shift for left-hand letters, and left Shift for right-hand letters.',
    },
    newKeys: ['Shift'],
    focusKeys: ['A', 'S', 'D', 'F', 'J', 'K', 'L'],
    targetAccuracy: 95,
    targetWpm: 32,
    exercises: {
      nl: ['Amir Bram Daan Eva Floor Giel', 'Jan Koen Lisa Mila Noor Otto', 'Sara Tom Vera Wout Yara Zora'],
      en: ['Alex Ben Claire Dan Emma Finn', 'Grace Henry Jack Kate Liam Maya', 'Noah Owen Ruby Sam Tara Zoe'],
    },
  },
  {
    id: 20,
    unit: 'Hoofdletters',
    unitEn: 'Capital Letters',
    title: { nl: 'Steden & landen', en: 'Cities & Countries' },
    description: {
      nl: 'Schakel moeiteloos tussen hoofdletters en kleine letters in namen.',
      en: 'Toggle effortlessly between uppercase starts and lowercase flow.',
    },
    newKeys: [],
    focusKeys: ['N', 'A', 'R', 'P', 'L', 'B'],
    targetAccuracy: 95,
    targetWpm: 34,
    exercises: {
      nl: ['Nederland Amsterdam Utrecht Rotterdam', 'Belgie Brussel Antwerpen Gent', 'Europa Parijs Berlijn Londen Rome'],
      en: ['London Paris Berlin Madrid Rome', 'Tokyo Sydney Toronto Cairo Seoul', 'Canada Brazil Japan Norway Spain'],
    },
  },
  {
    id: 21,
    unit: 'Hoofdletters',
    unitEn: 'Capital Letters',
    title: { nl: 'Afkortingen & Shift-controle', en: 'Acronyms & Shift Control' },
    description: {
      nl: 'Houd Shift beheerst vast bij korte hoofdletterblokken zonder Caps Lock.',
      en: 'Hold Shift smoothly for short uppercase tags without touching Caps Lock.',
    },
    newKeys: [],
    focusKeys: ['X', 'P', 'W', 'M', 'H', 'V'],
    targetAccuracy: 95,
    targetWpm: 34,
    exercises: {
      nl: ['WPM XP HAVO VWO VMBO ICT', 'Nederlandse les op Maandag in Lokaal', 'TypeQuest bouwt echte Skills op'],
      en: ['WPM XP PDF HTML CSS API', 'Monday Club meets after School', 'TypeQuest tracks real Skill gains'],
    },
  },

  // Lessons 22–24: Leestekens
  {
    id: 22,
    unit: 'Leestekens',
    unitEn: 'Punctuation',
    title: { nl: 'Punt en komma', en: 'Period and Comma' },
    description: {
      nl: 'Rechtermiddelvinger voor de komma, rechterringvinger voor de punt.',
      en: 'Right middle finger hits comma; right ring finger hits period.',
    },
    newKeys: [',', '.'],
    focusKeys: [',', '.', 'k', 'l'],
    targetAccuracy: 95,
    targetWpm: 34,
    exercises: {
      nl: ['eerste, tweede, derde. klaar.', 'rust, ritme, focus. dat telt.', 'stap voor stap, dag na dag.'],
      en: ['first, second, third. done.', 'calm, steady, sharp. that wins.', 'day by day, line by line.'],
    },
  },
  {
    id: 23,
    unit: 'Leestekens',
    unitEn: 'Punctuation',
    title: { nl: 'Vraagteken en uitroepteken', en: 'Question & Exclamation' },
    description: {
      nl: 'Combineer Shift met de rechter- en linkerpink voor ? en !.',
      en: 'Pair Shift with pinky reaches for ? and ! cleanly.',
    },
    newKeys: ['?', '!'],
    focusKeys: ['?', '!', '/', '1'],
    targetAccuracy: 95,
    targetWpm: 34,
    exercises: {
      nl: ['Klaar voor de start? Ja, zeker!', 'Hoe snel ben jij? Test het nu!', 'Geen paniek! Houd je focus vast.'],
      en: ['Ready to start? Yes, let us go!', 'How fast are you? Check right now!', 'Stay calm! Keep your hands home.'],
    },
  },
  {
    id: 24,
    unit: 'Leestekens',
    unitEn: 'Punctuation',
    title: { nl: 'Volledige dialoog — Eindbaas open!', en: 'Dialogue Drill — Boss Unlocked!' },
    description: {
      nl: 'Haal 95%+ om het laatste kasteel, Drakenkasteel, vrij te spelen!',
      en: 'Clear at 95%+ to unlock the final world: Dragon Castle!',
    },
    newKeys: [],
    focusKeys: ['.', ',', '?', '!'],
    targetAccuracy: 95,
    targetWpm: 36,
    unlocksWorld: 'drakenkasteel',
    exercises: {
      nl: ['"Typ jij blind?" vroeg Sam. "Absoluut!"', 'Wacht even, kijk niet naar je handen.', 'Goed gedaan! De draak wacht op je.'],
      en: ['"Do you touch type?" asked Sam. "Yes!"', 'Wait a second, keep your eyes up.', 'Nice work! The dragon gate is open.'],
    },
  },

  // Lessons 25–27: Cijfers
  {
    id: 25,
    unit: 'Cijfers',
    unitEn: 'Numbers',
    title: { nl: 'Cijfers 1 tot en met 5', en: 'Digits 1 through 5' },
    description: {
      nl: 'Reik omhoog met je linkerhand vanaf de basisrij naar de cijferrij.',
      en: 'Reach upward with your left hand from home row to digits 1–5.',
    },
    newKeys: ['1', '2', '3', '4', '5'],
    focusKeys: ['1', '2', '3', '4', '5'],
    targetAccuracy: 95,
    targetWpm: 28,
    exercises: {
      nl: ['11 22 33 44 55 12 34 51 24 35', 'groep 12 heeft 345 punten', 'les 1, 2, 3, 4 en 5 voltooid'],
      en: ['11 22 33 44 55 12 34 51 24 35', 'room 12 scored 345 points', 'stage 1, 2, 3, 4 and 5 done'],
    },
  },
  {
    id: 26,
    unit: 'Cijfers',
    unitEn: 'Numbers',
    title: { nl: 'Cijfers 6 tot en met 0', en: 'Digits 6 through 0' },
    description: {
      nl: 'Train de rechterhand op 6, 7, 8, 9 en 0 totdat ze automatisch gaan.',
      en: 'Train your right hand on 6, 7, 8, 9, and 0 until automatic.',
    },
    newKeys: ['6', '7', '8', '9', '0'],
    focusKeys: ['6', '7', '8', '9', '0'],
    targetAccuracy: 95,
    targetWpm: 28,
    exercises: {
      nl: ['66 77 88 99 00 67 89 90 76 80', 'score 960 met 87 procent', 'record: 60 WPM in 2026!'],
      en: ['66 77 88 99 00 67 89 90 76 80', 'score 960 with 98 percent', 'target: 60 WPM in 2026!'],
    },
  },
  {
    id: 27,
    unit: 'Cijfers',
    unitEn: 'Numbers',
    title: { nl: 'Tijden, datums en scores', en: 'Times, Dates & Scores' },
    description: {
      nl: 'Combineer tekst, cijfers en leestekens zoals in echte school- en gameopdrachten.',
      en: 'Blend words, numbers, and punctuation just like real school and tech work.',
    },
    newKeys: [],
    focusKeys: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    targetAccuracy: 95,
    targetWpm: 32,
    exercises: {
      nl: ['Dagdoel: 95% score in 10 minuten.', 'Hoofdstuk 4, opdracht 12 t/m 28.', 'Topscore: 4850 XP op niveau 7!'],
      en: ['Daily goal: 95% score in 10 min.', 'Chapter 4, tasks 12 through 28.', 'High score: 4850 XP at level 7!'],
    },
  },

  // Lessons 28–30: Complete teksten
  {
    id: 28,
    unit: 'Complete teksten',
    unitEn: 'Full Texts',
    title: { nl: 'Strakke alinea 1: Ritme', en: 'Full Paragraph 1: Rhythm' },
    description: {
      nl: 'Een echte tekst met hoofdletters, leestekens en langere woorden.',
      en: 'Real-world prose mixing capitals, punctuation, and longer vocabulary.',
    },
    newKeys: [],
    focusKeys: ['a', 'e', 'r', 't', 'n'],
    targetAccuracy: 95,
    targetWpm: 36,
    exercises: {
      nl: [
        'Blindtypen lijkt in het begin langzaam, maar na een week merk je al verschil. Je handen weten de weg zonder dat je ogen naar beneden zakken.',
        'Wie eerst op nauwkeurigheid traint, bouwt vanzelf topsnelheid op. Fouten corrigeren kost namelijk veel meer tijd dan rustig raak typen.',
      ],
      en: [
        'Touch typing feels slow at first, yet after one week your fingers memorize the grid. Your eyes stay locked on the screen where your ideas live.',
        'Players who master accuracy first naturally reach higher top speeds. Fixing mistakes always steals far more time than typing cleanly once.',
      ],
    },
  },
  {
    id: 29,
    unit: 'Complete teksten',
    unitEn: 'Full Texts',
    title: { nl: 'Strakke alinea 2: Uitdaging', en: 'Full Paragraph 2: Challenge' },
    description: {
      nl: 'Langere zinnen met cijfers, leestekens en schakelingen.',
      en: 'Longer passages blending numbers, punctuation, and rapid shifts.',
    },
    newKeys: [],
    focusKeys: ['.', ',', '?', '!', '9', '5'],
    targetAccuracy: 95,
    targetWpm: 38,
    exercises: {
      nl: [
        'In 2026 gebruik je het toetsenbord voor verslagen, code, chats en projecten. Kun jij 95% nauwkeurig blijven terwijl je snelheid klimt naar 40 WPM?',
        'Daag jezelf elke dag 10 minuten uit! Een korte, gefocuste sessie werkt beter dan een uur haastig rammen op je toetsen.',
      ],
      en: [
        'Every day you rely on a keyboard for essays, coding, chats, and teamwork. Can you hold 95% accuracy while pushing your pace past 40 WPM?',
        'Challenge yourself for 10 focused minutes daily! Short, sharp sessions beat an hour of frantic key smashing every single time.',
      ],
    },
  },
  {
    id: 30,
    unit: 'Complete teksten',
    unitEn: 'Full Texts',
    title: { nl: 'Eindexamen TypeQuest', en: 'TypeQuest Final Exam' },
    description: {
      nl: 'De ultieme proef: haal ≥ 95% nauwkeurigheid op deze complete tekst om het traject te voltooien!',
      en: 'The ultimate test: hold ≥ 95% accuracy on this full passage to master the curriculum!',
    },
    newKeys: [],
    focusKeys: ['a', 'e', 'i', 'o', 'u', '.', ','],
    targetAccuracy: 95,
    targetWpm: 40,
    exercises: {
      nl: [
        'Je begon met alleen F en J, en nu beheers je alle letters, hoofdletters, leestekens en cijfers. Blijf kalm, adem door en vertrouw op je vingers. Elke strakke aanslag brengt je dichter bij de gouden medaille van 60 WPM. Succes met je laatste les!',
      ],
      en: [
        'You started with only F and J, and now you command every letter, capital, symbol, and digit. Stay calm, keep your eyes high, and trust your home row. Every clean keystroke pushes you closer to the 60 WPM gold medal. Good luck on the final exam!',
      ],
    },
  },
];

export function getLessonById(id: number): LessonConfig {
  return LESSONS.find((l) => l.id === id) ?? LESSONS[0];
}
