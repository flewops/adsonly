import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, LayoutAnimation, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Appear, DECEL, useRolling, useToggle } from '../../src/anim';
import { plural } from '../../src/bits';
import { Calendar } from '../../src/Calendar';
import { BOARD_BY_ID } from '../../src/core/data/boards';
import { CONFIRMATION_DEADLINE_HOURS } from '../../src/core/config/product';
import { addDays, fmtDate, fmtDateDow, isoOf } from '../../src/core/domain/dates';
import { formatMoney } from '../../src/core/domain/money';
import { MIN_DAYS, priceBreakdown, withSingleFee } from '../../src/core/domain/pricing';
import { earliestGoLive } from '../../src/core/domain/timeline';
import { draftProblem } from '../../src/core/domain/urlState';
import { actions } from '../../src/api/actions';
import { PAYMENTS } from '../../src/api/config';
import { getWorld, useNow } from '../../src/store';
import { font, r, s, useTheme } from '../../src/theme';
import { Button, Card, Icon, Press, Sheet, T, tap } from '../../src/ui';

type Step = 'dates' | 'banner' | 'extras' | 'payment';
const LABEL: Record<Step, string> = { dates: 'Dates', banner: 'Your banner', extras: 'Installation', payment: 'Payment' };

/**
 * Booking one board on one page. The back pill, title, progress bars and bottom bar stay; only the white card changes:
 * dates, your banner, installation, then payment. Choosing a banner or an installation option moves on by itself.
 */
