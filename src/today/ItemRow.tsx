import { Fragment, useContext, useEffect, useId, useRef, useState } from 'react';
import { FocusItem } from '../reminders/focusItem';
import type { KeyboardEvent, ReactNode } from 'react';
import { carriedLabel, cleanTitle, TITLE_MAX } from '../sync/daily';
import type { ItemData, SyncRecord } from '../sync/types';
import Icon from '../ui/Icon';

interface Props {
  item: SyncRecord<ItemData>;
  done: boolean;
  kind: 'habit' | 'task' | 'subtask';
  onToggle: (checked: boolean) => void;
  onRename: (title: string) => void;
  onDelete: () => void;
  /** A carried task's day count; 2 or more shows the carried tag (D22, D53). */
  dayCount?: number;
  /** The day its carry began, for the carried tag's tooltip. */
  carriedFrom?: string;
  /** Small tags in the title's line, such as a due date or subtask progress. */
  tags?: ReactNode[];
  /** Row actions that sit at the end of the row, before its details arrow, such as a pick's Skip. */
  actions?: ReactNode;
  /** Notes, dates and subtasks, shown below the row when opened. */
  details?: () => ReactNode;
  /** The drag handle when the row sits in a reorderable list (D49). */
  handle?: ReactNode;
  /** A bucket pick's item, shown as "Task: Item" (D56). Renaming still renames the task. */
  pickName?: string;
}

export default function ItemRow({ item, done, kind, onToggle, onRename, onDelete, dayCount = 1, carriedFrom, tags = [], actions, details, handle, pickName }: Props) {
  const title = item.data!.title;
  const label = pickName ? `${title}: ${pickName}` : title;
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const [confirming, setConfirming] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // Enter or Escape ends editing before the input's blur fires; the blur must not save again.
  const open = useRef(false);

  // A clicked reminder opens its item: scrolled into view with its details showing.
  const focus = useContext(FocusItem);
  const row = useRef<HTMLLIElement>(null);
  const [flash, setFlash] = useState(false);
  // Starts at null so a row that mounts with the request (a list opened by the click) opens too.
  const [seen, setSeen] = useState<typeof focus>(null);
  if (focus !== seen) {
    setSeen(focus);
    if (focus?.itemId === item.id) { if (details) setExpanded(true); setFlash(true); }
  }
  const focused = focus?.itemId === item.id;
  useEffect(() => {
    if (!focused) return;
    row.current?.scrollIntoView({ block: 'center' });
    row.current?.querySelector<HTMLInputElement>('input.check')?.focus({ preventScroll: true });
  }, [focused, focus]);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(false), 2_000);
    return () => clearTimeout(timer);
  }, [flash]);

  // A delete needs a second click within a few seconds: no dialog, and no loss from a stray click.
  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), 4_000);
    return () => clearTimeout(timer);
  }, [confirming]);

  function finish(save: boolean) {
    if (!open.current) return;
    open.current = false;
    setEditing(false);
    if (!save) return;
    const result = cleanTitle(draft);
    if ('title' in result && result.title !== title) onRename(result.title);
  }
  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') { event.preventDefault(); finish(true); }
    if (event.key === 'Escape') { event.preventDefault(); finish(false); }
  }

  const editActions = <>
    <button type="button" className="icon" aria-label={`Rename “${title}”`} title="Rename"
      onClick={() => { setDraft(title); open.current = true; setEditing(true); setConfirming(false); }}><Icon name="edit" /></button>
    {confirming
      ? <button type="button" className="icon danger" autoFocus onClick={() => { setConfirming(false); onDelete(); }}>
          {kind === 'habit' ? 'Remove? History stays' : 'Delete?'}
        </button>
      : <button type="button" className="icon" aria-label={`Delete “${title}”`} title="Delete" onClick={() => setConfirming(true)}><Icon name="close" /></button>}
  </>;

  const opened = !!details && expanded;
  return <li ref={row} className={`item ${kind}${done ? ' done' : ''}${flash ? ' focused' : ''}${opened ? ' open' : ''}`}>
    <div className="item-main">
      {handle}
      <input type="checkbox" className="check" id={`${id}-check`} checked={done} onChange={(e) => onToggle(e.target.checked)} />
      <div className="item-content">{editing
        ? <input className="rename" aria-label={`Rename “${title}”`} value={draft} maxLength={TITLE_MAX} autoFocus
            onChange={(e) => setDraft(e.target.value)} onKeyDown={keys} onBlur={() => finish(true)} />
        : <label className="title" htmlFor={`${id}-check`}><TitleWithTags text={label} tags={dayCount > 1
            ? [<span key="carried" className="chip carried" title={`Carried over from ${carriedFrom ?? item.data!.originalDay}`}>{carriedLabel(dayCount)}</span>, ...tags]
            : tags} /></label>}
      </div>
      {!editing && actions}
      {/* An open task keeps its rename and delete on its own row, next to its title. */}
      {!editing && opened && <div className="actions">{editActions}</div>}
      {!editing && (details
        ? <button type="button" className="icon" aria-expanded={expanded} aria-controls={`${id}-details`}
            aria-label={`Details for “${label}”`} title="Notes, dates and subtasks" onClick={() => setExpanded((x) => !x)}><span className={expanded ? 'details-arrow open' : 'details-arrow'}><Icon name="chevron" /></span></button>
        : <div className="actions">{editActions}</div>)}
    </div>
    {opened && <div className="details" id={`${id}-details`}>{details()}</div>}
  </li>;
}

/** Longer than this, a title's last word may wrap away from its first tag rather than overflow. */
const GLUE_MAX = 24;

/**
 * A title with its tags in the same line of text. The first tag stays with the title's last word,
 * so a repeat icon or due date never wraps onto a line by itself; the rest wrap between tags.
 */
function TitleWithTags({ text, tags }: { text: string; tags: ReactNode[] }) {
  if (!tags.length) return <>{text}</>;
  const [first, ...rest] = tags;
  const cut = text.lastIndexOf(' ') + 1;
  const tail = text.slice(cut);
  return <>
    {tail.length > GLUE_MAX ? <>{text}{first}</> : <>{text.slice(0, cut)}<span className="tail">{tail}{first}</span></>}
    {rest.map((tag, i) => <Fragment key={i}>{' '}{tag}</Fragment>)}
  </>;
}
