import {createRoot} from 'react-dom/client';
import './ui/app.css';
import {App} from './App';
import {openWorkerDb} from './db/client';
import {clearUnsettled, exclusive} from './db/files';
import {installPack} from './db/pack';
import {pack} from './data/pack';
import {loadSettings} from './ui/settings';
import {startOffline} from './offline';
import type {Boot} from './screens/shared';

async function start(): Promise<Boot> {
  const late = new Promise<never>((_, no) => setTimeout(() => no(new Error('The database did not answer.')), 15000));
  let open; try { open = await Promise.race([openWorkerDb(), late]); } catch (e) { console.warn('No database:', e); return {db: false, keeps: false, why: String((e as Error).message ?? e), content: ''}; }
  let content = ''; try { await installPack(pack); } catch (e) { console.error('Content not installed:', e); content = String((e as Error).message ?? e); }
  try { await loadSettings(); } catch (e) { console.error(e); }
  if (open.persistent) void exclusive(clearUnsettled).catch(e => console.error('Left-over files not cleared', e));
  return {db: true, keeps: open.persistent, why: open.why ?? '', open, content};
}
const root = createRoot(document.getElementById('root')!);
start().then(boot => root.render(<App boot={boot} />));
startOffline(); navigator.storage?.persist?.().catch(() => {});
