import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { errorMessage, errorShort } from '../i18n.js';
import { MAX_STOP_NAME } from '../hooks/useStopNames.js';

const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

// Past this, the minute counts on screen are old enough to be wrong: two polls
// (15 s apart) have failed or not been made.
const STALE_MS = 45_000;

/** Re-renders every few seconds, for text that ages ("12 s ago"). */
function useTicking(ms = 5000) {
  const [, force] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => force((n) => n + 1), ms);
    return () => clearInterval(timer);
  }, [ms]);
}

// Seconds, then minutes: "1834 s ago" was the display after a long stall.
function ageLabel(receivedAt, t) {
  const seconds = Math.max(0, Math.round((Date.now() - receivedAt) / 1000));
  if (seconds < 5) return t('justNow');
  if (seconds < 60) return t('secondsAgo', { n: seconds });
  return t('minutesAgo', { n: Math.floor(seconds / 60) });
}

/** Timed from when this device received the answer, not the server's clock. */
function Ago({ receivedAt, t }) {
  useTicking();
  if (!receivedAt) return null;
  return (
    <span className="ago">
      {t('updated')} {ageLabel(receivedAt, t)}
    </span>
  );
}

// A timetabled departure's day, when it is not today: "tomorrow", then weekdays.
// Greek time, like the times themselves.
function dayLabel(departure, lang, t) {
  if (departure.daysAhead >= 2) {
    return new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'Europe/Athens' }).format(
      departure.departsAt,
    );
  }
  return departure.tomorrow ? t('tomorrow') : null;
}

function LineBadge({ line }) {
  return (
    <span
      className="line-badge"
      style={{
        background: line.lineColor || '#1d4ed8',
        color: line.lineTextColor || '#fff',
        borderColor: line.borderColor || 'transparent',
      }}
    >
      {line.lineCode}
    </span>
  );
}

const stopsBeforeLabel = (n, t) =>
  n === 0 ? t('nextStopYours') : n === 1 ? t('oneStopAway') : t('stopsAway', { n });

/**
 * Minutes to a bus. About half of all live arrivals have no GPS fix, and their
 * minutes come from the timetable rather than a tracked bus; only a small icon
 * said so, and a "3′" bus that never appeared on the map read as the app being
 * wrong. Those are marked ≈ and set quieter, like the timetable's own times.
 */
function Eta({ minutes, estimated = false, t }) {
  const mark = estimated && (
    <>
      <span className="eta-mark" aria-hidden="true">≈</span>
      <span className="sr-only">{t('estimatedShort')} </span>
    </>
  );
  const className = `eta${minutes <= 0 ? ' now' : ''}${estimated ? ' estimated' : ''}`;
  const title = estimated ? t('estimatedEta') : undefined;
  if (minutes <= 0) {
    return (
      <span className={className} title={title}>
        {mark}
        {t('arriving')}
      </span>
    );
  }
  return (
    <span className={className} title={title}>
      {mark}
      {minutes}
      <i>{t('minShort')}</i>
    </span>
  );
}

/**
 * What a collapsed sheet still shows: the next buses as chips, so the map can
 * have the screen without the user losing the minute counts. Scrolls sideways
 * when there are more than fit.
 *
 * While a bus is followed, a Back chip leads the row. Following a bus collapses
 * the sheet, and the only way back to the full list was to know the header
 * expands it — users did not, and closed the stop instead.
 *
 * It never says more than it knows. With live data failing before any arrived,
 * it said "no buses in the next 30 minutes", and someone glancing at it would
 * walk away; it now gives the error. Chips from an answer that is old are dimmed
 * behind a ⚠ and what is wrong: the failure, or the age when polls have simply
 * stopped for STALE_MS. They kept counting frozen minutes as if live.
 */
