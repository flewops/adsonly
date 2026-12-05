import { useState, type FormEvent } from 'react';
import { loadAccount, liveStore } from '../api/boot';
import { ApiError, post } from '../api/client';
import { logout, type Me } from '../api/auth';
import { Notice } from './ui/Notice';

const err = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.');

/** Asked once, before an account can book or list: the mobile number it signed up with, then the code texted to it. */
export function VerifyPhone({ me }: { me: Me }) {
  const [phone, setPhone] = useState(me.phone ?? '');
  const [sent, setSent] = useState<string>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const r = await post<{ message: string }>('/auth/phone/send-otp', { phone });
      setSent(r.message);
    } catch (x) {
      setError(err(x));
    } finally {
      setBusy(false);
    }
  };
  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await post('/auth/phone/verify-otp', { code });
      const s = liveStore();
      if (s) await loadAccount(s);
    } catch (x) {
      setError(err(x));
      setBusy(false);
    }
  };

  return (
    <div className="bp">
      <main className="bp-in vp-page" id="main">
      <section className="wz-card vp">
        <h1 className="vp-title">Confirm your mobile number</h1>
        <p className="muted">Owners and advertisers see that every account has a real number. We text a code to confirm it is yours.</p>
        {error && <Notice tone="error">{error}</Notice>}
        {!sent ? (
          <form onSubmit={send} className="vp-form">
            <label className="pl-field">
              <span>Mobile number</span>
              <input type="text" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" required />
            </label>
            <button type="submit" className="btn-primary" disabled={busy || phone.trim().length < 10}>
              {busy ? 'Sending…' : 'Send code'}
            </button>
          </form>
        ) : (
          <form onSubmit={verify} className="vp-form">
            <Notice tone="success">{sent}</Notice>
            <label className="pl-field">
              <span>Code from the text</span>
              <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required />
            </label>
            <button type="submit" className="btn-primary" disabled={busy || code.length < 4}>
              {busy ? 'Checking…' : 'Confirm'}
            </button>
            <button type="button" className="link" onClick={() => { setSent(undefined); setCode(''); }}>
              Use a different number
            </button>
          </form>
        )}
        <button type="button" className="link" onClick={() => void logout()}>
          Sign out
        </button>
      </section>
      </main>
    </div>
  );
}
