import type { GameCatalogItem, GameType } from '../types/game';

export const HERO_IMAGE = '/src/assets/images/hero_tablehouse_parlor_1798321709057.jpg';

export const GAME_CATALOG: GameCatalogItem[] = [
  {
    id: 'tictactoe',
    title: 'Tic-Tac-Toe',
    subtitle: 'Three in a row',
    players: '2 players',
    duration: '1–2 min',
    difficultyLabel: 'Quick match',
    image: '/src/assets/images/game_tictactoe_card_1798321709080.jpg',
    description:
      'Claim the brass X or ivory O on a walnut grid. Race to align three marks horizontally, vertically, or diagonally.',
    rules: [
      'X always moves first on the empty 3×3 board.',
      'Players alternate placing one mark in any open square.',
      'First player to complete a line of three wins; filling all nine squares ends in a draw.',
    ],
    aiNote: 'Choose Easy, Medium, or unbeatable Hard (Minimax).',
  },
  {
    id: 'chess',
    title: 'Chess',
    subtitle: '3D Hollanders vs Spanjaarden · Stockfish 19',
    players: '2 players',
    duration: '10–30 min',
    difficultyLabel: 'Stockfish 19',
    image: '/src/assets/images/game_chess_card_1798321709982.jpg',
    description:
      'Speel klassiek schaak in een interactief 3D-havendiorama (Hollanders vs Spanjaarden) of in 2D, met de echte Stockfish 19 engine (niveau 1–20), live evaluatiebalk en hintpijl.',
    rules: [
      'Hollanders (Wit) opent de partij. Klik op een stuk in 3D of 2D om alle geldige velden te tonen.',
      'Draai, zoom en kies camerastandpunten (Diorama, Hollanders, Spanjaarden, Overzicht) met muis of touch.',
      'Speel tegen Stockfish 19 op instelbare sterkte of online tegen een andere speler.',
    ],
    aiNote: 'Aangedreven door Stockfish 19 (WASM) met live evaluatie, diepte-info en hintpijl.',
  },
  {
    id: 'mastermind',
    title: 'Mastermind',
    subtitle: 'Code deduction',
    players: 'Single player',
    duration: '5–10 min',
    difficultyLabel: 'Logic puzzle',
    image: '/src/assets/images/game_mastermind_card_1798321710307.jpg',
    description:
      'Crack a hidden four-peg color sequence in ten tries using exact (black) and color-only (white) key peg clues.',
    rules: [
      'A secret four-peg code is picked from six colors; duplicate colors are allowed.',
      'Each black key peg marks the right color in the right slot; each white peg marks the right color in another slot.',
      'Deduce the full sequence within ten guesses to win.',
    ],
    aiNote: 'Single-player deduction puzzle against the house secret code.',
    soloOnly: true,
  },
  {
    id: 'yahtzee',
    title: 'Dobbel zo Clever',
    subtitle: '4 dobbelspel-varianten',
    players: '1–4 players',
    duration: '15–25 min',
    difficultyLabel: '4 varianten',
    image: '/assets/aistudio/dobbelspel-clever-4ever-2_e99f91de.jpg',
    description:
      'Kies uit 4 officiële dobbelspel-varianten: Dobbel zo Clever, Clever Hoch Drei, Clever 4Ever en One More Encore! — met 3D-dobbelbeker, grafische bonussymbolen en 1-klik invullen.',
    rules: [
      'Dobbel zo Clever: 6 stenen (Zilver, Geel, Blauw, Groen, Roze, Wit), 4–6 ronden, rondebonussen R1–R4, Zilveren dienblad & vossen.',
      'Clever Hoch Drei: Geel (worp I/II/III), Turquoise (gelijke stenen = extra kruisjes), Blauw (midden 7), Bruin en Roze (÷2+bonus of ×punten) + Vrije waarde.',
      'Clever 4Ever & One More Encore!: kies 3-rijig Geel (±), 6×6 Blauw, Grijze blokken & Zilver polijsten (±1), óf het tactische 7×15 raster van Encore! met bommen, harten en sterren.',
    ],
    aiNote: 'Met 3D-dobbelbeker, grafische actiebalken, vossen, automatische hints en AI-tegenstanders.',
  },
  {
    id: 'breakout',
    title: 'Breakout',
    subtitle: 'Arcade brick breaker',
    players: 'Single player',
    duration: '3–20 min',
    difficultyLabel: '14 levels',
    image: '/src/assets/images/game_breakout_card_1798322112938.jpg',
    description:
      'Start with 3 classic levels and advance straight into 11 adventure stages featuring explosive chain reactions, ice bricks, power-ups, and two bosses.',
    rules: [
      'Move the paddle with Left/Right arrows, A/D keys, mouse, or touch drag. Press Space or click to launch.',
      'Hit bricks to earn combo multipliers up to 3×. Catch falling power-ups including Multi-Ball, Laser, and Shield.',
      'Clear levels 1–3 (Classic) and 4–14 (Adventure & Frozen World) to earn up to 3 stars per level.',
    ],
    aiNote: 'Single-player arcade cabinet with persistent high scores.',
    soloOnly: true,
  },
  {
    id: 'pacman',
    title: 'Pac-Man',
    subtitle: 'Arcade maze chase',
    players: 'Single player',
    duration: '2–15 min',
    difficultyLabel: 'Unlimited levels',
    image: '/src/assets/images/game_pacman_card_1798322619175.jpg',
    description:
      'Navigate neon mazes, gobble pellets and power pellets, outsmart four distinct ghosts, chase bonus fruits, and climb the Tablehouse high-score board.',
    rules: [
      'Steer with Arrow keys, WASD, touch swipes, or the optional on-screen D-Pad. Inputs buffer ahead of turns.',
      'Power Pellets frighten ghosts for combo points (200 / 400 / 800 / 1,600) while side tunnels wrap across the maze.',
      'Bonus fruits appear at 30% and 70% pellets collected, and one extra life unlocks at 10,000 points.',
    ],
    aiNote: 'Classic four-ghost AI personalities with Scatter/Chase cycles.',
    soloOnly: true,
  },
  {
    id: 'suko',
    title: 'Suko',
    subtitle: '3×3 sum logic puzzle',
    players: 'Single player',
    duration: '2–12 min',
    difficultyLabel: '5 difficulties + Daily',
    image: '/src/assets/images/game_suko_card_1798322967571.jpg',
    description:
      'Place digits 1 through 9 once each across a 3×3 board to match four brass intersection circles and three coloured region sums, aided by progressive logical hints.',
    rules: [
      'Each digit 1–9 appears exactly once on the 3×3 board.',
      'Each circular clue at a corner intersection equals the sum of its four surrounding cells.',
      'The three coloured regions (▲ Blue, ● Green, ■ Orange) must match their target sums totaling 45.',
    ],
    aiNote: 'Unlimited uniquely solvable puzzles with 4-level intelligent hints.',
    soloOnly: true,
  },
  {
    id: 'spaceinvaders',
    title: 'Space Invaders',
    subtitle: 'Retro arcade shooter',
    players: 'Single player',
    duration: '3–20 min',
    difficultyLabel: '3 modes · 5 levels',
    image: '/src/assets/images/game_spaceinvaders_card_1798323283893.jpg',
    description:
      'Defend the lower perimeter against descending alien formations, destructible bunkers, bonus UFOs, weapon power-ups, and multi-phase bosses.',
    rules: [
      'Move with Left/Right arrows, A/D, mouse, or touch drag. Press Space or click/hold Fire to shoot.',
      'Choose Classic (pure retro), Arcade (power-ups, kamikaze aliens, combos & bosses every 5 waves), or Endless.',
      'Destroy bonus UFOs for 50–300 pts and clear waves before invaders breach the defense line.',
    ],
    aiNote: 'Single-player retro cabinet with separate high scores per mode.',
    soloOnly: true,
  },
  {
    id: 'galaga',
    title: 'Galaga',
    subtitle: 'Classic diving shooter',
    players: 'Single player',
    duration: '3–20 min',
    difficultyLabel: '3 modes · 5 levels',
    image: '/src/assets/images/game_galaga_card_1798323610107.jpg',
    description:
      'Blast diving alien squadrons, survive Boss Galaga tractor beams, rescue captured ships to unlock Dual Fighter firepower, and ace Challenging Stages.',
    rules: [
      'Move horizontally with Left/Right arrows, A/D, mouse, or touch drag. Hold Space, click, or tap Fire to shoot continuously.',
      'Let a Boss Galaga capture a single ship, then destroy that Boss while it dives to rescue the ship and combine into a Dual Fighter.',
      'Stages 3, 7, 11, and beyond are Challenging Stages — destroy all 40 ships for a 10,000-point perfect bonus.',
    ],
    aiNote: 'Single-player 1981-inspired cabinet with separate high scores per mode.',
    soloOnly: true,
  },
  {
    id: 'petch',
    title: 'Petch',
    subtitle: 'Ice maze action puzzle',
    players: 'Single player',
    duration: '3–20 min',
    difficultyLabel: '3 modes · 20 levels',
    image: '/src/assets/images/game_petch_card_1798323838004.jpg',
    description:
      'Guide a penguin across frozen 15×11 mazes, slide ice blocks to flatten chasing enemies for combo bonuses, shatter blocked ice, and align three diamond blocks for 5,000 points.',
    rules: [
      'Move in four directions with Arrow keys, WASD, or the mobile D-pad. Press Space (or the Push button) to slide or shatter adjacent ice blocks.',
      'Sliding blocks crush every enemy in their lane for up to a 4× combo. Align three sparkling diamond blocks horizontally or vertically for a 5,000-point bonus.',
      'Play 20 handcrafted Classic levels, power-up-packed Arcade stages with A* smart enemies, or procedurally generated Endless mazes.',
    ],
    aiNote: 'Single-player retro maze cabinet with save/continue and separate high scores per mode.',
    soloOnly: true,
  },
  {
    id: 'bookworm',
    title: 'Bookworm',
    subtitle: 'Word puzzle · 5 languages',
    players: 'Single player',
    duration: '5–25 min',
    difficultyLabel: '4 modes · 5 difficulties',
    image: '/src/assets/images/game_bookworm_card_1798324117031.jpg',
    description:
      'Link adjacent letter tiles across a 7×7 parchment grid using real LibreOffice dictionaries in English, French, Dutch, German, and Spanish. Earn gem multipliers and clear burning tiles before they hit the bottom.',
    rules: [
      'Click, drag, touch-drag, or use Arrow keys + Enter to link adjacent tiles (horizontal, vertical, or diagonal). No tile can be reused in one word.',
      'Longer words earn higher multipliers and spawn Green (1.5×), Gold (2×), Sapphire (3×), and Diamond (5×) bonus tiles.',
      'Remove red burning tiles before they reach the bottom row! Play Classic, Action, Relaxed, or deterministic Daily Challenge across EN, FR, NL, DE, and ES.',
    ],
    aiNote: 'Powered by LibreOffice Dictionaries (EN, FR, NL, DE, ES) with Trie hint engine and daily seeds.',
    soloOnly: true,
  },
  {
    id: 'blockdrop',
    title: 'Block Drop Extreme',
    subtitle: 'Falling block puzzle · 30 levels',
    players: 'Single player',
    duration: '3–30 min',
    difficultyLabel: '8 modes · 6 worlds',
    image: '/src/assets/images/game_blockdrop_card_1798325216011.jpg',
    description:
      'Stack seven jewel tetrominoes with 7-bag fairness, SRS wall kicks, Hold, Ghost Piece, T-Spins, explosive chain reactions, and a 30-level Adventure campaign across 6 elemental worlds.',
    rules: [
      'Move with Left/Right arrows (or A/D), Soft Drop with Down, Hard Drop with Space, Rotate with Up/X (CW) or Z (CCW), and Hold with C.',
      'Trigger Bombs, Mega Bombs, Line/Column Bombs, and Electric blocks to unleash multi-stage chain reactions with up to 5× multipliers.',
      'Play Classic, Marathon, Sprint (40 lines), Time Attack (180s), Relaxed/Zen (with Undo), Explosive, Survival, or the 30-level Adventure Mode with boss stages and 8 power-ups.',
    ],
    aiNote: 'Modern 7-bag + SRS engine with smart placement hints and separate high scores per mode.',
    soloOnly: true,
  },
];

export function getGameById(id: GameType): GameCatalogItem {
  return GAME_CATALOG.find((g) => g.id === id) ?? GAME_CATALOG[0];
}
