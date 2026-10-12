import { useMemo, useState } from 'react';
import {
  CONVERSION_FACTORS,
  DEFAULT_ENABLED_IDS,
  SYSTEM_LABELS,
} from '../data/conversionFactors.js';
import { QUANTITIES, unitLabel } from '../data/units.js';
import { PRESET_PROBLEMS, minSteps, problemPrompt } from '../data/problems.js';
import { describeFactor, findPath } from '../lib/engine.js';

const TIER_LABELS = { 1: 'One step', 2: 'Two steps', 3: 'Multi-step' };

/**
 * Instructor setup: pick exactly which conversion factors students may use,
 * and choose or generate the problem. Everything here is persisted by App.
 */
export default function InstructorPanel({
  open,
  onClose,
  enabledIds,
  setEnabledIds,
  options,
  setOptions,
  problem,
  onSelectProblem,
  onGenerate,
}) {
  const [tab, setTab] = useState('factors');
  const enabled = useMemo(() => new Set(enabledIds), [enabledIds]);

  const toggle = (id) => {
    const next = new Set(enabled);
    next.has(id) ? next.delete(id) : next.add(id);
    setEnabledIds([...next]);
  };

  const setMany = (ids, on) => {
    const next = new Set(enabled);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    setEnabledIds([...next]);
  };

  const byQuantity = Object.values(QUANTITIES).map((q) => ({
    quantity: q,
    factors: CONVERSION_FACTORS.filter((f) => f.quantity === q.id),
  }));

  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Instructor setup"
      >
        <header className="drawer-head">
          <h2>Instructor setup</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>

        <div className="tabs">
          {[
            ['factors', `Factor library (${enabled.size}/${CONVERSION_FACTORS.length})`],
            ['problems', 'Problem'],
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
          {tab === 'factors' && (
            <>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn tiny"
                  onClick={() => setEnabledIds(DEFAULT_ENABLED_IDS)}
                >
                  Starter set
                </button>
                <button
                  type="button"
                  className="btn tiny"
                  onClick={() => setEnabledIds(CONVERSION_FACTORS.map((f) => f.id))}
                >
                  Everything
                </button>
                <button type="button" className="btn tiny" onClick={() => setEnabledIds([])}>
                  Clear all
                </button>
              </div>

              {byQuantity.map(({ quantity, factors }) => {
                const ids = factors.map((f) => f.id);
                const on = ids.filter((id) => enabled.has(id)).length;
                return (
                  <section className="lib-group" key={quantity.id}>
                    <header className="lib-head">
                      <h3>
                        {quantity.label} <span className="count">{on}/{ids.length}</span>
                      </h3>
                      <span className="row-actions">
                        <button
                          type="button"
                          className="btn tiny"
                          onClick={() => setMany(ids, true)}
                        >
                          All
                        </button>
                        <button
                          type="button"
                          className="btn tiny"
                          onClick={() => setMany(ids, false)}
                        >
                          None
                        </button>
                      </span>
                    </header>
                    {['metric', 'imperial', 'bridge'].map((system) => {
                      const list = factors.filter((f) => f.system === system);
                      if (!list.length) return null;
                      return (
                        <div key={system}>
                          <h4 className={`group-label sys-${system}`}>
                            {SYSTEM_LABELS[system]}
                          </h4>
                          <ul className="lib-list">
                            {list.map((f) => (
                              <li key={f.id}>
                                <label className="check">
                                  <input
                                    type="checkbox"
                                    checked={enabled.has(f.id)}
                                    onChange={() => toggle(f.id)}
                                  />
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

          {tab === 'problems' && (
            <>
              <section className="lib-group">
                <h3>What “New problem” gives you</h3>
                <div className="seg">
                  {[
                    ['presets', 'Written questions'],
                    ['mixed', 'Both'],
                    ['generated', 'Generated'],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`seg-btn${(options.source ?? 'mixed') === id ? ' active' : ''}`}
                      onClick={() => setOptions({ ...options, source: id })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="hint-text">
                  The {PRESET_PROBLEMS.length} written questions are dealt as a shuffled deck,
                  so a class works through every one before any repeats. Generated questions
                  are endless: random units from the factors you have switched on, random
                  numbers, and a stem drawn from a small set for that kind of measurement.
                </p>

                <h4>Length of generated questions</h4>
                <div className="seg">
                  {[
                    [0, 'Any'],
                    [1, TIER_LABELS[1]],
                    [2, TIER_LABELS[2]],
                    [3, TIER_LABELS[3]],
                  ].map(([n, label]) => (
                    <button
                      key={n}
                      type="button"
                      className={`seg-btn${(options.genSteps ?? 0) === n ? ' active' : ''}`}
                      onClick={() => setOptions({ ...options, genSteps: n })}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="row-actions" style={{ marginTop: 10 }}>
                  <button type="button" className="btn tiny" onClick={() => onGenerate(options.genSteps ?? 0)}>
                    Generate one now
                  </button>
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
                          <button
                            type="button"
                            className={`problem-btn${p.id === problem.id ? ' active' : ''}`}
                            onClick={() => onSelectProblem(p)}
                          >
                            <span>{problemPrompt(p)}</span>
                            <span className="steps-badge">
                              {minSteps(p, enabledIds)} step
                              {minSteps(p, enabledIds) === 1 ? '' : 's'}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}

              <p className="hint-text">
                Problems whose solution path is not available in the current factor set are
                hidden.
              </p>
            </>
          )}

          {tab === 'options' && (
            <section className="lib-group">
              <label className="check">
                <input
                  type="checkbox"
                  checked={options.showCancellation}
                  onChange={(e) =>
                    setOptions({ ...options, showCancellation: e.target.checked })
                  }
                />
                <span className="check-text">
                  Strike through units as they cancel
                  <em className="sub">Visual scaffold; never shows the numeric answer.</em>
                </span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={options.liveFeedback}
                  onChange={(e) => setOptions({ ...options, liveFeedback: e.target.checked })}
                />
                <span className="check-text">
                  Warn about mismatched factors while building
                  <em className="sub">
                    Off by default: feedback waits until the student checks an answer.
                    Turn on for guided practice.
                  </em>
                </span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={options.showStepCount}
                  onChange={(e) => setOptions({ ...options, showStepCount: e.target.checked })}
                />
                <span className="check-text">
                  Tell students how many conversions the problem needs
                </span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={options.showDistractors}
                  onChange={(e) =>
                    setOptions({ ...options, showDistractors: e.target.checked })
                  }
                />
                <span className="check-text">
                  Include distractor values in the value bank
                  <em className="sub">
                    Off: only the correct given value ({problem.start.value}{' '}
                    {unitLabel(problem.start.unit)}) is offered.
                  </em>
                </span>
              </label>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
