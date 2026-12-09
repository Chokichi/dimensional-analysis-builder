import { useMemo, useState } from 'react';
import {
  CONVERSION_FACTORS,
  DEFAULT_ENABLED_IDS,
  SYSTEM_LABELS,
} from '../data/conversionFactors.js';
import { QUANTITIES } from '../data/units.js';
import { PRESET_PROBLEMS, minSteps, problemPrompt } from '../data/problems.js';
import {
  REACTIONS,
  DEFAULT_REACTION_IDS,
  CATEGORIES,
  equationLabel,
} from '../data/reactions.js';
import { describeFactor, findPath } from '../lib/engine.js';
import { STOICH_KINDS, SOLUTION_KINDS, AQUEOUS_CATEGORIES } from '../data/stoichProblems.js';

const TIER_LABELS = { 1: 'One step', 2: 'Two steps', 3: 'Multi-step' };

function Seg({ value, options, onChange }) {
  return (
    <div className="seg">
      {options.map(([id, label]) => (
        <button
          key={String(id)}
          type="button"
          className={`seg-btn${value === id ? ' active' : ''}`}
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Instructor setup. The library tab follows the mode on screen: conversion
 * factors for unit conversion, balanced equations for stoichiometry.
 */
export default function InstructorPanel({
  open,
  onClose,
  mode,
  enabledIds,
  setEnabledIds,
  reactionIds,
  setReactionIds,
  options,
  setOptions,
  onSelectProblem,
  onGenerate,
}) {
  const [tab, setTab] = useState('library');
  const enabled = useMemo(() => new Set(enabledIds), [enabledIds]);
  const reactionsOn = useMemo(() => new Set(reactionIds), [reactionIds]);
  const stoich = mode === 'stoich';

  const toggle = (id) => {
    const next = new Set(enabled);
    next.has(id) ? next.delete(id) : next.add(id);
    setEnabledIds([...next]);
  };
  const toggleReaction = (id) => {
    const next = new Set(reactionsOn);
    next.has(id) ? next.delete(id) : next.add(id);
    setReactionIds([...next]);
  };
  const setMany = (ids, on) => {
    const next = new Set(enabled);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    setEnabledIds([...next]);
  };

  if (!open) return null;

  const libraryCount = stoich
    ? `${reactionsOn.size}/${REACTIONS.length}`
    : `${enabled.size}/${CONVERSION_FACTORS.length}`;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Instructor setup">
        <header className="drawer-head">
          <h2>Instructor setup</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="tabs">
          {[
            ['library', stoich ? `Reactions (${libraryCount})` : `Factor library (${libraryCount})`],
            ['problems', 'Problems'],
            ['options', 'Options'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`tab${tab === id ? ' active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="drawer-body">
          {/* ------------------------------ library ------------------------------ */}
          {tab === 'library' && stoich && (
            <>
              <p className="hint-text">
                Only the reactions you switch on are used to build questions. Every equation
                here is checked to balance.
              </p>
              <div className="row-actions">
                <button type="button" className="btn tiny" onClick={() => setReactionIds(DEFAULT_REACTION_IDS)}>Starter set</button>
                <button type="button" className="btn tiny" onClick={() => setReactionIds(REACTIONS.map((r) => r.id))}>Everything</button>
                <button type="button" className="btn tiny" onClick={() => setReactionIds([])}>Clear all</button>
              </div>
              {CATEGORIES.map((category) => {
                const list = REACTIONS.filter((r) => r.category === category);
                if (!list.length) return null;
                const on = list.filter((r) => reactionsOn.has(r.id)).length;
                return (
                  <section className="lib-group" key={category}>
                    <header className="lib-head">
                      <h3 style={{ textTransform: 'capitalize' }}>
                        {category} <span className="count">{on}/{list.length}</span>
                      </h3>
                    </header>
                    <ul className="lib-list">
                      {list.map((r) => (
                        <li key={r.id}>
                          <label className="check">
                            <input type="checkbox" checked={reactionsOn.has(r.id)} onChange={() => toggleReaction(r.id)} />
                            <span className="check-text">
                              {equationLabel(r)}
                              <em className="sub">{r.name}</em>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </>
          )}

          {tab === 'library' && !stoich && (
            <>
              <div className="row-actions">
                <button type="button" className="btn tiny" onClick={() => setEnabledIds(DEFAULT_ENABLED_IDS)}>Starter set</button>
                <button type="button" className="btn tiny" onClick={() => setEnabledIds(CONVERSION_FACTORS.map((f) => f.id))}>Everything</button>
                <button type="button" className="btn tiny" onClick={() => setEnabledIds([])}>Clear all</button>
              </div>
              {Object.values(QUANTITIES).map((quantity) => {
                const factors = CONVERSION_FACTORS.filter((f) => f.quantity === quantity.id);
                const ids = factors.map((f) => f.id);
                const on = ids.filter((id) => enabled.has(id)).length;
                return (
                  <section className="lib-group" key={quantity.id}>
                    <header className="lib-head">
                      <h3>{quantity.label} <span className="count">{on}/{ids.length}</span></h3>
                      <span className="row-actions">
                        <button type="button" className="btn tiny" onClick={() => setMany(ids, true)}>All</button>
                        <button type="button" className="btn tiny" onClick={() => setMany(ids, false)}>None</button>
                      </span>
                    </header>
                    {['metric', 'imperial', 'bridge'].map((system) => {
                      const list = factors.filter((f) => f.system === system);
                      if (!list.length) return null;
                      return (
                        <div key={system}>
                          <h4 className={`group-label sys-${system}`}>{SYSTEM_LABELS[system]}</h4>
                          <ul className="lib-list">
                            {list.map((f) => (
                              <li key={f.id}>
                                <label className="check">
                                  <input type="checkbox" checked={enabled.has(f.id)} onChange={() => toggle(f.id)} />
                                  <span className="check-text">
                                    {describeFactor(f)}
                                    {!f.exact && <em className="approx" title="rounded value">≈</em>}
                                  </span>
                                </label>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </section>
                );
              })}
            </>
          )}

          {/* ----------------------------- problems ------------------------------ */}
          {tab === 'problems' && stoich && (() => {
            const kinds = options.stoichKinds ?? ['basic'];
            const toggleKind = (id) => {
              const next = kinds.includes(id) ? kinds.filter((k) => k !== id) : [...kinds, id];
              setOptions({ ...options, stoichKinds: next });
            };
            const wantsSolutions = kinds.some((k) => SOLUTION_KINDS.includes(k));
            const hasAqueous = REACTIONS.some(
              (r) => reactionsOn.has(r.id) && AQUEOUS_CATEGORIES.includes(r.category)
            );
            return (
              <section className="lib-group">
                <h3>Question types</h3>
                <p className="hint-text">
                  New problem picks at random from the types ticked here. Every one is generated
                  fresh from the reactions you have enabled, so the supply is endless.
                </p>
                <ul className="lib-list">
                  {STOICH_KINDS.map((k) => (
                    <li key={k.id}>
                      <label className="check">
                        <input type="checkbox" checked={kinds.includes(k.id)} onChange={() => toggleKind(k.id)} />
                        <span className="check-text">
                          {k.label}
                          <em className="sub">{k.note}</em>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                <p className="hint-text">
                  Level 2, where students build the stoichiometry map and every factor
                  themselves, draws from the ticked types it supports so far: grams to grams, find
                  a molarity, find a volume, and gases. Limiting reactant stays at level 1 for
                  now, and gases are level 2 only — PV = nRT does not fit in a conversion table.
                  If nothing it supports is ticked, a level uses grams to grams.
                </p>
                {kinds.length === 0 && (
                  <p className="hint-text">Nothing is ticked, so New problem falls back to grams to grams.</p>
                )}
                {wantsSolutions && !hasAqueous && (
                  <p className="hint-text">
                    Solution questions need a neutralisation or double-replacement reaction, and none
                    is switched on — enable one under Reactions, or these types will fall back to
                    grams to grams.
                  </p>
                )}
                <div className="row-actions">
                  <button type="button" className="btn tiny" onClick={() => onGenerate()}>Generate one now</button>
                </div>
              </section>
            );
          })()}

          {tab === 'problems' && !stoich && (
            <>
              <section className="lib-group">
                <h3>What “New problem” gives you</h3>
                <Seg
                  value={options.source ?? 'mixed'}
                  options={[['presets', 'Written questions'], ['mixed', 'Both'], ['generated', 'Generated']]}
                  onChange={(v) => setOptions({ ...options, source: v })}
                />
                <p className="hint-text">
                  The {PRESET_PROBLEMS.length} written questions are dealt as a shuffled deck, so a
                  class works through every one before any repeats. Generated questions are endless:
                  random units from the factors you have switched on, random numbers, and a stem
                  drawn from a small set for that kind of measurement.
                </p>
                <h4>Length of generated questions</h4>
                <Seg
                  value={options.genSteps ?? 0}
                  options={[[0, 'Any'], [1, TIER_LABELS[1]], [2, TIER_LABELS[2]], [3, TIER_LABELS[3]]]}
                  onChange={(v) => setOptions({ ...options, genSteps: v })}
                />
                <div className="row-actions" style={{ marginTop: 10 }}>
                  <button type="button" className="btn tiny" onClick={() => onGenerate(options.genSteps ?? 0)}>Generate one now</button>
                </div>
              </section>

              {[1, 2, 3].map((tier) => {
                const list = PRESET_PROBLEMS.filter(
                  (p) => p.tier === tier && findPath(p.start.unit, p.target, enabledIds)
                );
                if (!list.length) return null;
                return (
                  <section className="lib-group" key={tier}>
                    <h3>{TIER_LABELS[tier]}</h3>
                    <ul className="problem-list">
                      {list.map((p) => (
                        <li key={p.id}>
                          <button type="button" className="problem-btn" onClick={() => onSelectProblem(p)}>
                            <span>{problemPrompt(p)}</span>
                            <span className="steps-badge">
                              {minSteps(p, enabledIds)} step{minSteps(p, enabledIds) === 1 ? '' : 's'}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </>
          )}

          {/* ------------------------------ options ------------------------------ */}
          {tab === 'options' && (
            <section className="lib-group">
              <label className="check">
                <input type="checkbox" checked={options.showCancellation}
                  onChange={(e) => setOptions({ ...options, showCancellation: e.target.checked })} />
                <span className="check-text">
                  Strike through units as they cancel
                  <em className="sub">Visual scaffold; never shows the numeric answer.</em>
                </span>
              </label>
              <label className="check">
                <input type="checkbox" checked={options.liveFeedback}
                  onChange={(e) => setOptions({ ...options, liveFeedback: e.target.checked })} />
                <span className="check-text">
                  Warn about mismatched factors while building
                  <em className="sub">
                    Off by default: feedback waits until the student checks an answer. Turn on for
                    guided practice.
                  </em>
                </span>
              </label>
              <label className="check">
                <input type="checkbox" checked={options.showStepCount}
                  onChange={(e) => setOptions({ ...options, showStepCount: e.target.checked })} />
                <span className="check-text">Tell students how many conversions the problem needs</span>
              </label>
              <label className="check">
                <input type="checkbox" checked={options.showDistractors}
                  onChange={(e) => setOptions({ ...options, showDistractors: e.target.checked })} />
                <span className="check-text">
                  Include distractor values in the value bank
                  <em className="sub">Off: only the correct given amount is offered.</em>
                </span>
              </label>
              {stoich && (
                <>
                  <h4>Suggest less help after</h4>
                  <Seg
                    value={options.fadeAfter ?? 3}
                    options={[[0, 'Never'], [2, '2 in a row'], [3, '3 in a row'], [5, '5 in a row']]}
                    onChange={(v) => setOptions({ ...options, fadeAfter: v })}
                  />
                  <p className="hint-text">
                    After this many questions solved with no wrong check, a student is invited to
                    move up a help level (factors given → build the map). It is a suggestion; they
                    can say not yet, and switch levels themselves at any time.
                  </p>
                </>
              )}
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