function Peek({ vehicles, hasData, error, receivedAt, loading, focusedVehicle, stopsBefore, onFocusVehicle, onUnfocus, t }) {
  useTicking();
  if (loading) return null;
  const stale = hasData && (!!error || Date.now() - receivedAt > STALE_MS);
  const back = focusedVehicle && (
    <button
      type="button"
      className="peek-chip back"
      onClick={onUnfocus}
      aria-label={t('backToArrivals')}
      title={t('backToArrivals')}
    >
      <Icon name="chevronLeft" size={16} />
      {t('back')}
    </button>
  );
  const staleNote = stale && (
    <span className="peek-note" title={error ? errorMessage(error, t) : undefined}>
      <Icon name="alert" size={14} />
      {error ? errorShort(error, t) : ageLabel(receivedAt, t)}
    </span>
  );
  if (!vehicles.length) {
    const hint = (
      <p className={`hint ${!hasData && error ? 'error' : ''}`}>
        {!hasData && error ? errorMessage(error, t) : t('noService')}
      </p>
    );
    return back || staleNote ? (
      <div className={`peek ${stale ? 'stale' : ''}`}>
        {back}
        {staleNote}
        {hint}
      </div>
    ) : (
      hint
    );
  }
  // Always in arrival order, the followed bus included. Moving it to the front was
  // tried (1.4.1) so its stop count could not be cut off at the edge, and was
  // reported as confusing: with several buses of one line, the chips no longer
  // read soonest first.
  return (
    <div className={`peek ${stale ? 'stale' : ''}`}>
      {back}
      {staleNote}
      {vehicles.map((vehicle) => {
        const focused = vehicle.vehicleCode === focusedVehicle;
        return (
          <button
            key={vehicle.vehicleCode}
            type="button"
            className={`peek-chip ${focused ? 'on' : ''}`}
            onClick={() => onFocusVehicle(vehicle)}
            aria-pressed={focused}
            title={t('showRoute')}
          >
            <LineBadge line={vehicle} />
            <Eta minutes={vehicle.departureMins} estimated={!vehicle.hasPosition} t={t} />
            {focused && stopsBefore != null && (
              <small className="chip-note">{stopsBeforeLabel(stopsBefore, t)}</small>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Sets or clears an arrival alert for one bus. Hidden once a bus is a minute out,
 * where an alert could only come too late, but kept while set so it can be cleared.
 */
function AlertBell({ vehicle, alert, lead, onToggle, t }) {
  const on = alert?.vehicleCode === vehicle.vehicleCode;
  if (!on && vehicle.departureMins <= 1) return <span className="bell-btn" aria-hidden="true" />;
  // What a tap would set; see useArrivalAlert.
  const minutes = vehicle.departureMins > lead ? lead : 1;
  return (
    <button
      type="button"
      className={`bell-btn ${on ? 'on' : ''}`}
      onClick={() => onToggle(vehicle)}
      aria-pressed={on}
      aria-label={on ? t('alertOff') : t('alertOn', { n: minutes })}
      title={on ? t('alertOff') : t('alertOn', { n: minutes })}
    >
      <Icon name="bell" size={17} filled={on} />
      {on && (
        <small>
          {alert.minutes}
          {t('minShort')}
        </small>
      )}
    </button>
  );
}

/**
 * The next timetabled departures. Alone (no live buses) it is the main content
 * and always open. Beside live arrivals it is optional, so its heading becomes a
 * toggle: one line when closed, which is all the space a busy stop can spare.
 */
function ScheduleList({ schedule, open = true, onToggle, lang, t }) {
  const sectionRef = useRef(null);
  const reveal = useRef(false);

  // Opened from the bottom of a long list, the times land below the fold and the
  // toggle looks like it did nothing. Scroll just far enough to show the first
  // few: revealing the whole section would push every live bus out of view.
  const hasData = !!schedule.data;
  useEffect(() => {
    if (!reveal.current || !open || !hasData) return;
    reveal.current = false;
    const rows = sectionRef.current?.querySelectorAll('li');
    const target = rows?.length ? rows[Math.min(2, rows.length - 1)] : sectionRef.current;
    target?.scrollIntoView({
      block: 'nearest',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }, [open, hasData]);

  const head = onToggle ? (
    <h3 className="section-head">
      <button
        type="button"
        className="section-toggle"
        onClick={() => {
          reveal.current = !open;
          onToggle();
        }}
        aria-expanded={open}
      >
        <Icon name="clock" size={15} />
        <span>{t('timetable')}</span>
        <Icon name="chevronDown" size={16} />
      </button>
    </h3>
  ) : (
    <h3 className="section-head">{t('scheduledHead')}</h3>
  );

  if (!open) return <section>{head}</section>;
  if (schedule.loading) {
    return (
      <section>
        {onToggle && head}
        <p className="state">{t('loading')}</p>
      </section>
    );
  }
  // A failed refetch keeps the list it had (useSchedule); the error shows only
  // when there is nothing else.
  if (!schedule.data) {
    // Alone, a failed timetable says nothing rather than add a second error to
    // "no buses"; behind its toggle, the user asked for it and gets an answer.
    return onToggle ? (
      <section>
        {head}
        <p className="hint">{errorMessage(schedule.error, t)}</p>
      </section>
    ) : null;
  }

  // The list was computed when fetched; drop what has left since, rather than
  // refetching, while the sheet stays open.
  const now = Date.now();
  const departures = schedule.data.departures.filter((d) => d.departsAt >= now - 60_000);

  return (
    <section ref={sectionRef}>
      {head}
      {departures.length === 0 ? (
        <p className="hint">{t('noScheduled')}</p>
      ) : (
        <ul className="arrivals">
          {departures.map((d) => (
            <li key={`${d.departsAt}:${d.lineCode}:${d.routeName}`}>
              <div className="row">
                <LineBadge line={d} />
                <span className="line-text">
                  <strong>{d.lineName}</strong>
                  <small>{d.routeName}</small>
                </span>
                <span className="eta scheduled">
                  {dayLabel(d, lang, t) && <i>{dayLabel(d, lang, t)}</i>}
                  {d.time}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The stop's name and actions. The name can be replaced with the user's own
 * (useStopNames): many stops share a name. The official one stays on the line
 * below it, since it is what the sign at the stop says.
 *
 * Keyed by stop, so an edit left open does not carry over to the next stop.
 */
function StopHeader({
  stop,
  nickname,
  onRename,
  refreshing,
  isFavourite,
  onToggleFavourite,
  onShare,
  onClose,
  gripProps,
  t,
}) {
  const [draft, setDraft] = useState(null); // null: not editing

  // Starts from the name shown, selected: typing replaces it, and a tap inside
  // keeps it to add to ("… towards the port"). A stable callback ref runs once,
  // when the field appears, so a later tap can place the caret.
  const startEditing = () => setDraft(nickname ?? stop.name);
  const focusField = useCallback((el) => {
    el?.focus();
    el?.select();
  }, []);

  const save = (e) => {
    e?.preventDefault();
    onRename(stop.code, draft, stop.name);
    setDraft(null);
  };

  if (draft !== null) {
    return (
      <header className="sheet-head grip" {...gripProps}>
        <form className="sheet-title rename" onSubmit={save}>
          <input
            ref={focusField}
            className="rename-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setDraft(null)}
            placeholder={stop.name}
            maxLength={MAX_STOP_NAME}
            enterKeyHint="done"
            autoComplete="off"
            aria-label={t('stopNickname')}
          />
          <p className="muted">{t('renameHint')}</p>
        </form>
        <div className="sheet-actions">
          <button type="button" className="icon-btn save" onClick={save} aria-label={t('save')} title={t('save')}>
            <Icon name="check" />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setDraft(null)}
            aria-label={t('cancel')}
            title={t('cancel')}
          >
            <Icon name="close" />
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="sheet-head grip" {...gripProps}>
      <div className="sheet-title">
        {/* A stop opened from a link has only its code until the stop list arrives. */}
        <h2>
          {nickname ?? (stop.name || t('loading'))}
          {/* A button only around the pencil: the title is part of the grip, and a
              drag that starts on a button does not move the sheet. */}
          {(nickname || stop.name) && (
            <button
              type="button"
              className="rename-btn"
              onClick={startEditing}
              aria-label={t('renameStop')}
              title={t('renameStop')}
            >
              <Icon name="edit" size={15} />
            </button>
          )}
        </h2>
        <p className="muted">
          {t('stop')} {stop.code}
          {nickname && stop.name && <> · {stop.name}</>}
          {refreshing && <span className="dot-pulse" aria-hidden="true" />}
        </p>
      </div>
      <div className="sheet-actions">
        <button
          type="button"
          className="icon-btn"
          onClick={onShare}
          aria-label={t('share')}
          title={t('share')}
        >
          <Icon name="share" />
        </button>
        <button
          type="button"
          className={`icon-btn star ${isFavourite ? 'on' : ''}`}
          onClick={onToggleFavourite}
          aria-pressed={isFavourite}
          aria-label={isFavourite ? t('removeFavourite') : t('addFavourite')}
          title={isFavourite ? t('removeFavourite') : t('addFavourite')}
        >
          <Icon name="star" filled={isFavourite} />
        </button>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t('close')}>
          <Icon name="close" />
        </button>
      </div>
    </header>
  );
}

export default function StopSheet({
  stop,
  nickname,
  onRename,
  arrivals,
  schedule,
  timetableShown,
  onToggleTimetable,
  loading,
  error,
  receivedAt,
  refreshing,
  onRefresh,
  onClose,
  isFavourite,
  onToggleFavourite,
  focusedVehicle,
  stopsBefore,
  onFocusVehicle,
  onUnfocus,
  alert,
  alertLead,
  onToggleAlert,
  onShare,
  collapsed,
  docked = false,
  gripProps,
  lang,
  t,
}) {
  const vehicles = arrivals?.vehicles ?? [];
  const anyEstimated = vehicles.some((vehicle) => !vehicle.hasPosition);

  return (
    <>
      <StopHeader
        key={stop.code}
        stop={stop}
        nickname={nickname}
        onRename={onRename}
        refreshing={refreshing}
        isFavourite={isFavourite}
        onToggleFavourite={onToggleFavourite}
        onShare={onShare}
        onClose={onClose}
        gripProps={gripProps}
        t={t}
      />

      {collapsed ? (
        <Peek
          vehicles={vehicles}
          hasData={!!arrivals}
          error={error}
          receivedAt={receivedAt}
          loading={loading}
          focusedVehicle={focusedVehicle}
          stopsBefore={stopsBefore}
          onFocusVehicle={onFocusVehicle}
          onUnfocus={onUnfocus}
          t={t}
        />
      ) : (
        <>
          {loading && <p className="state">{t('loading')}</p>}

          {!loading && error && (
            <div className="state error" role="status">
              <p>{errorMessage(error, t)}</p>
              <button type="button" className="btn" onClick={onRefresh}>
                {t('retry')}
              </button>
            </div>
          )}

          {!loading && !error && vehicles.length === 0 && (
            <p className="state">{t('noService')}</p>
          )}

          {/* With no live buses, whether none are due or live data failed, the
              timetable is the only answer left. */}
          {!loading && vehicles.length === 0 && <ScheduleList schedule={schedule} lang={lang} t={t} />}

          {vehicles.length > 0 && (
            <ul className="arrivals">
              {vehicles.map((vehicle) => {
                const focused = vehicle.vehicleCode === focusedVehicle;
                // Docked, the list stays open while a bus is followed, so there is no
                // collapsed peek and no Back chip: its row is the way back.
                const unfollow = docked && focused;
                return (
                  <li key={vehicle.vehicleCode} className={`live ${focused ? 'focused' : ''}`}>
                    {/* The whole row is the target: a small icon button alone went unnoticed. */}
                    <button
                      type="button"
                      className="row"
                      onClick={() => (unfollow ? onUnfocus() : onFocusVehicle(vehicle))}
                      aria-pressed={focused}
                      title={unfollow ? t('hideRoute') : t('showRoute')}
                    >
                      <LineBadge line={vehicle} />
                      <span className="line-text">
                        <strong>{vehicle.lineName}</strong>
                        <small>{vehicle.routeName}</small>
                        {focused && stopsBefore != null && (
                          <small className="stops-away">{stopsBeforeLabel(stopsBefore, t)}</small>
                        )}
                      </span>
                      <span className="row-hint" aria-hidden="true">
                        <Icon name={vehicle.hasPosition ? 'locate' : 'route'} size={16} />
                      </span>
                      <Eta minutes={vehicle.departureMins} estimated={!vehicle.hasPosition} t={t} />
                    </button>
                    <AlertBell
                      vehicle={vehicle}
                      alert={alert}
                      lead={alertLead}
                      onToggle={onToggleAlert}
                      t={t}
                    />
                  </li>
                );
              })}
            </ul>
          )}

          {/* Says once what ≈ means, under the list it applies to. */}
          {anyEstimated && <p className="hint legend">{t('estimatedLegend')}</p>}

          {vehicles.length > 0 && (
            <ScheduleList
              schedule={schedule}
              open={timetableShown}
              onToggle={onToggleTimetable}
              lang={lang}
              t={t}
            />
          )}

          {arrivals && (
            <footer className="sheet-foot">
              <Ago receivedAt={receivedAt} t={t} />
              <button
                type="button"
                className="icon-btn"
                onClick={onRefresh}
                aria-label={t('refresh')}
                title={t('refresh')}
              >
                <Icon name="refresh" size={16} />
              </button>
            </footer>
          )}
        </>
      )}
    </>
  );
}
