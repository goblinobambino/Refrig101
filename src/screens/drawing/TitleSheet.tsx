import {useState} from 'react';
import {Btn, Pair, Text, useUi} from '../../ui/kit';
import type {TitleBlock} from '../../domain/iso/types';
import type {Open} from './session';

const FIELDS: [keyof TitleBlock, string, string?][] = [['job', 'Job'], ['drawing', 'Drawing'], ['line', 'Line number'], ['service', 'Service', 'Such as high pressure liquid or wet suction'], ['by', 'Drawn by'], ['date', 'Date'], ['rev', 'Revision'], ['notes', 'Notes']];
/** What prints in the title block. The names in the job list are separate, so renaming one never changes a drawing already sent out. */
export function TitleSheet({o}: {o: Open}) {
  const ui = useUi(), d = o.hist!.now, [t, setT] = useState(d.title);
  return <form onSubmit={e => { e.preventDefault(); if (JSON.stringify(t) !== JSON.stringify(d.title)) o.set({...d, title: t}); ui.close(); }}><h2>Title block</h2>{FIELDS.map(([k, label, hint]) => <Text key={k} label={label} hint={hint} area={k === 'notes'} type={k === 'date' ? 'date' : undefined} value={t[k]} onChange={v => setT(x => ({...x, [k]: v}))} />)}<Pair><Btn onClick={ui.close}>Cancel</Btn><Btn main type="submit">Save</Btn></Pair></form>;
}
