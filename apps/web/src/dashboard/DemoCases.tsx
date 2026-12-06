import { useId, useState } from 'react';
import { DEMO_CASES } from './demoCaseData';
import { format, useI18n } from '../i18n/useI18n';
import './demoCases.css';

/**
 * A clearly labelled synthetic demonstration gallery, not real user records.
 * Controls, labels and fixed statuses follow the selected language; the
 * fictional fixture text stays English and is tagged lang="en".
 */
export default function DemoCases(): JSX.Element {
  const [selectedId, setSelectedId] = useState(DEMO_CASES[0]!.id);
  const [resetCount, setResetCount] = useState(0);
  const headingId = useId();
  const detailId = useId();
  const copy = useI18n().t.demoCases;
  const selected = DEMO_CASES.find((item) => item.id === selectedId) ?? DEMO_CASES[0]!;

  return (
    <section className="demo-cases" aria-labelledby={headingId}>
      <div className="demo-cases-heading">
        <div>
          <p className="dash-eyebrow">{copy.eyebrow}</p>
          <h2 id={headingId}>{copy.heading}</h2>
          <p>{copy.intro}</p>
        </div>
        <button
          type="button"
          className="dash-button demo-reset"
          onClick={() => {
            setSelectedId(DEMO_CASES[0]!.id);
            setResetCount((count) => count + 1);
          }}
        >
          {copy.reset}
        </button>
      </div>

      <div className="demo-case-grid" role="list" aria-label={copy.listLabel}>
        {DEMO_CASES.map((item) => (
          <div className="demo-case-item" role="listitem" key={item.id}>
            <button
              type="button"
              className={`demo-case-card${item.id === selected.id ? ' is-selected' : ''}`}
              aria-pressed={item.id === selected.id}
              aria-controls={detailId}
              onClick={() => setSelectedId(item.id)}
            >
              <span className="demo-case-person" lang="en">
                {item.person}
              </span>
              <span className="demo-case-situation" lang="en">
                {item.situation}
              </span>
              <strong lang="en">{item.title}</strong>
              <span className="demo-case-meta">
                <span>{format(copy.documentCount, { count: item.documents.length })}</span>
                <span>{format(copy.progress, { percent: item.progress })}</span>
              </span>
              <span className={`demo-status demo-status-${item.status.toLowerCase().replaceAll(' ', '-')}`}>
                {copy.status[item.status]}
              </span>
            </button>
          </div>
        ))}
      </div>

      <div className="demo-detail" id={detailId} role="region" aria-label={format(copy.detailLabel, { person: selected.person })}>
        <div className="demo-detail-head">
          <div>
            <p className="demo-detail-kicker" lang="en">
              {selected.person} &middot; {selected.situation}
            </p>
            <h3 lang="en">{selected.title}</h3>
            <p lang="en">{selected.nextStep}</p>
          </div>
          <span className="manual-badge">{copy.recordBadge}</span>
        </div>

        <div className="demo-detail-grid">
          <section aria-labelledby={`${detailId}-documents`}>
            <h4 id={`${detailId}-documents`}>{copy.documentsHeading}</h4>
            <ul className="demo-doc-list">
              {selected.documents.map((document) => (
                <li key={document.name}>
                  <span className="demo-doc-kind">{copy.kinds[document.kind]}</span>
                  <span lang="en">{document.name}</span>
                  <span className="demo-doc-state">{copy.documentStates[document.state]}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby={`${detailId}-tasks`}>
            <h4 id={`${detailId}-tasks`}>{copy.tasksHeading}</h4>
            <ul className="demo-task-list">
              {selected.tasks.map((task) => (
                <li key={task.label}>
                  <span aria-hidden="true">{task.done ? '\u2713' : '\u25cb'}</span>
                  <span lang="en">{task.label}</span>
                  <span className="visually-hidden">{task.done ? copy.completed : copy.notCompleted}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby={`${detailId}-resources`}>
            <h4 id={`${detailId}-resources`}>{copy.resourcesHeading}</h4>
            <ul className="demo-resource-list">
              {selected.resources.map((resource) => (
                <li key={resource} lang="en">
                  {resource}
                </li>
              ))}
            </ul>
            <p className="demo-activity" lang="en">
              {selected.activity}
            </p>
          </section>
        </div>
        {resetCount > 0 ? (
          <p className="demo-reset-note" role="status">
            {copy.resetNote}
          </p>
        ) : null}
      </div>
    </section>
  );
}
