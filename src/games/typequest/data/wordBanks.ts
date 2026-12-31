import type { Language } from '../types';

export const SIMPLE_WORDS: Record<Language, string[]> = {
  nl: [
    'jas', 'dak', 'man', 'kas', 'lat', 'bal', 'pen', 'zon', 'vos', 'kat',
    'hond', 'boek', 'raam', 'deur', 'lamp', 'bank', 'fiets', 'blad', 'boot', 'kast',
    'trap', 'brug', 'ster', 'wolk', 'berg', 'meer', 'stad', 'dorp', 'pad', 'tuin',
    'melk', 'kaas', 'brood', 'soep', 'taak', 'spel', 'team', 'goal', 'punt', 'race',
  ],
  en: [
    'cat', 'dog', 'sun', 'map', 'pen', 'cup', 'hat', 'box', 'run', 'fan',
    'book', 'desk', 'lamp', 'road', 'star', 'tree', 'ship', 'wind', 'rain', 'code',
    'fast', 'jump', 'play', 'team', 'goal', 'card', 'game', 'lock', 'door', 'fire',
    'time', 'gold', 'word', 'note', 'flow', 'line', 'step', 'zone', 'dash', 'beat',
  ],
};

export const MEDIUM_WORDS: Record<Language, string[]> = {
  nl: [
    'tafel', 'computer', 'school', 'scherm', 'toetsen', 'sleutel', 'vriend', 'muziek',
    'camera', 'spiegel', 'schaduw', 'raket', 'planeet', 'eiland', 'schip', 'kompas',
    'kasteel', 'ridder', 'draak', 'snelheid', 'nauwkeurig', 'sprint', 'niveau', 'kampioen',
    'oefening', 'uitdaging', 'agenda', 'project', 'wiskunde', 'biologie', 'energie', 'horloge',
    'rugzak', 'potlood', 'werkstuk', 'lokaal', 'pauze', 'laptop', 'netwerk', 'signaal',
    'ritme', 'trein', 'trui', 'fietsen', 'lopen', 'dromen', 'bouwen', 'winnen', 'scoren', 'klank',
  ],
  en: [
    'table', 'computer', 'school', 'screen', 'keyboard', 'signal', 'friend', 'music',
    'camera', 'shadow', 'rocket', 'planet', 'island', 'vessel', 'compass', 'castle',
    'knight', 'dragon', 'speed', 'accuracy', 'sprint', 'record', 'champion', 'practice',
    'challenge', 'project', 'science', 'history', 'energy', 'backpack', 'notebook', 'laptop',
    'network', 'rhythm', 'train', 'bridge', 'window', 'garden', 'market', 'summer',
    'winter', 'forest', 'harbor', 'thunder', 'silver', 'copper', 'shield', 'target', 'combo', 'focus',
  ],
};

export const LONG_WORDS: Record<Language, string[]> = {
  nl: [
    'toetsenbord', 'blindtypen', 'ontwikkeling', 'concentratie', 'overwinning', 'samenwerking',
    'ruimtevaart', 'drakenkasteel', 'sterrenhemel', 'automatisch', 'verbetering', 'vaardigheid',
    'wetenschap', 'geschiedenis', 'programmeren', 'bibliotheek', 'uitzondering', 'nauwkeurigheid',
    'bescherming', 'temperatuur', 'avonturier', 'wedstrijddag', 'hoofdstad', 'verzameling',
  ],
  en: [
    'keyboarding', 'development', 'concentration', 'championship', 'collaboration', 'acceleration',
    'exploration', 'architecture', 'performance', 'achievement', 'disciplined', 'constellation',
    'programming', 'engineering', 'precision', 'improvement', 'expedition', 'tournament',
    'atmosphere', 'lightning', 'temperature', 'checkpoint', 'destination', 'breakthrough',
  ],
};

export const PIRATE_SENTENCES: Record<Language, { title: string; text: string }[]> = {
  nl: [
    {
      title: 'Poort van de Baai',
      text: 'De kapitein verstopt de koperen sleutel onder de oude palmboom.',
    },
    {
      title: 'Kompaskamer',
      text: 'Volg het noorden tot de zwarte rotsen en tel zeven stappen oostwaarts.',
    },
    {
      title: 'Schipperskluis',
      text: 'Wie foutloos typt, opent de zware deur zonder het alarm te wekken.',
    },
    {
      title: 'Geheime Schatkamer',
      text: 'Echte snelheid groeit pas wanneer iedere letter rustig en precies valt!',
    },
  ],
  en: [
    {
      title: 'Harbor Gate',
      text: 'The captain hid the brass key beneath the crooked palm near the cove.',
    },
    {
      title: 'Compass Vault',
      text: 'Follow north past the dark cliffs and count seven paces toward the tide.',
    },
    {
      title: 'Quartermaster Lock',
      text: 'Steady fingers unlock the iron gate without waking the island guard.',
    },
    {
      title: 'Secret Treasure Room',
      text: 'Real speed grows only when every single letter lands clean and sharp!',
    },
  ],
};

export const RACE_PASSAGES: Record<Language, { name: string; text: string }[]> = {
  nl: [
    {
      name: 'Circuit Noord',
      text: 'De startlichten doven en de motoren brullen. Houd je blik op het scherm, vertrouw op je vingers en pak elke bocht zuiver mee.',
    },
    {
      name: 'Stadspark Sprint',
      text: 'Wie haastig ramt verliest direct tempo door fouten. Blijf kalm, houd je ritme vast en versnel stukje bij beetje naar de finish.',
    },
    {
      name: 'Nachtelijke Finale',
      text: 'Laatste ronde over het rechte stuk! Scherp typen op volle snelheid levert een strakke eindsprint en een nieuw persoonlijk record op.',
    },
  ],
  en: [
    {
      name: 'North Circuit',
      text: 'The lights drop and engines roar into turn one. Keep your eyes on the track, trust your home row, and carry clean speed through every bend.',
    },
    {
      name: 'Harbor Sprint',
      text: 'Rushing costs momentum the second you slip. Stay calm, lock into your rhythm, and accelerate smoothly all the way to the checkered flag.',
    },
    {
      name: 'Night Final',
      text: 'Final lap down the long straight! Sharp accuracy under pressure turns steady control into a blistering finish and a fresh personal best.',
    },
  ],
};

export const DRAGON_BOSS_SENTENCES: Record<Language, string[]> = {
  nl: [
    'De stenen brug trilt terwijl de draak zijn schild oplicht.',
    'Houd je vingers op de basisrij en breek de laatste pantserplaat!',
    'Geen fouten meer: nauwkeurig typen verslaat de vuurstorm.',
  ],
  en: [
    'The stone bridge shakes as the dragon raises its glowing shield.',
    'Anchor your fingers on the home row and crack the final armor plate!',
    'Zero sloppy hits: clean precision ends the firestorm for good.',
  ],
};
