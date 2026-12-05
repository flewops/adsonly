import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { loadAccount } from './api/boot';
import { ApiError, post } from './api/client';
import type { Me } from './api/auth';
import { r, s, useTheme } from './theme';
import { Button, Card, T } from './ui';

const say = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.');

/** Booking needs a confirmed mobile number: the one given at sign-up, then the code texted to it. */
export function PhoneCheck({ me }: { me: Me }) {
  const { c } = useTheme();
  const [phone, setPhone] = useState(me.phone ?? '');
  const [code, setCode] = useState('');
  const [note, setNote] = useState<string>();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const input = { minHeight: 52, borderRadius: r.lg, borderWidth: 1, borderColor: c.line3, backgroundColor: c.surface, color: c.ink, paddingHorizontal: s[4], fontSize: 16 } as const;

  const send = async () => {
    setBusy(true);
    setError(undefined);
    try {
      setNote((await post<{ message: string }>('/auth/phone/send-otp', { phone })).message);
      setSent(true);
    } catch (e) {
      setError(say(e));
    }
    setBusy(false);
  };
  const confirm = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await post('/auth/phone/verify-otp', { code });
      await loadAccount();
    } catch (e) {
      setError(say(e));
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: s[3] }}>
      <T v="callout">Confirm your mobile number</T>
      <T v="foot" color={c.ink3}>
        We text a code to make sure the number is yours. You need this before you can book.
      </T>
      {!sent ? (
        <>
          <TextInput value={phone} onChangeText={setPhone} placeholder="98765 43210" placeholderTextColor={c.ink3} keyboardType="phone-pad" autoComplete="tel" style={input} accessibilityLabel="Mobile number" />
          <Button title={busy ? 'Sending…' : 'Send code'} disabled={busy || phone.trim().length < 10} onPress={() => void send()} />
        </>
      ) : (
        <>
          {note && <T v="foot" color={c.ink2}>{note}</T>}
          <TextInput value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} placeholder="Code" placeholderTextColor={c.ink3} keyboardType="number-pad" autoComplete="sms-otp" maxLength={6} style={input} accessibilityLabel="Code from the text" />
          <Button title={busy ? 'Checking…' : 'Confirm'} disabled={busy || code.length < 4} onPress={() => void confirm()} />
          <Button kind="ghost" title="Use a different number" onPress={() => { setSent(false); setCode(''); }} />
        </>
      )}
      {error && <T v="foot" color={c.danger}>{error}</T>}
      <View />
    </Card>
  );
}
