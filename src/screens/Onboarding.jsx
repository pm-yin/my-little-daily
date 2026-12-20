import { lazy, Suspense, useState } from 'react';
import { useApp } from '../lib/store';
import { BODY_COLORS, BELLY_COLORS, BLUSH_COLORS } from '../lib/game';
import JellyCreature from '../components/Jelly';
// the same 3D creature as in the room, so the colours you pick look the way it will
const Creature3D = lazy(() => import('../components/Creature3D'));
import { art } from '../lib/art';
import { play, unlockAudio } from '../lib/sound';

// Also used from Settings to change the look later (editOnly).
export function ColorPicker({ pet, onChange }) {
  const rows = [
    ['身體色', 'body', BODY_COLORS],
    ['肚子色', 'belly', BELLY_COLORS],
    ['腮紅色', 'blush', BLUSH_COLORS],
  ];
  return (
    <div className="card" style={{ padding: '0.35rem 0.5rem' }}>
      {rows.map(([label, key, colors], i) => (
        <div key={key} style={{ padding: '0.16rem 0', borderTop: i ? '0.02rem solid var(--line)' : 0 }}>
          <div style={{ textAlign: 'center', fontSize: '0.38rem', fontWeight: 700, marginBottom: '0.14rem' }}>{label}</div>
          <div className="swatches">
            {colors.map((c, idx) => (
              <button key={c} aria-label={`${label} ${idx + 1}`} className={`swatch ${pet[key] === idx ? 'on' : ''}`} style={{ background: c }}
                onClick={() => { play('switch'); onChange({ ...pet, [key]: idx }); }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Onboarding() {
  const { update } = useApp();
  const [step, setStep] = useState(0);
  const [pet, setPet] = useState({ name: '', body: 0, belly: 0, blush: 0 });
  const [shake, setShake] = useState(false);
  const [no3d, setNo3d] = useState(false);

  const confirmName = () => {
    unlockAudio();
    if (!pet.name.trim()) { setShake(true); play('discard'); setTimeout(() => setShake(false), 450); return; }
    play('complete'); setStep(1);
  };
  const finish = () => {
    play('save');
    update(s => { s.pet = { ...pet, name: pet.name.trim() }; s.onboarded = true; return s; });
  };

  return (
    <section className="screen">
      <div className="bg-cover" style={{ backgroundImage: `url(${art('bg_living')})` }} />
      <div style={{ position: 'relative', paddingTop: 'calc(var(--safe-top) + 1.2rem)', textAlign: 'center' }}>
        <div style={{ fontSize: '0.56rem', fontWeight: 700 }}>{step === 0 ? '歡迎來到' : '幫小生物挑選'}</div>
        <div style={{ fontSize: '0.95rem', fontWeight: 900, letterSpacing: '0.04em', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.25rem', textShadow: '0 0.04rem 0.06rem #fff8' }}>
          <img src={art('sparkle')} alt="" style={{ width: '0.6rem' }} />
          {step === 0 ? '每天一點點' : '今天的樣子吧！'}
          <img src={art('sparkle')} alt="" style={{ width: '0.6rem' }} />
        </div>
      </div>
      <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {no3d
          ? <JellyCreature pet={pet} width={step === 0 ? 6 : 4.8} />
          : <Suspense fallback={<div style={{ width: `${step === 0 ? 6 : 4.8}rem`, height: `${(step === 0 ? 6 : 4.8) * 1.12}rem` }} />}>
              <Creature3D pet={pet} width={step === 0 ? 6 : 4.8} onFail={() => setNo3d(true)} />
            </Suspense>}
      </div>
      <div style={{ position: 'relative', padding: '0 0.95rem calc(var(--safe-bottom) + 0.7rem)' }}>
        {step === 0 ? (
          <>
            <div style={{ textAlign: 'center', fontSize: '0.44rem', fontWeight: 600, marginBottom: '0.3rem' }}>幫小生物取個名字吧</div>
            <div style={{ position: 'relative', animation: shake ? 'shake .45s' : undefined }}>
              <input value={pet.name} maxLength={10} placeholder="例如：小麻糬"
                onChange={e => setPet({ ...pet, name: e.target.value })} onKeyDown={e => e.key === 'Enter' && confirmName()}
                style={{ width: '100%', height: '1.3rem', borderRadius: '0.65rem', border: shake ? '0.04rem solid #e46a5a' : '0.03rem solid #f0e2d3', background: '#fffcf9', padding: '0 1.1rem 0 0.5rem', fontSize: '0.44rem', outline: 'none', boxShadow: 'var(--shadow)' }} />
              <img src={art('sprout')} alt="" style={{ position: 'absolute', right: '0.35rem', top: '0.28rem', width: '0.75rem' }} />
            </div>
            <button className="btn btn-peach" style={{ width: '100%', marginTop: '0.4rem', height: '1.3rem' }} onClick={confirmName}>就叫這個名字！</button>
          </>
        ) : (
          <>
            <ColorPicker pet={pet} onChange={setPet} />
            <div style={{ display: 'flex', gap: '0.25rem', marginTop: '0.35rem' }}>
              <button className="btn btn-ghost" style={{ flex: '0 0 2.4rem' }} onClick={() => { play('back'); setStep(0); }}>上一步</button>
              <button className="btn btn-peach" onClick={finish}>開始照顧{pet.name.trim()}</button>
            </div>
          </>
        )}
      </div>
      <style>{`@keyframes shake { 20%,60% { transform: translateX(-0.16rem); } 40%,80% { transform: translateX(0.16rem); } }`}</style>
    </section>
  );
}