export default function Book() {
  const { id, start: s0, days: d0 } = useLocalSearchParams<{ id: string; start?: string; days?: string }>();
  const b = BOARD_BY_ID[id!];
  const { c } = useTheme();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const today = isoOf(useNow());
  const [step, setStep] = useState<Step>('dates');
  const [run, setRun] = useState<{ start?: string; days: number }>({ start: s0, days: Number(d0) || 30 });
  const [anchor, setAnchor] = useState<string | undefined>();
  const [banner, setBanner] = useState<'own' | 'print'>();
  const [crew, setCrew] = useState<'ours' | 'mine'>();
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '', name: '' });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ enquiry: boolean; total: number }>();
  const slide = useRef(new Animated.Value(0)).current; // -1 leaving, 0 resting, 1 arriving
  const dir = useRef(1);

  const digital = b.format === 'DIGITAL';
  const earliest = earliestGoLive(today, b.format);
  const area = b.sizeFt.w * b.sizeFt.h;
  const sr = b.serviceRates;
  const printPrice = sr.printingPerSqFt !== undefined ? area * sr.printingPerSqFt : undefined;
  const crewPrice = sr.mountingPerSqFt !== undefined ? area * sr.mountingPerSqFt + (sr.removalPerSqFt !== undefined ? area * sr.removalPerSqFt : 0) : undefined;
  const order: Step[] = ['dates', ...(digital ? [] : (['banner'] as Step[])), ...(crewPrice !== undefined ? (['extras'] as Step[]) : []), 'payment'];
  const at = order.indexOf(step);
  const problem = run.start ? draftProblem(b, { start: run.start, periodDays: run.days, periods: 1, services: {} }, today) : undefined;
  const services = { printing: banner === 'print' && !digital, mounting: crew === 'ours', removal: crew === 'ours' && sr.removalPerSqFt !== undefined };
  const price = useMemo(() => priceBreakdown([{ id: 'x', boardId: b.id, periods: 1, periodDays: run.days, services }]), [b.id, run.days, banner, crew]); // eslint-disable-line react-hooks/exhaustive-deps
  const enquiry = b.certainty === 'ENQUIRY_ONLY';

  const endChosen = !!run.start && !anchor;
  const cardOk = card.number.replace(/\s/g, '').length >= 12 && card.expiry.length >= 4 && card.cvv.length >= 3 && card.name.trim().length > 1;
  const ready: Record<Step, boolean> = { dates: endChosen && !problem, banner: !!banner, extras: !!crew, payment: enquiry || !PAYMENTS || cardOk };
  // The banner and installation steps move on by themselves the first time you pick; coming back to a step you have answered, Continue is there.
  const hint = (step === 'banner' || step === 'extras') && !ready[step];

  const go = (to: Step) => {
    tap();
    dir.current = order.indexOf(to) >= at ? 1 : -1;
    Animated.timing(slide, { toValue: -1, duration: 130, easing: DECEL, useNativeDriver: true }).start(() => {
      LayoutAnimation.configureNext({ duration: 340, update: { type: 'easeInEaseOut' } }); // the white card grows or shrinks to its new content
      setStep(to);
      slide.setValue(1);
      Animated.timing(slide, { toValue: 0, duration: 380, easing: DECEL, useNativeDriver: true }).start();
    });
  };
  const next = () => (step === 'payment' ? request() : go(order[at + 1]));
  const back = () => (at === 0 ? router.back() : go(order[at - 1]));
  const choose = (apply: () => void) => {
    apply();
    setTimeout(() => go(order[Math.min(at + 1, order.length - 1)]), 240);
  };

  const fail = (m: string) => {
    setError(m);
    setBusy(false);
  };
  const request = async () => {
    setBusy(true);
    setError(undefined);
    const made = await actions.createCampaign({ name: b.name, drafts: [{ boardId: b.id, start: run.start!, periods: 1, periodDays: run.days, services }] });
    if (!made.ok) return fail(made.error);
    const cid = made.value;
    const pid = getWorld().campaigns[cid].placements[0].id;
    const step1 = enquiry ? await actions.enquiry(cid, pid) : b.certainty === 'BOOKABLE_NOW' ? await actions.reserve(cid, pid) : { ok: true as const };
    if (!step1.ok) return fail(step1.error);
    if (!enquiry) {
      const res = await actions.authorise(cid);
      if (!res.ok) return fail(res.error);
    }
    tap('medium');
    setBusy(false);
    setSent({ enquiry, total: price.total });
  };

  const target = endChosen ? price.total : 0; // paise: the roll keeps the decimals all the way
  const rolled = useRolling(target);
  const dateLine = run.start ? `${plural(run.days, 'day')} · ${fmtDate(run.start)} to ${fmtDate(addDays(run.start, run.days - 1))}` : '';
  const done = () => {
    setSent(undefined);
    router.replace('/bookings');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top }}>
      <View style={{ paddingHorizontal: s[4], paddingTop: s[2], gap: s[4] }}>
        <Press onPress={() => router.back()} label="Back to the board" style={{ alignSelf: 'flex-start', height: 36, paddingLeft: s[2], paddingRight: s[3] + 2, borderRadius: 18, backgroundColor: c.sunken, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <Icon name="chevron-left" size={18} color={c.ink2} />
          <T v="foot" color={c.ink2}>
            Back to the board
          </T>
        </Press>
        <T style={{ fontSize: 22, lineHeight: 28, letterSpacing: -0.5, fontFamily: font.semi, marginTop: -s[1] }} accessibilityRole="header">
          Book this board
        </T>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Appear key={step} rise={10} duration={360}>
            <T v="callout">{LABEL[step]}</T>
          </Appear>
          <T v="foot" color={c.ink3}>
            Step {at + 1} of {order.length}
          </T>
        </View>
        <View style={{ flexDirection: 'row', gap: s[2] }}>
          {order.map((o, i) => (
            <Bar key={o} state={i < at ? 'done' : i === at ? 'now' : 'next'} />
          ))}
        </View>
      </View>

      <Animated.View style={{ flex: 1, opacity: slide.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }), transform: [{ translateX: slide.interpolate({ inputRange: [-1, 0, 1], outputRange: [-44 * dir.current, 0, 44 * dir.current] }) }] }}>
        <ScrollView contentContainerStyle={{ padding: s[4], paddingBottom: 190, gap: s[4] }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: c.surface, borderRadius: 26, borderWidth: 1, borderColor: c.line, padding: s[5], gap: s[4] }}>
            {step === 'dates' && (
              <>
                <Appear i={0}>
                  <T v="t3">Choose your dates</T>
                </Appear>
                <Appear i={1} style={{ flexDirection: 'row', gap: s[3] }}>
                  <DateField label="Start" value={run.start ? fmtDateDow(run.start) : undefined} active={!run.start} />
                  <DateField label="End" value={endChosen && run.start ? fmtDateDow(addDays(run.start, run.days - 1)) : undefined} active={!!anchor} />
                </Appear>
                <Appear i={2} rise={10}>
                  <Calendar board={b} today={today} earliest={earliest} start={run.start} days={run.days} chosen={!!run.start} onAnchor={setAnchor} onRange={(start, days) => setRun({ start, days })} />
                </Appear>
                <Appear i={3} rise={10} style={{ flexDirection: 'row', gap: s[3], alignItems: 'center', padding: s[4], borderRadius: r.lg, backgroundColor: 'rgba(11,92,173,0.08)', borderWidth: 1, borderColor: 'rgba(11,92,173,0.18)' }}>
                  <Icon name="info" size={20} color="#0b5cad" />
                  <View style={{ flex: 1 }}>
                    <T v="foot" semi>
                      You must choose at least {MIN_DAYS} days
                    </T>
                    <T v="foot" color={c.ink2}>
                      Once you pick a first day, the days right after it are dimmed: they are too soon to be the last day.
                    </T>
                  </View>
                </Appear>
                {problem && (
                  <View style={{ padding: s[4], borderRadius: r.lg, backgroundColor: c.accentSoft, gap: s[2] }}>
                    <T v="callout">{problem.kind === 'TOO_SOON' ? 'Too soon for those dates' : 'Not free for the whole run'}</T>
                    <T v="foot" color={c.ink2}>
                      {problem.kind === 'TOO_SOON' ? `Artwork review, printing and installation need time. The earliest go-live is ${fmtDateDow(problem.earliest)}.` : `This board is taken on ${fmtDateDow(problem.day)}. The next free start is ${fmtDateDow(problem.next)}.`}
                    </T>
                    <Button
                      small
                      kind="ghost"
                      title={`Use ${fmtDate(problem.kind === 'TOO_SOON' ? problem.earliest : problem.next)}`}
                      onPress={() => {
                        setAnchor(undefined);
                        setRun({ start: problem.kind === 'TOO_SOON' ? problem.earliest : problem.next, days: run.days });
                      }}
                      style={{ alignSelf: 'flex-start' }}
                    />
                  </View>
                )}
              </>
            )}

            {step === 'banner' && (
              <>
                <Appear i={0}>
                  <T v="t3">Do you already have a banner?</T>
                </Appear>
                <Choice i={1} on={banner === 'own'} icon="billboard" title="Yes" body="I have a printed banner" price="Included" onPress={() => choose(() => setBanner('own'))} />
                <Choice i={2} on={banner === 'print'} icon="upload" title="No" body="We print your design on flex" price={printPrice !== undefined ? formatMoney(printPrice) : undefined} onPress={() => choose(() => setBanner('print'))} />
                <Appear i={3}>
                  <T v="foot" color={c.ink3}>
                    Either way you send your artwork from the booking page once the owner confirms.
                  </T>
                </Appear>
              </>
            )}

            {step === 'extras' && (
              <>
                <Appear i={0}>
                  <T v="t3">Installation</T>
                </Appear>
                <Appear i={1} style={{ marginTop: -s[2] }}>
                  <T v="foot" color={c.ink3}>
                    Who puts the banner up and takes it down?
                  </T>
                </Appear>
                <Choice i={2} on={crew === 'ours'} icon="tool" title="Install it for me" body="Our crew puts it up and takes it down" price={crewPrice !== undefined ? formatMoney(crewPrice) : undefined} onPress={() => choose(() => setCrew('ours'))} />
                <Choice i={3} on={crew === 'mine'} icon="user" title="I’ll install it myself" body="Your own people put it up and take it down" price="No charge" onPress={() => choose(() => setCrew('mine'))} />
              </>
            )}

            {step === 'payment' && (
              <>
                <Appear i={0}>
                  <T v="t3">{enquiry ? 'Send your enquiry' : PAYMENTS ? 'Pay with card' : 'Request this board'}</T>
                </Appear>
                {enquiry ? (
                  <Appear i={1}>
                    <T color={c.ink3}>This board confirms by enquiry. The owner replies with a price and dates; nothing is held.</T>
                  </Appear>
                ) : !PAYMENTS ? (
                  <Appear i={1}>
                    <T color={c.ink3}>Your request goes to the owner, who has {CONFIRMATION_DEADLINE_HOURS} hours to accept. No payment is taken at this stage.</T>
                  </Appear>
                ) : (
                  <>
                    <CardField i={1} label="Card number" value={card.number} onChange={(v) => setCard((x) => ({ ...x, number: v.replace(/[^\d]/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ') }))} placeholder="4242 4242 4242 4242" />
                    <Appear i={2} style={{ flexDirection: 'row', gap: s[3] }}>
                      <CardField label="Expiry" value={card.expiry} onChange={(v) => setCard((x) => ({ ...x, expiry: v.replace(/[^\d]/g, '').slice(0, 4).replace(/(\d{2})(?=\d)/, '$1 / ') }))} placeholder="MM / YY" />
                      <CardField label="CVV" value={card.cvv} onChange={(v) => setCard((x) => ({ ...x, cvv: v.replace(/[^\d]/g, '').slice(0, 4) }))} placeholder="•••" secure />
                    </Appear>
                    <CardField i={3} label="Name on card" value={card.name} onChange={(v) => setCard((x) => ({ ...x, name: v }))} placeholder="Full name" text />
                  </>
                )}
                <Appear i={5} style={{ flexDirection: 'row', gap: s[3], alignItems: 'center', padding: s[4], borderRadius: r.lg, backgroundColor: c.surface2 }}>
                  <Icon name="lock" size={20} color={c.ink3} />
                  <T v="foot" color={c.ink2} style={{ flex: 1 }}>
                    {!PAYMENTS ? 'No payment is taken at this stage.' : `${enquiry ? 'Nothing is charged.' : 'If the owner declines or doesn’t reply, you pay nothing.'} Payment is not live yet: nothing here moves money and card details are not kept.`}
                  </T>
                </Appear>
              </>
            )}
          </View>

          {step === 'payment' && !enquiry && (
            <Appear i={6}>
            <Card style={{ gap: s[3] }}>
              {withSingleFee(price.lines).map((l) => (
                <View key={l.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: s[3] }}>
                  <T style={{ flex: 1 }} color={l.kind === 'GST' || l.kind === 'PLATFORM_FEE' ? c.ink3 : c.ink}>
                    {l.label}
                  </T>
                  <T>{formatMoney(l.amount)}</T>
                </View>
              ))}
              <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: c.line2 }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T v="callout">Total</T>
                <T v="callout">{formatMoney(price.total)}</T>
              </View>
            </Card>
            </Appear>
          )}
          {!!error && (
            <Card style={{ backgroundColor: c.accentSoft, borderColor: 'transparent' }}>
              <T v="callout" color={c.danger}>
                That did not go through
              </T>
              <T v="foot">{error}</T>
            </Card>
          )}
        </ScrollView>
      </Animated.View>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: s[4], paddingTop: s[3], paddingBottom: s[3] + inset.bottom, backgroundColor: c.bg, borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: c.line2, gap: s[3] }}>
        <View style={{ minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: s[1] }}>
          {step === 'dates' && !run.start ? (
            <T v="foot" color={c.ink3}>
              Pick a start date
            </T>
          ) : step === 'dates' && anchor ? (
            <T v="foot" color={c.ink3}>
              Pick an end date
            </T>
          ) : (
            <>
              <T v="foot" color={c.ink3} style={{ flexShrink: 1 }}>
                {dateLine}
              </T>
              <T style={{ fontSize: 22, lineHeight: 28, letterSpacing: -0.4, fontFamily: font.semi }}>{formatMoney(rolled, price.total % 100 !== 0)}</T>
            </>
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: s[3] }}>
          <Button kind="ghost" title="Back" onPress={back} style={{ width: 92 }} />
          {hint ? (
            <View style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}>
              <T v="foot" color={c.ink3}>
                Choose an option to continue
              </T>
            </View>
          ) : (
            <Button style={{ flex: 1 }} title={step === 'payment' ? (busy ? 'Sending…' : enquiry ? 'Send enquiry' : 'Request booking') : 'Continue'} disabled={!ready[step] || busy} onPress={next} />
          )}
        </View>
      </View>

      <Sheet open={!!sent} onClose={done} title="">
        {sent && (
          <View style={{ gap: s[5] }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="clock" size={26} color={c.accent} />
            </View>
            <View style={{ gap: s[2] }}>
              <T style={{ fontSize: 26, lineHeight: 32, letterSpacing: -0.6, fontFamily: font.semi }}>{sent.enquiry ? 'Enquiry sent' : 'Request sent'}</T>
              <T color={c.ink3}>
                The owner has {CONFIRMATION_DEADLINE_HOURS} hours to {sent.enquiry ? 'reply' : 'accept'}. {!sent.enquiry && <T semi>You’re charged only after they do.</T>}
              </T>
            </View>
            <View>
              <StatusRow i={0} done title="Request sent to the owner" note="Just now" />
              <StatusRow i={1} live title={sent.enquiry ? 'Owner replies' : 'Owner accepts'} note={`Waiting · they have ${CONFIRMATION_DEADLINE_HOURS} hours`} last={sent.enquiry} />
              {!sent.enquiry && PAYMENTS && <StatusRow i={2} title="Your card is charged" note={`${formatMoney(sent.total)}, only after they accept`} last />}
            </View>
            <View style={{ flexDirection: 'row', gap: s[3], alignItems: 'center', padding: s[4], borderRadius: r.lg, backgroundColor: c.surface2 }}>
              <Icon name="lock" size={19} color={c.ink3} />
              <T v="foot" color={c.ink2} style={{ flex: 1 }}>
                {!PAYMENTS ? 'No payment is taken at this stage.' : `${sent.enquiry ? 'Nothing is charged.' : 'If they decline or don’t reply, you pay nothing.'} Payment is not live yet.`}
              </T>
            </View>
            <Button kind="ink" title="View my bookings" onPress={done} />
          </View>
        )}
      </Sheet>
    </View>
  );
}

