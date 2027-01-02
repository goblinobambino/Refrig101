/**
 * Building blocks for topics that come from published documents. Held by tests/sourced.test.ts:
 *   - a fact names its document and page, and tools/evidence/topics/<file>.json holds the exact words it came from
 *   - every number in a fact is in those words. A number nobody published cannot get in
 *   - reasoning with no document behind it is allowed, is labelled as reasoning, and carries no numbers
 *   - nothing here is ever Verified. Only the person using the app can do that
 */
import type {Claim, FieldId, PackBlock, PackEntry} from '../../../db/types';
export type Cite = [sourceId: string, page: string];
const block = (claim: Claim, status: NonNullable<PackBlock['status']>, statusNote: string) => (field: FieldId, body: string, ...cites: Cite[]): PackBlock => ({field, claim, body, status, statusNote, ...(cites.length ? {sources: cites.map(([id, locator]) => ({id, locator}))} : {})});
/** What a document says. At least one cite. */
export const fact = block('fact', 'unverified', 'Taken from the document listed. Not yet checked by a person.');
/** The same, from a document that has been withdrawn or replaced. */
export const old = block('fact', 'outdated', 'The document this came from has been withdrawn or replaced.');
/** Engineering reasoning. Cite a document where there is one. */
export const reason = block('explanation', 'unverified', 'Engineering explanation. Not yet checked by a person.');
/** A possible cause, to be tested on the equipment. */
export const maybe = block('hypothesis', 'unverified', 'A possible cause, not a finding. Test it on the equipment.');
/** Something a reader would look for here that no open document gives. Say where to get it. */
export const blank = block('fact', 'insufficient', 'Left blank. No published figure was found.');
export const topic = (e: Omit<PackEntry, 'sample' | 'revisions'>): PackEntry => ({...e, revisions: [{date: '2027-01-02', change: 'Written from the documents listed.'}]});
