import type { ReactNode } from 'react';
import type { TodayEntry } from '../sync/daily';
import type { Entry } from '../sync/records';
import Icon from '../ui/Icon';

interface Props {
  subtasks?: Entry[];
  due?: { label: string; late: boolean };
  from?: string;
  /** How a repeating task repeats, such as "Every day" (D47's repeat marker). */
  repeats?: string;
}

/**
 * Small tags after a task's title: whether it repeats, its due date, where it lives, and subtask
 * progress. ItemRow sets them in the title's line, the first one kept with the title's last word.
 */
export function itemTags({ subtasks, due, from, repeats }: Props): ReactNode[] {
  const finished = subtasks?.filter((sub) => sub.done).length ?? 0;
  const tags: ReactNode[] = [];
  if (repeats) tags.push(<span key="repeats" className="chip repeats" title={`Repeats: ${repeats}`}><Icon name="repeat" /><span className="sr-only">Repeats {repeats}</span></span>);
  if (from) tags.push(<span key="from" className="chip">{from}</span>);
  if (due) tags.push(<span key="due" className={due.late ? 'chip late' : 'chip'}>{due.label}</span>);
  if (subtasks?.length) tags.push(<span key="subtasks" className="chip" aria-label={`${finished} of ${subtasks.length} subtasks done`}>{finished}/{subtasks.length}</span>);
  return tags;
}

/** A pick row's tags: the empty-pool note (D62) and an extra pick's marker (D57). */
export function bucketTags(entry: TodayEntry): ReactNode[] {
  if (entry.bucketEmpty) return [<span key="bucket-empty" className="chip">Its bucket has nothing active</span>];
  return entry.pick?.extra ? [<span key="extra" className="chip">Extra</span>] : [];
}