function Bar({ state }: { state: 'done' | 'now' | 'next' }) {
  const { c } = useTheme();
  const fill = useToggle(state !== 'next', 420);
  const ink = useToggle(state === 'done', 420);
  return (
    <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: c.line2, overflow: 'hidden' }}>
      <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: c.accent, transformOrigin: 'left center', transform: [{ scaleX: fill }] }} />
      <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: c.ink, opacity: ink }} />
    </View>
  );
}

/** A value that slides up into its field when it changes: Select becomes the date. */
function Swap({ text, placeholder }: { text?: string; placeholder: string }) {
  const { c } = useTheme();
  const v = useRef(new Animated.Value(1)).current;
  const prev = useRef(text);
  useEffect(() => {
    if (prev.current === text) return;
    prev.current = text;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 420, easing: DECEL, useNativeDriver: true }).start();
  }, [text, v]);
  return (
    <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
      <T semi={!!text} color={text ? c.ink : c.ink3} numberOfLines={1}>
        {text ?? placeholder}
      </T>
    </Animated.View>
  );
}

function DateField({ label, value, active }: { label: string; value?: string; active: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <T v="cap" color={c.ink3}>
        {label}
      </T>
      <View style={{ height: 46, borderRadius: 13, borderWidth: active ? 2 : 1.5, borderColor: active ? c.accent : c.line3, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: c.surface }}>
        <Swap text={value} placeholder="Select" />
      </View>
    </View>
  );
}

