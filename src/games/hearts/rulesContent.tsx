import type { CardRulebookContent } from '../cards/CardRulesModal';
import { makeCard } from '../cards/types';

export const HEARTS_RULES_NL: CardRulebookContent = {
  title: 'Hearts (Hartenjagen)',
  subtitle: '4 spelers · 52 kaarten · Vermijd harten en de schoppenvrouw',
  objective: [
    'Scoor zo min mogelijk strafpunten.',
    'Hartenkaarten leveren elk 1 strafpunt op en de gevreesde Schoppenvrouw (♠Q) levert maar liefst 13 strafpunten op.',
    'Zodra iemand 100 punten of meer bereikt, eindigt het spel en wint de speler met de laagste totaalscore.',
  ],
  setup: [
    'Elke speler krijgt 13 kaarten uit een standaard stok van 52 kaarten.',
    'Vóór slag 1 geeft iedereen 3 kaarten gedekt door volgens het vaste schema: ronde 1 naar links, ronde 2 naar rechts, ronde 3 naar de overkant, ronde 4 niet doorgeven.',
    'De speler met Klaveren 2 (♣2) moet de eerste slag openen met die kaart.',
  ],
  turnFlow: [
    'Speel met de klok mee en beken altijd dezelfde kleur als de uitgekomen kaart als je die hebt.',
    'Heb je de gevraagde kleur niet? Dan mag je elke kaart weggooien (in slag 1 mag je geen strafpunten weggooien, behalve als je niets anders hebt).',
    'Je mag pas een hartenslag openen nadat "harten gebroken" is (iemand heeft eerder harten of ♠Q gespeeld).',
    'De hoogste kaart van de uitgekomen kleur wint de slag en mag de volgende slag openen.',
  ],
  scoring: [
    'Elke Hartenkaart (♥2 t/m ♥A) = +1 strafpunt.',
    'Schoppenvrouw (♠Q) = +13 strafpunten (totaal 26 strafpunten per ronde).',
    'Shoot the Moon (De Maan schieten): pakt één speler álle 13 harten én ♠Q (26 punten), dan krijgt die speler 0 punten en krijgen alle 3 tegenstanders +26 punten!',
  ],
  examples: [
    {
      title: '1. Opening van slag 1',
      outcome: 'Verplicht ♣2',
      description:
        'Speler met ♣2 opent altijd de eerste slag. Iedereen bekent klaveren. De hoogste klaveren (hier ♣K) wint de slag — zonder strafpunten.',
      groups: [
        { label: 'Uitkomst', cards: [{ card: makeCard('C', 2), badge: 'START' }] },
        { label: 'Volgt', cards: [{ card: makeCard('C', 9) }] },
        { label: 'Wint slag', cards: [{ card: makeCard('C', 13), badge: 'WIN' }] },
        { label: 'Volgt', cards: [{ card: makeCard('C', 6) }] },
      ],
    },
    {
      title: '2. Strafpunten dumpen als je niet kunt bekennen',
      outcome: '+14 strafpunten',
      description:
        'Ruiten is uitgekomen. Anna heeft geen ruiten en gooit ♠Q weg (13 punten). Bram gooit ook ♥A weg (1 punt). Jij won met ♦K en incasseert 14 strafpunten!',
      groups: [
        { label: 'Jij (♦K wint)', cards: [{ card: makeCard('D', 13), badge: 'WIN' }] },
        { label: 'Anna (♠Q)', cards: [{ card: makeCard('S', 12), penalty: true, badge: '+13' }] },
        { label: 'Bram (♥A)', cards: [{ card: makeCard('H', 14), penalty: true, badge: '+1' }] },
        { label: 'Clara (♦7)', cards: [{ card: makeCard('D', 7) }] },
      ],
    },
    {
      title: '3. De Maan schieten (Shoot the Moon)',
      outcome: '0 vs +26!',
      description:
        'Als je álle strafkaarten van een ronde verzamelt — dus zowel alle 13 Hartenkaarten als de Schoppenvrouw — draait de score om: jij krijgt 0 punten en iedere tegenstander krijgt +26 strafpunten.',
      groups: [
        {
          label: 'Alle 13 Harten (♥2–♥A)',
          cards: [
            { card: makeCard('H', 2), penalty: true },
            { card: makeCard('H', 7), penalty: true },
            { card: makeCard('H', 12), penalty: true },
            { card: makeCard('H', 14), penalty: true },
          ],
          separatorAfter: '+',
        },
        {
          label: 'Schoppenvrouw',
          cards: [{ card: makeCard('S', 12), penalty: true, badge: '13' }],
        },
      ],
    },
  ],
};
