import type { CardRulebookContent } from '../cards/CardRulesModal';
import { makeCard } from '../cards/types';

export const PDK_RULES_NL: CardRulebookContent = {
  title: 'Pao De Kuai (Run Fast)',
  subtitle: '3 spelers · 48 kaarten (16 per speler) · Zo snel mogelijk leeg!',
  objective: [
    'Speel als eerste ál je 16 kaarten weg.',
    'Er zijn geen teams: de twee verliezende spelers betalen punten aan de winnaar voor elke kaart die ze nog over hebben.',
  ],
  setup: [
    'Gebruik 48 kaarten (verwijder ♣2, ♦2, ♥2 en ♠A uit een stok van 52 kaarten). Elke speler krijgt precies 16 kaarten.',
    'Rangorde van laag naar hoog: 3 < 4 < 5 < 6 < 7 < 8 < 9 < 10 < J < Q < K < A < 2.',
    'In ronde 1 opent de speler met Schoppen 3 (♠3) en die kaart moet in de eerste zet zitten.',
  ],
  turnFlow: [
    'Speel met de klok mee en sla de vorige combinatie met dezelfde soort combinatie en een hogere waarde.',
    'Verplicht spelen: als je de tafel kunt slaan, mag je niet passen!',
    'Bommen (4 gelijke kaarten) slaan élke andere combinatie en geven meteen een directe bonus.',
    'Eén-kaart waarschuwing: heeft de volgende speler nog maar 1 kaart en speel je een enkele kaart, dan moet je jouw hoogste enkele kaart spelen.',
  ],
  scoring: [
    'Winnaar krijgt +1 punt per overgebleven kaart van beide tegenstanders.',
    'Heeft een tegenstander helemaal geen enkele kaart gespeeld (16 kaarten over)? Dan telt de straf dubbel (×2)!',
    'Elke gespeelde Bom levert direct +10 punten op van beide andere spelers (+20 totaal).',
  ],
  examples: [
    {
      title: '1. Opening met ♠3',
      outcome: 'Verplichte start',
      description:
        'Ronde 1 begint altijd bij de speler met ♠3. Je mag ♠3 alleen spelen óf verwerken in een paar, drie gelijke of straat (zoals ♠3-♦4-♣5-♥6-♠7).',
      groups: [
        { label: 'Enkele ♠3', cards: [{ card: makeCard('S', 3), badge: 'START' }], separatorAfter: 'of' },
        {
          label: 'Straat met ♠3',
          cards: [
            { card: makeCard('S', 3) },
            { card: makeCard('D', 4) },
            { card: makeCard('C', 5) },
            { card: makeCard('H', 6) },
            { card: makeCard('S', 7) },
          ],
        },
      ],
    },
    {
      title: '2. Geldige combinaties',
      outcome: 'Gelijk type slaat hoger',
      description:
        'Naast enkele kaarten en paren kun je Drie + 2, Opeenvolgende paren (bijv. 44-55) en Straten van minstens 5 kaarten spelen (zonder 2!).',
      groups: [
        {
          label: 'Opeenvolgende paren',
          cards: [
            { card: makeCard('C', 4) },
            { card: makeCard('H', 4) },
            { card: makeCard('D', 5) },
            { card: makeCard('S', 5) },
          ],
          separatorAfter: '·',
        },
        {
          label: 'Drie + 2',
          cards: [
            { card: makeCard('S', 9) },
            { card: makeCard('H', 9) },
            { card: makeCard('D', 9) },
            { card: makeCard('C', 4) },
            { card: makeCard('S', 7) },
          ],
        },
      ],
    },
    {
      title: '3. Bom slaat alles (+20 bonus!)',
      outcome: 'Slaat straat / alles!',
      description:
        'Vier kaarten van dezelfde waarde (zoals vier Azen of vier 8-en) vormen een Bom. Een Bom slaat elke niet-Bom, en geeft je direct +10 van elke tegenstander.',
      groups: [
        {
          label: 'Tafel (straat)',
          cards: [
            { card: makeCard('C', 6) },
            { card: makeCard('D', 7) },
            { card: makeCard('H', 8) },
            { card: makeCard('S', 9) },
            { card: makeCard('C', 10) },
          ],
          separatorAfter: '←',
        },
        {
          label: 'Bom! (+20)',
          cards: [
            { card: makeCard('C', 8), wildcard: true },
            { card: makeCard('D', 8), wildcard: true },
            { card: makeCard('H', 8), wildcard: true },
            { card: makeCard('S', 8), wildcard: true, badge: 'BOM' },
          ],
        },
      ],
    },
  ],
};
