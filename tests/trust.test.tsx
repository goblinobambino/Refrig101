import {expect, test, vi} from 'vitest';
import {renderToStaticMarkup as html} from 'react-dom/server';
vi.hoisted(() => { Object.assign(globalThis, {location: {hash: ''}, addEventListener() {}}); });
import {StatusBadge, TrustCtx} from '../src/ui/kit';
import {BootCtx, claimName, MarkList, Verify, type Boot} from '../src/screens/shared';

const boot: Boot = {db: true, keeps: true, why: '', content: 'failed'};
test('when the content did not install, nothing shows as verified and no check can be made', () => {
  const s = <StatusBadge s="verified" />; expect(html(s)).toContain('status verified');
  const off = html(<TrustCtx.Provider value={false}>{s}</TrustCtx.Provider>); expect(off).toContain('status unverified'); expect(off).not.toContain('status verified');
  const v = html(<BootCtx.Provider value={boot}><TrustCtx.Provider value={false}><Verify blockId="pipe.values" /></TrustCtx.Provider></BootCtx.Provider>); expect(v).toContain('status unverified'); expect(v).toContain('did not update'); expect(v).not.toContain('<button');
  expect(html(<TrustCtx.Provider value={false}><MarkList /></TrustCtx.Provider>)).toContain('status verified'); // the explanation of the marks still shows each mark
});
test('text with no source is never called a fact outright', () => { expect(claimName('fact', false)).toMatch(/not backed by a source/); expect(claimName('fact', true)).toBe('Stated as fact'); });