function CardField({ i, label, value, onChange, placeholder, secure, text }: { i?: number; label: string; value: string; onChange: (v: string) => void; placeholder: string; secure?: boolean; text?: boolean }) {
  const { c } = useTheme();
  const [focus, setFocus] = useState(false);
  const Wrap = i === undefined ? View : Appear;
  return (
    <Wrap {...(i === undefined ? {} : { i })} style={{ flex: 1, gap: 6 }}>
      <T v="cap" color={c.ink3}>
        {label}
      </T>
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        placeholder={placeholder}
        placeholderTextColor={c.ink3}
        keyboardType={text ? 'default' : 'number-pad'}
        secureTextEntry={secure}
        autoCorrect={false}
        accessibilityLabel={label}
        style={{ height: 46, borderRadius: 13, borderWidth: focus ? 2 : 1.5, borderColor: focus ? c.accent : c.line3, paddingHorizontal: 14, color: c.ink, backgroundColor: c.surface, fontFamily: font.semi, fontSize: 16 }}
      />
    </Wrap>
  );
}

function StatusRow({ i, done, live, title, note, last }: { i: number; done?: boolean; live?: boolean; title: string; note: string; last?: boolean }) {
  const { c } = useTheme();
  const pulse = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(done ? 0 : 1)).current;
  useEffect(() => {
    if (done) Animated.timing(tick, { toValue: 1, duration: 420, delay: 300 + i * 70, easing: DECEL, useNativeDriver: true }).start();
  }, [done, i, tick]);
  useEffect(() => {
    if (!live) return;
    const loop = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }), Animated.timing(pulse, { toValue: 0, duration: 800, useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [live, pulse]);
  return (
    <Appear i={i + 3} style={{ flexDirection: 'row', gap: s[3] + 2, paddingBottom: last ? 0 : s[5] }}>
      {!last && <View style={{ position: 'absolute', left: 14, top: 34, bottom: 4, width: 2, backgroundColor: c.line2 }} />}
      <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? c.ok : 'transparent', borderWidth: done ? 0 : 2, borderColor: live ? c.accent : c.line3 }}>
        {done ? (
          <Animated.View style={{ opacity: tick, transform: [{ scale: tick }] }}>
            <Icon name="check" size={17} color="#fff" />
          </Animated.View>
        ) : live ? (
          <Animated.View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.accent, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) }} />
        ) : null}
      </View>
      <View style={{ flex: 1 }}>
        <T v="callout" color={done || live ? c.ink : c.ink3}>
          {title}
        </T>
        <T v="foot" color={c.ink3}>
          {note}
        </T>
      </View>
    </Appear>
  );
}

function Choice({ i = 0, on, icon, title, body, price, onPress }: { i?: number; on: boolean; icon: string; title: string; body: string; price?: string; onPress: () => void }) {
  const { c } = useTheme();
  const dot = useToggle(on, 260);
  return (
    <Appear i={i}>
      <Press onPress={onPress} role="radio" label={title} accessibilityState={{ checked: on }} scale={0.985} style={{ gap: s[2], padding: s[4], borderRadius: 18, backgroundColor: on ? c.accentSoft : c.surface, borderWidth: on ? 2 : 1.5, borderColor: on ? c.accent : c.line2 }}>
        <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={18} color={c.accent} />
        </View>
        <View style={{ position: 'absolute', top: s[4], right: s[4], width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? c.accent : c.line2, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.accent, opacity: dot, transform: [{ scale: dot }] }} />
        </View>
        <View>
          <T v="callout">{title}</T>
          <T v="foot" color={c.ink3}>
            {body}
          </T>
        </View>
        {price && (
          <T semi style={{ fontSize: 14.5 }}>
            {price}
          </T>
        )}
      </Press>
    </Appear>
  );
}
