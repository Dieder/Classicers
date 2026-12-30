import type { CardRulebookContent } from '../cards/CardRulesModal';
import { makeCard } from '../cards/types';

export const GUANDAN_RULES_NL: CardRulebookContent = {
  title: 'Guan Dan (Throwing Eggs)',
  subtitle: '4 spelers in 2 teams · 108 kaarten (2 stokken + 4 Jokers) · Klim naar Level A!',
  objective: [
    'Werk samen met je vaste partner tegenover je (Jij + Noord tegen West + Oost) om als eerste al je kaarten uit te spelen.',
    'Beide teams beginnen op Level 2 en stijgen per ronde richting Level A. Het team dat Level A succesvol uitspeelt (1e + 2e of 1e + 3e plaats) wint de hele match!',
  ],
  setup: [
    'Er worden 2 complete stokken gebruikt inclusief 2 Kleine en 2 Grote Jokers (108 kaarten). Elke speler krijgt 27 kaarten.',
    'De kaartwaarde van het spelende team heet de Level-kaart (bijv. bij Level 5 is elke 5 een Level-kaart).',
    'Level-kaarten zijn sterker dan de Aas (A), alleen de Kleine en Grote Joker staan hoger!',
    'De twee Harten Level-kaarten zijn Wildcards (jokers voor elke kaart behalve echte Jokers).',
  ],
  turnFlow: [
    'De speler die mag uitkomen kiest een combinatie: Enkel, Paar, Triple, Full House, Straat (exact 5 kaarten), Tube (3 paren), Steel Plate (2 triples) of een Bom.',
    'Als je al uit bent en iedereen past op jouw laatste slag, gaat de uitkomst via "Jie Feng" direct naar je partner!',
    'Na ronde 1 betaalt de verliezer tribut: de laatste speler geeft zijn hoogste niet-wildcard aan de winnaar (tenzij diegene 2 Grote Jokers heeft = Anti-tribut) en krijgt een lage kaart terug.',
  ],
  scoring: [
    '1e + 2e plaats (dubbele winst): +3 levels omhoog!',
    '1e + 3e plaats: +2 levels omhoog!',
    '1e + 4e plaats: +1 level omhoog.',
    'Bommen-rangorde: 4-Bom < 5-Bom < Straight Flush (5 op rij zelfde kleur) < 6-Bom < 7-Bom < 8-Bom < Hemelse Bom (4 Jokers)!',
  ],
  examples: [
    {
      title: '1. Level-kaart & Harten Wildcard (voorbeeld: Level 5)',
      outcome: 'Boven Aas & wildcard',
      description:
        'Bij Level 5 is elke 5 hoger dan een Aas! De twee Harten 5-en (♥5) zijn bovendien Wildcards en mogen elke gewone kaart vervangen om paren, Full Houses, straten of bommen te maken.',
      groups: [
        { label: 'Level-kaart', cards: [{ card: makeCard('S', 5), levelCard: true, badge: 'LV' }], separatorAfter: '·' },
        { label: 'Wildcard!', cards: [{ card: makeCard('H', 5), wildcard: true, badge: 'WILD' }], separatorAfter: '→' },
        {
          label: 'Vormt samen 3×9',
          cards: [
            { card: makeCard('C', 9) },
            { card: makeCard('D', 9) },
            { card: makeCard('H', 5), wildcard: true, badge: 'ALS 9' },
          ],
        },
      ],
    },
    {
      title: '2. Tube (3 paren) & Steel Plate (2 triples)',
      outcome: 'Sterke combo’s',
      description:
        'Twee unieke Guan Dan-combinaties: een Tube bestaat uit 3 opeenvolgende paren (bijv. 44-55-66) en een Steel Plate bestaat uit 2 opeenvolgende triples (bijv. 777-888).',
      groups: [
        {
          label: 'Tube (3 paren)',
          cards: [
            { card: makeCard('C', 4) },
            { card: makeCard('D', 4) },
            { card: makeCard('H', 5) },
            { card: makeCard('S', 5) },
            { card: makeCard('C', 6) },
            { card: makeCard('D', 6) },
          ],
        },
      ],
    },
    {
      title: '3. Straight Flush & Hemelse Bom',
      outcome: 'Hoogste troeven!',
      description:
        'Een Straight Flush (5 opeenvolgende kaarten van dezelfde kleur) slaat zelfs een 5-kaarten Bom! Alleen 6+ bommen en de Hemelse Bom (4 Jokers) zijn nog sterker.',
      groups: [
        {
          label: 'Straight Flush',
          cards: [
            { card: makeCard('S', 7) },
            { card: makeCard('S', 8) },
            { card: makeCard('S', 9) },
            { card: makeCard('S', 10) },
            { card: makeCard('S', 11) },
          ],
          separatorAfter: '<',
        },
        {
          label: 'Hemelse Bom',
          cards: [
            { card: makeCard('J', 15, 0) },
            { card: makeCard('J', 15, 1) },
            { card: makeCard('J', 16, 0) },
            { card: makeCard('J', 16, 1) },
          ],
        },
      ],
    },
  ],
};
