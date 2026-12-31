import {Callout, Page, Row, Section} from '../ui/kit';
export const AssistantPage = () => <Page title="AI assistant" up="#/">
  <Callout kind="info" title="Not connected yet">There is no assistant in this version, so there is nothing to type into here.</Callout>
  <Section title="What it will do"><ul><li>It needs internet. Everything else in the app works without it.</li><li>It will be asked to answer from the tables and documents in this app, and to name the source and page it used.</li><li>Anything it writes that you keep will be saved as unverified. Only you can mark something verified, with a source, a page and a date.</li><li>It will not be used to supply torques, pressures, clearances or work procedures. Those come from the manufacturer and the governing code.</li></ul></Section>
  <Section title="Use now, no signal needed"><Row to="#/search" title="Search" sub="Tables, topics, your documents and notes" /><Row to="#/s/troubleshooting" title="Troubleshooting" sub="Possible causes to test" /></Section>
</Page>;
