import type { CardRulebookContent } from '../cards/CardRulesModal';
import { makeCard } from '../cards/types';

export const OLDMAID_RULES_NL: CardRulebookContent = {
  title: 'Old Maid (Zwarte Piet)',
  subtitle: '4 spelers · 51 kaarten (♣Q verwijderd) · Blijf niet zitten met ♠Q',
  objective: [
    'Raak als eerste — of in elk geval niet als laatste — al je kaarten kwijt door paren weg te leggen.',
    'Eén Vrouw (♣Q) is uit de stok gehaald, zodat de Schoppenvrouw (♠Q) geen maatje meer heeft.',
    'Wie aan het einde alleen de Schoppenvrouw overhoudt, is de "Old Maid" en verliest de ronde.',
  ],
  setup: [
    'Verwijder Klaverenvrouw (♣Q) uit een stok van 52 kaarten. Er blijven 51 kaarten over.',
    'Deel alle 51 kaarten zo eerlijk mogelijk uit (3 spelers krijgen 13 kaarten, 1 speler krijgt 12).',
    'Iedereen legt meteen alle paren van gelijke waarde (bijv. 7-7 of H-H) open af. Alleen ♠Q kan uiteindelijk niet gepaard worden (want ♥Q en ♦Q vormen samen een paar).',
  ],
  turnFlow: [
    'Spelers zijn met de klok mee aan de beurt.',
    'Op jouw beurt trek je één blinde (gedekte) kaart uit de waaier van de vorige speler.',
    'Past die kaart bij een kaart in jouw hand? Dan leg je dat paar direct af!',
    'Zodra iemand 0 kaarten heeft, is die speler veilig en wordt overgeslagen.',
  ],
  scoring: [
    '1e speler leeg = 1e plaats (veilig & winnaar van de ronde).',
    '2e & 3e speler leeg = veilig.',
    'Laatste speler met de Schoppenvrouw (♠Q) = Old Maid (verliezer).',
  ],
  examples: [
    {
      title: '1. Paren van gelijke waarde afleggen',
      outcome: 'Paar weg!',
      description:
        'Twee kaarten met dezelfde waarde vormen een paar en verdwijnen direct uit je hand. Ook ♥Q en ♦Q vormen samen een paar!',
      groups: [
        { label: 'Paar 7', cards: [{ card: makeCard('C', 7) }, { card: makeCard('H', 7) }], separatorAfter: '·' },
        { label: 'Paar Vrouw', cards: [{ card: makeCard('H', 12) }, { card: makeCard('D', 12) }] },
      ],
    },
    {
      title: '2. Blind een kaart trekken bij de vorige speler',
      outcome: 'Match → veilig!',
      description:
        'Je ziet alleen de achterkanten van je tegenstander. Trek je toevallig een Aas terwijl je al een Aas in je hand hebt? Dan leg je beide Azen direct weg.',
      groups: [
        {
          label: 'Trek 1 gedekte kaart',
          cards: [{ faceDown: true }, { faceDown: true, badge: 'KIES' }, { faceDown: true }],
          separatorAfter: '→',
        },
        {
          label: 'Gevonden paar',
          cards: [{ card: makeCard('S', 14) }, { card: makeCard('D', 14) }],
        },
      ],
    },
    {
      title: '3. De enige kaart zonder paar: ♠Q',
      outcome: 'Verliezer!',
      description:
        'Omdat ♣Q vóór het spel is verwijderd, blijft ♠Q altijd alleen over. Probeer te voorkomen dat je er op het einde mee blijft zitten!',
      groups: [
        { label: 'Verwijderd bij start', cards: [{ card: makeCard('C', 12), badge: 'UIT' }] },
        { label: 'Wel een paar', cards: [{ card: makeCard('H', 12) }, { card: makeCard('D', 12) }] },
        { label: 'De Old Maid', cards: [{ card: makeCard('S', 12), oldMaidHighlight: true, badge: 'LOSE' }] },
      ],
    },
  ],
};
