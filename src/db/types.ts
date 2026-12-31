export type Status = 'verified' | 'unverified' | 'insufficient' | 'outdated';
export type Claim = 'fact' | 'explanation' | 'hypothesis';
export type Origin = 'pack' | 'user' | 'ai';
export type SectionId = 'systems' | 'mechanical' | 'equipment' | 'troubleshooting' | 'calculators' | 'electrical' | 'drawings' | 'knowledge';
/** The order entries are written and read in. Not every entry uses every field. */
export const FIELDS = {description: 'Description', purpose: 'Purpose', principle: 'Operating principle', engineering: 'Engineering explanation', why: 'Why it is arranged this way', interactions: 'System interactions', installation: 'Installation', readings: 'Measurements and expected readings', failures: 'Common failure modes', troubleshooting: 'Troubleshooting', safety: 'Safety', values: 'Published values'} as const;
export type FieldId = keyof typeof FIELDS;
export const DOC_TYPES = {installation: 'Installation manual', service: 'Service manual', parts: 'Parts list', bulletin: 'Technical bulletin', specification: 'Specification', wiring: 'Wiring diagram', drawing: 'Engineering drawing', other: 'Other'} as const;
export type DocType = keyof typeof DOC_TYPES;

// What a content pack is written in. There is deliberately no way to write "verified" here.
export type PackSource = {id: string; title: string; publisher?: string; docNumber?: string; revision?: string; pubDate?: string; url?: string; how?: string};
export type PackBlock = {field: FieldId; claim: Claim; body: string; status?: 'unverified' | 'insufficient' | 'outdated'; statusNote?: string; sources?: {id: string; locator?: string}[]};
export type PackEntry = {id: string; kind: 'topic' | 'equipment' | 'procedure' | 'fault' | 'table' | 'sketch' | 'tool'; title: string; summary: string; section: SectionId; category?: string; route?: string; keywords?: string; sample?: boolean; refrigerants?: string[]; applies?: {equipmentType?: string; manufacturer?: string; model?: string; note?: string}[]; media?: {kind: 'sketch' | 'image' | 'document'; target: string; caption?: string}[]; revisions?: {date: string; change: string}[]; blocks: PackBlock[]};
export type PackCategory = {id: string; section: SectionId; title: string; parent?: string};
export type Pack = {version: string; categories: PackCategory[]; refrigerants: {id: string; name: string; family: string}[]; equipmentTypes: {id: string; name: string}[]; manufacturers: {id: string; name: string; note?: string; sample?: boolean}[];
  models: {id: string; manufacturer: string; equipmentType: string; series?: string; model: string; note?: string; sample?: boolean}[];
  documents: {id: string; title: string; type: DocType; manufacturer?: string; equipmentType?: string; docNumber?: string; models?: string[]; sample?: boolean; revisions: {id: string; revision: string; pubDate?: string; state: 'current' | 'superseded'; asset: string; pages: number; text: string[]}[]}[];
  sources: PackSource[]; entries: PackEntry[]};
