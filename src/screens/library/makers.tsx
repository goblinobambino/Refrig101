/** Makers, and the models and documents filed under each. */
import {Fragment} from 'react';
import {deleteMaker, deleteModel, getMaker, getModel, listDocuments, listMakers, listModels} from '../../db/documents';
import {Btn, Callout, Empty, Page, Row, SampleTag, Section, useUi} from '../../ui/kit';
import {go} from '../../ui/router';
import {SaveBar, TrackView} from '../shared';
import {MakerForm, ModelForm, NoDocs} from './forms';
import {DocList, Facts, Failed, LinkBtn, plural, Sure, useLoad} from './parts';
import {Specs} from './specs';

const q = encodeURIComponent;
export const Missing = ({title, up, what}: {title: string; up: string; what: string}) => <Page title={title} up={up}><Empty>{what} is not on this phone. It may have been deleted.</Empty></Page>;

export function MakersPage() {
  const {data, error} = useLoad(listMakers, []), ui = useUi();
  return <Page title="Makers" up="#/" sub="Equipment makers, with the models and documents saved for each."><Failed text={error} />
    <LinkBtn to="#/docs">All documents</LinkBtn>
    {data?.map(m => <Row key={m.id} to={`#/maker/${q(m.id)}`} title={m.name} badge={m.is_sample ? <SampleTag /> : undefined} sub={m.models || m.documents ? `${plural(m.models, 'model')} · ${plural(m.documents, 'document')}` : 'Nothing saved yet'} />)}
    <Btn onClick={() => ui.open(<MakerForm done={id => { ui.close(); go(`#/maker/${q(id)}`); }} />)}>Add a maker</Btn></Page>;
}
export function MakerPage({id}: {id: string}) {
  const {data, error} = useLoad(async () => ({maker: await getMaker(id), models: await listModels(id), docs: await listDocuments({maker: id})}), [id]), ui = useUi();
  if (!data) return <Page title="Maker" up="#/makers"><Failed text={error} /></Page>; const m = data.maker; if (!m) return <Missing title="Maker" up="#/makers" what="This maker" />;
  const types = [...new Set(data.models.map(x => x.equipment_type))], add = `#/docs?add=1&maker=${q(id)}`;
  return <Page title={m.name} up="#/makers"><TrackView refId={'maker:' + id} />{!!m.is_sample && <Callout kind="sample" title="Sample">This maker is made up. It shows how the library works.</Callout>}{m.note && !m.is_sample && <p>{m.note}</p>}
    <SaveBar refId={'maker:' + id} title={m.name} />
    <Section title="Documents">{data.docs.length ? <><DocList docs={data.docs} hideMaker />{!m.is_sample && <LinkBtn to={add}>Add a document</LinkBtn>}</> : m.is_sample ? <Empty>No documents.</Empty> : <NoDocs who={m.name} to={add} />}</Section>
    <Section title="Models">{data.models.length ? types.map(t => <Fragment key={t}><h3>{t}</h3>{data.models.filter(x => x.equipment_type === t).map(x => <Row key={x.id} to={`#/model/${q(x.id)}`} title={x.model} badge={x.is_sample ? <SampleTag /> : undefined} sub={[x.series, x.documents ? plural(x.documents, 'document') : 'No documents'].filter(Boolean).join(' · ')} />)}</Fragment>) : <Empty>No models saved for {m.name}. Add the ones on your site, copied from the nameplate, so their documents are easy to find.</Empty>}
      {!m.is_sample && <Btn onClick={() => ui.open(<ModelForm maker={m} done={x => { ui.close(); go(`#/model/${q(x)}`); }} />)}>Add a model</Btn>}</Section>
    {m.origin === 'user' && !m.models && !m.documents && <Btn danger onClick={() => ui.open(<Sure title={`Remove ${m.name}?`} yes="Remove maker" run={async () => { await deleteMaker(id); ui.close(); go('#/makers', true); }}><p>Nothing is filed under it.</p></Sure>)}>Remove this maker</Btn>}</Page>;
}
export function ModelPage({id}: {id: string}) {
  const {data, error} = useLoad(async () => ({model: await getModel(id), docs: await listDocuments({model: id})}), [id]), ui = useUi();
  if (!data) return <Page title="Model" up="#/makers"><Failed text={error} /></Page>; const m = data.model; if (!m) return <Missing title="Model" up="#/makers" what="This model" />;
  const add = `#/docs?add=1&maker=${q(m.manufacturer_id)}&model=${q(id)}&type=${q(m.equipment_type_id)}`, maker = {id: m.manufacturer_id, name: m.maker};
  return <Page title={m.model} up={`#/maker/${q(m.manufacturer_id)}`} sub={m.maker}><TrackView refId={'model:' + id} />{!!m.is_sample && <Callout kind="sample" title="Sample">This model is made up. It shows how a model page works.</Callout>}
    <Facts rows={[['Equipment type', m.equipment_type], ['Series', m.series], ['Note', m.is_sample ? '' : m.note]]} /><SaveBar refId={'model:' + id} title={m.model} />
    <Section title="Documents for this model">{data.docs.length ? <><DocList docs={data.docs} hideMaker />{!m.is_sample && <LinkBtn to={add}>Add a document</LinkBtn>}</> : m.is_sample ? <Empty>No documents.</Empty> : <NoDocs who={m.model} to={add} />}</Section>
    <Specs model={m} />
    {!m.is_sample && <Btn onClick={() => ui.open(<ModelForm maker={maker} equipmentType={m.equipment_type_id} done={x => { ui.close(); go(`#/model/${q(x)}`); }} />)}>Add another {m.maker} model</Btn>}
    {m.origin === 'user' && <Btn danger onClick={() => ui.open(<Sure title={`Remove ${m.model}?`} yes="Remove model" run={async () => { await deleteModel(id); ui.close(); go(`#/maker/${q(m.manufacturer_id)}`, true); }}><p>Its documents stay in the library. They are just no longer linked to this model.</p><p>Any specs saved for it are deleted, with the checks you made on them.</p></Sure>)}>Remove this model</Btn>}</Page>;
}
