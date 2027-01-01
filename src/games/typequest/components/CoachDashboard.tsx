import { Award, CheckCircle2, Compass, Flame, Hammer, Lock, Sparkles, Swords, Target, TrendingUp } from 'lucide-react';
import { ACHIEVEMENTS } from '../data/achievements';
import { getCoachAdvice, getWeakKeys } from '../learning/adaptiveEngine';
import { computePlayerLevel } from '../learning/storage';
import type { CoachAdvice, LocalizedText, OptionalModeId, TypeQuestSave, WorldId } from '../types';

const WORLD_IDS: WorldId[] = ['letterland', 'woordenbos', 'ruimtemissie', 'pirateneiland', 'racewereld', 'drakenkasteel'];

interface CoachDashboardProps {
  save: TypeQuestSave;
  onAction: (action: CoachAdvice['action']) => void;
  onEquipCosmetic: (hex: string, title: LocalizedText | null) => void;
}

export function CoachDashboard({ save, onAction, onEquipCosmetic }: CoachDashboardProps) {
  const lang = save.language;
  const advice = getCoachAdvice(save);
  const weakKeys = getWeakKeys(save.keyStats, 8);
  const levelInfo = computePlayerLevel(save.xp);
  const overallAcc =
    save.totalCharsTyped > 0
      ? Math.round(((save.totalCharsTyped - save.totalErrors) / save.totalCharsTyped) * 1000) / 10
      : 100;
  const completedLessons = Object.values(save.lessons).filter((l) => l.completed).length;

  const dailyChecks = [
    {
      label: lang === 'nl' ? '1 les afronden' : 'Complete 1 lesson',
      done: save.dailyGoal.lessonsCompleted >= 1,
      progress: `${Math.min(1, save.dailyGoal.lessonsCompleted)}/1`,
    },
    {
      label: lang === 'nl' ? '≥ 95% nauwkeurigheid vandaag' : 'Hit ≥ 95% accuracy today',
      done: save.dailyGoal.bestAccuracyToday >= 95,
      progress: `${Math.round(save.dailyGoal.bestAccuracyToday)}%`,
    },
    {
      label: lang === 'nl' ? '1 spelwereld spelen' : 'Play 1 world challenge',
      done: save.dailyGoal.minigamesPlayed >= 1,
      progress: `${Math.min(1, save.dailyGoal.minigamesPlayed)}/1`,
    },
  ];

  const toneBorder =
    advice.tone === 'warning'
      ? 'border-amber-500/50 bg-[#1B1810]'
      : advice.tone === 'challenge'
        ? 'border-sky-500/50 bg-[#101924]'
        : advice.tone === 'celebrate'
          ? 'border-emerald-500/50 bg-[#0F1E1A]'
          : 'border-[#263547] bg-[#131B24]';

  return (
    <div className="space-y-6">
      {/* AI Coach recommendation */}
      <section className={`rounded-xl border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${toneBorder}`}>
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs font-medium text-slate-400">
            {lang === 'nl' ? 'Persoonlijke AI-Typecoach' : 'Personal AI Typing Coach'}
          </div>
          <h2 className="text-xl font-semibold text-white">{advice.headline}</h2>
          <p className="text-sm text-slate-300 leading-relaxed">{advice.detail}</p>
        </div>
        <button
          type="button"
          onClick={() => onAction(advice.action)}
          className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer whitespace-nowrap shrink-0"
        >
          {advice.actionLabel}
        </button>
      </section>

      {/* Core KPI row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#131B24] border border-[#233040] rounded-xl p-4">
          <div className="text-xs text-slate-400">{lang === 'nl' ? 'Niveau & XP' : 'Level & XP'}</div>
          <div className="text-2xl font-mono font-semibold text-white tabular-nums mt-1">
            Lvl {levelInfo.level}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {levelInfo.currentXp} / {levelInfo.nextLevelXp} XP
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-[#0B1117] overflow-hidden">
            <div
              className="h-full bg-emerald-500 origin-left"
              style={{ transform: `scaleX(${levelInfo.progressPct / 100})` }}
            />
          </div>
        </div>

        <div className="bg-[#131B24] border border-[#233040] rounded-xl p-4">
          <div className="text-xs text-slate-400">{lang === 'nl' ? 'Gem. nauwkeurigheid' : 'Avg accuracy'}</div>
          <div className={`text-2xl font-mono font-semibold tabular-nums mt-1 ${overallAcc >= 95 ? 'text-emerald-400' : 'text-amber-300'}`}>
            {overallAcc.toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {save.totalCharsTyped.toLocaleString()} {lang === 'nl' ? 'aanslagen' : 'chars'}
          </div>
        </div>

        <div className="bg-[#131B24] border border-[#233040] rounded-xl p-4">
          <div className="text-xs text-slate-400">{lang === 'nl' ? 'Topsnelheid' : 'Best speed'}</div>
          <div className="text-2xl font-mono font-semibold text-white tabular-nums mt-1">
            {save.bestWpm} <span className="text-xs font-normal text-slate-400">WPM</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {completedLessons}/30 {lang === 'nl' ? 'lessen' : 'lessons'}
          </div>
        </div>

        <div className="bg-[#131B24] border border-[#233040] rounded-xl p-4">
          <div className="text-xs text-slate-400">{lang === 'nl' ? 'Oefenreeks' : 'Daily streak'}</div>
          <div className="inline-flex items-center gap-1.5 text-2xl font-mono font-semibold text-amber-300 tabular-nums mt-1">
            <Flame className="w-5 h-5" />
            {save.streakDays} {lang === 'nl' ? 'dg' : 'd'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {lang === 'nl' ? 'Doel: 7 dagen badge' : 'Goal: 7-day badge'}
          </div>
        </div>
      </section>

      {/* Daily Goals + Weak Keys split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-[#131B24] border border-[#233040] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-white font-semibold">
            <Target className="w-4 h-4 text-emerald-400" />
            <h3>{lang === 'nl' ? 'Dagdoelen' : 'Daily goals'}</h3>
          </div>
          <div className="divide-y divide-[#1E2A38]">
            {dailyChecks.map((item) => (
              <div key={item.label} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${item.done ? 'text-emerald-400' : 'text-slate-600'}`}
                  />
                  <span className={item.done ? 'text-white' : 'text-slate-300'}>{item.label}</span>
                </div>
                <span className={`font-mono text-xs tabular-nums ${item.done ? 'text-emerald-400' : 'text-slate-400'}`}>
                  {item.progress}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[#131B24] border border-[#233040] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white font-semibold">
              <TrendingUp className="w-4 h-4 text-sky-400" />
              <h3>{lang === 'nl' ? 'Zwakste toetsen (adaptief)' : 'Weakest keys (adaptive)'}</h3>
            </div>
            <button
              type="button"
              onClick={() => onAction({ type: 'adaptive' })}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer whitespace-nowrap"
            >
              {lang === 'nl' ? 'Direct trainen →' : 'Drill now →'}
            </button>
          </div>
          {weakKeys.length === 0 ? (
            <p className="text-sm text-slate-400 py-4">
              {lang === 'nl'
                ? 'Nog geen probleemletters gedetecteerd. Voltooi een paar lessen zodat de coach patronen kan herkennen.'
                : 'No trouble keys spotted yet. Complete a few lessons so your coach can track patterns.'}
            </p>
          ) : (
            <div className="divide-y divide-[#1E2A38]">
              {weakKeys.map((wk) => (
                <div key={wk.key} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-md bg-[#0B1117] border border-[#2C3A4C] font-mono font-bold text-white flex items-center justify-center">
                      {wk.key.toUpperCase()}
                    </span>
                    <div className="text-xs text-slate-300">
                      <div>
                        {Math.round(wk.errorRate * 100)}% {lang === 'nl' ? 'fouten' : 'error'} · {Math.round(wk.avgTimeMs)} ms
                      </div>
                      {wk.topConfusion && (
                        <div className="text-slate-500">
                          {lang === 'nl'
                            ? `Vaak verward met '${wk.topConfusion.toUpperCase()}'`
                            : `Often hit '${wk.topConfusion.toUpperCase()}' instead`}
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {wk.attempts}×
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Daily Boss & Weekly Expedition */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-[#131B24] border border-[#233040] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-white font-semibold">
                <Swords className="w-4 h-4 text-rose-400" />
                <h3>{lang === 'nl' ? 'Dagelijkse boss' : 'Daily boss'}</h3>
              </div>
              {save.dailyBoss.completed && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {lang === 'nl' ? 'Verslagen' : 'Cleared'}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-300">
              {lang === 'nl'
                ? 'Een korte, persoonlijke uitdaging met jouw zwakste toetsen. Doel: ≥ 92% nauwkeurigheid.'
                : 'A short personal challenge focused on your weakest keys. Goal: ≥ 92% accuracy.'}
            </p>
            {save.dailyBoss.bestAccuracy > 0 && (
              <div className="text-xs font-mono text-slate-400 tabular-nums">
                {lang === 'nl' ? 'Beste vandaag' : 'Best today'}: {save.dailyBoss.bestAccuracy.toFixed(1)}%
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onAction({ type: 'dailyBoss' })}
            className="w-full py-2.5 rounded-lg bg-rose-500/90 hover:bg-rose-400 text-slate-950 font-semibold text-sm cursor-pointer transition-colors"
          >
            {save.dailyBoss.completed
              ? lang === 'nl' ? 'Opnieuw uitdagen' : 'Challenge again'
              : lang === 'nl' ? 'Start dagelijkse boss' : 'Start daily boss'}
          </button>
        </section>

        <section className="bg-[#131B24] border border-[#233040] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white font-semibold">
              <Compass className="w-4 h-4 text-cyan-400" />
              <h3>{lang === 'nl' ? 'Weekexpeditie' : 'Weekly expedition'}</h3>
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {save.weeklyExpedition.items.filter((i) => i.done).length} / {save.weeklyExpedition.items.length}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            {lang === 'nl'
              ? 'Vijf korte opdrachten verspreid over de werelden. Gemiste dagen blokkeren niets.'
              : 'Five short challenges across the worlds. Missed days never lock you out.'}
          </p>
          <div className="divide-y divide-[#1E2A38]">
            {save.weeklyExpedition.items.map((item) => {
              const handleItemClick = () => {
                if (WORLD_IDS.includes(item.target as WorldId)) {
                  onAction({ type: 'world', worldId: item.target as WorldId });
                } else {
                  onAction({ type: 'optional', modeId: item.target as OptionalModeId });
                }
              };
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={handleItemClick}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left text-sm hover:text-white cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${item.done ? 'text-emerald-400' : 'text-slate-600 group-hover:text-cyan-400'}`}
                    />
                    <span className={item.done ? 'text-slate-400 line-through' : 'text-slate-200 group-hover:text-white'}>
                      {item.label[lang]}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-cyan-400">
                    {item.done ? (lang === 'nl' ? 'Klaar' : 'Done') : (lang === 'nl' ? 'Spelen →' : 'Play →')}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Forged Gear & Secret Rooms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-[#131B24] border border-[#233040] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white font-semibold">
              <Hammer className="w-4 h-4 text-orange-400" />
              <h3>{lang === 'nl' ? 'Gesmede uitrusting' : 'Forged gear'}</h3>
            </div>
            <button
              type="button"
              onClick={() => onAction({ type: 'optional', modeId: 'comboforge' })}
              className="text-xs font-medium text-orange-400 hover:text-orange-300 cursor-pointer whitespace-nowrap"
            >
              {lang === 'nl' ? 'Naar Combo Forge →' : 'Open Combo Forge →'}
            </button>
          </div>
          {save.forgedGear.length === 0 ? (
            <p className="text-sm text-slate-400 py-3">
              {lang === 'nl'
                ? 'Smeed cosmetische wapens in Combo Forge. Nauwkeurigheid bepaalt de kwaliteit.'
                : 'Forge cosmetic gear in Combo Forge. Accuracy determines quality.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {save.forgedGear.slice(0, 6).map((gear) => {
                const isEquipped = save.activeCosmeticHex === gear.effectHex && save.activeTitle?.nl === gear.name.nl;
                return (
                  <button
                    key={gear.id}
                    type="button"
                    onClick={() => onEquipCosmetic(gear.effectHex, gear.name)}
                    className={`text-left rounded-lg border p-3 cursor-pointer transition-colors ${
                      isEquipped
                        ? 'bg-[#0F1E1A] border-emerald-400'
                        : 'bg-[#0F151D] border-[#1F2B39] hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{gear.name[lang]}</span>
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: gear.effectHex }} />
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 capitalize">
                      {gear.quality} · {gear.accuracy.toFixed(0)}%
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-[#131B24] border border-[#233040] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-white font-semibold">
            <Sparkles className="w-4 h-4 text-amber-300" />
            <h3>{lang === 'nl' ? 'Geheime kamers & titels' : 'Secret rooms & titles'}</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {save.secretRooms.map((room) => {
              const isEquipped =
                room.unlocked &&
                save.activeCosmeticHex === room.cosmeticHex &&
                save.activeTitle?.nl === room.cosmeticTitle.nl;
              return (
                <button
                  key={room.id}
                  type="button"
                  disabled={!room.unlocked}
                  onClick={() => onEquipCosmetic(room.cosmeticHex, room.cosmeticTitle)}
                  className={`text-left rounded-lg border p-3 transition-colors ${
                    !room.unlocked
                      ? 'bg-[#0D131A] border-[#1B2531] opacity-55 cursor-not-allowed'
                      : isEquipped
                        ? 'bg-[#0F1E1A] border-emerald-400 cursor-pointer'
                        : 'bg-[#0F151D] border-[#263547] hover:border-slate-400 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-white truncate">{room.title[lang]}</span>
                    {room.unlocked ? (
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: room.cosmeticHex }} />
                    ) : (
                      <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {room.unlocked
                      ? isEquipped
                        ? lang === 'nl' ? 'Actief' : 'Active'
                        : room.cosmeticTitle[lang]
                      : lang === 'nl' ? 'Vergrendeld' : 'Locked'}
                  </div>
                </button>
              );
            })}
          </div>
          {save.activeTitle && (
            <div className="text-xs text-slate-400 pt-1">
              {lang === 'nl' ? 'Actieve titel:' : 'Active title:'}{' '}
              <span className="font-semibold" style={{ color: save.activeCosmeticHex }}>
                {save.activeTitle[lang]}
              </span>
            </div>
          )}
        </section>
      </div>

      {/* Achievements & Medals */}
      <section className="bg-[#131B24] border border-[#233040] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-white font-semibold">
            <Award className="w-4 h-4 text-amber-400" />
            <h3>{lang === 'nl' ? 'Medailles & prestaties' : 'Medals & achievements'}</h3>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {save.achievements.length} / {ACHIEVEMENTS.length}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = save.achievements.includes(ach.id);
            return (
              <div
                key={ach.id}
                className={`rounded-lg border p-3.5 transition-colors ${
                  unlocked
                    ? 'bg-[#0F1E1A] border-emerald-500/40'
                    : 'bg-[#0F151D] border-[#1F2B39] opacity-65'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-sm font-semibold ${unlocked ? 'text-white' : 'text-slate-300'}`}>
                    {ach.title[lang]}
                  </span>
                  <span className={`text-[11px] font-mono ${unlocked ? 'text-amber-300' : 'text-slate-500'}`}>
                    {ach.rewardLabel[lang]}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">{ach.description[lang]}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent sessions table */}
      {save.recentSessions.length > 0 && (
        <section className="bg-[#131B24] border border-[#233040] rounded-xl p-5 space-y-3">
          <h3 className="text-white font-semibold">
            {lang === 'nl' ? 'Recente sessies' : 'Recent sessions'}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-xs text-slate-400 border-b border-[#233040]">
                  <th className="py-2 pr-4 font-medium">{lang === 'nl' ? 'Onderdeel' : 'Session'}</th>
                  <th className="py-2 px-3 font-medium text-right">{lang === 'nl' ? 'Nauwkeurigheid' : 'Accuracy'}</th>
                  <th className="py-2 px-3 font-medium text-right">WPM</th>
                  <th className="py-2 pl-3 font-medium text-right">{lang === 'nl' ? 'Resultaat' : 'Result'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2A38] tabular-nums">
                {save.recentSessions.slice(0, 8).map((s, idx) => (
                  <tr key={`${s.timestamp}-${idx}`}>
                    <td className="py-2.5 pr-4 text-slate-200">{s.label}</td>
                    <td className={`py-2.5 px-3 text-right font-mono ${s.accuracy >= 95 ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {s.accuracy.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-white">{s.wpm}</td>
                    <td className="py-2.5 pl-3 text-right text-xs text-slate-400">
                      {s.score !== undefined
                        ? `${s.score.toLocaleString()} pts`
                        : s.passed
                          ? lang === 'nl'
                            ? 'Behaald'
                            : 'Passed'
                          : lang === 'nl'
                            ? 'Opnieuw'
                            : 'Retry'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
