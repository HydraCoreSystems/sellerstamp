import { router, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert, FlatList, Image, Linking, Text, View } from 'react-native';
import { BATCH, HONESTY } from '../core/copy';
import { runLedger, saveCopies } from '../core/ledger';
import { hasWork, resumeBlocked, stampedUris, summarize, type BatchItem } from '../core/queue';
import { toDay } from '../core/text';
import { useApp } from '../lib/app';
import { askToSave, placeCopy } from '../lib/gallery';
import { durableSource } from '../lib/sources';
import { canShare, sharePhoto } from '../lib/share';
import { stampPhoto } from '../lib/stampPhoto';
import { clearSession, getSession, setSession, useSession } from '../lib/session';
import { leaveDecision, mayLeaveBatch } from '../core/screens';
import { beginRun, currentLedger, discardRun, persistLedger, sessionMaybeSaved, sessionUnsavedCount } from '../lib/ledgerStore';
import { emitReceipt } from '../core/receipt';
import { Button, Row, SCREEN_PAD, SealMark, Spinner, colors, face, shadow, type } from '../ui/kit';

/** The small disc at the left of each row: a check, an exclamation, a dot, or the spinner while working. */
function StatusDisc({ status }: { status: BatchItem['status'] }) {
  if (status === 'working') return <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}><Spinner /></View>;
  const look =
    status === 'done'
      ? { bg: colors.foil, fg: colors.ground, glyph: '\u2713', size: 13 }
      : status === 'failed'
        ? { bg: colors.danger, fg: colors.ivory, glyph: '!', size: 14 }
        : { bg: colors.panelHi, fg: colors.gold, glyph: '\u2022', size: 14 };
  return (
    <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: look.bg, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}>
      <Text style={{ fontFamily: face.bold, fontSize: look.size, color: look.fg }}>{look.glyph}</Text>
    </View>
  );
}

type SaveState = { kind: 'idle' } | { kind: 'saved' } | { kind: 'denied'; canAskAgain: boolean } | { kind: 'partial' } | { kind: 'storage' };

const STATUS_WORDS = { waiting: BATCH.waiting, working: BATCH.working, done: BATCH.done, failed: BATCH.failed, blocked: BATCH.blocked } as const;

export default function Batch() {
  const app = useApp();
  const insets = useSafeAreaInsets();
  const session = useSession();
  const [save, setSave] = useState<SaveState>({ kind: 'idle' });
  const [shareOk, setShareOk] = useState(false);
  const appRef = useRef(app);
  useEffect(() => {
    appRef.current = app;
  });
  const sizes = useRef(new Map<string, { w: number; h: number }>());
  const started = useRef(false);
  const asked = useRef(false);
  const saving = useRef(false);
  const [savingNow, setSavingNow] = useState(false);

  const run = useCallback(async (only?: string) => {
    const ledger = currentLedger();
    if (getSession().running || saving.current || !ledger) return;
    setSession({ running: true });
    const day = toDay(new Date());
    try {
      const out = await runLedger({
        ledger,
        only,
        allowance: appRef.current.left,
        // Each photo is saved to the ledger first and counted by its own id after, so a crash or a retry never counts twice.
        ports: {
          save: (l) => appRef.current.ledgerWrite(persistLedger(l)),
          count: (key) => appRef.current.countStamp(key),
          onUpdate: (l) => setSession({ items: l.items }),
        },
        stamp: async (item) => {
          // The run's own design and profile, not whatever the seller has edited since, from an app owned copy of the photo.
          const from = await durableSource(ledger.runId, item.id, item.sourceUri);
          const r = await stampPhoto({ photoUri: from, design: ledger.design, profile: ledger.profile ?? appRef.current.profile, adjust: ledger.adjusts[item.id], day, durable: true });
          sizes.current.set(item.id, { w: r.width, h: r.height });
          await emitReceipt({ photoId: item.id, stampedAt: Date.now(), designId: ledger.design.id, style: ledger.design.style, width: r.width, height: r.height, sourceUri: item.sourceUri, outputUri: r.uri }).catch(() => undefined);
          return r.uri;
        },
      });
      if (out.items.some((x) => x.status === 'blocked') && !asked.current) {
        asked.current = true;
        router.push('/paywall');
      }
    } finally {
      setSession({ running: false });
    }
  }, []);

  const start = useCallback(async () => {
    if (getSession().running || !getSession().photos.length) return;
    setSession({ running: true });
    const app = appRef.current;
    try {
      const result = await beginRun(app.design, app.profile);
      if (result === 'source') {
        Alert.alert(BATCH.title, BATCH.sourceUnavailable);
        return;
      }
      if (!app.ledgerWrite(result === 'ready')) return;
    } finally {
      setSession({ running: false });
    }
    void run();
  }, [run]);

  useEffect(() => {
    void canShare().then(setShareOk);
    if (started.current) return;
    started.current = true;
    const s = getSession();
    if (s.items.length === 0 && s.photos.length > 0) void start();
  }, [start]);

  // While photos are being stamped the screen cannot be left, so a back press never strands a run.
  const navigation = useNavigation<{ addListener: (type: 'beforeRemove', cb: (e: { preventDefault: () => void }) => void) => () => void }>();
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (!mayLeaveBatch(getSession().running || saving.current)) e.preventDefault();
      }),
    [navigation],
  );

  // After the seller unlocks stamps, photos held back by the count go back in line and run.
  useEffect(() => {
    const s = getSession();
    if (app.unlimited && !s.running && s.items.some((x) => x.status === 'blocked')) {
      setSession({ items: resumeBlocked(s.items) });
      void run();
    }
  }, [app.unlimited, run]);

  // A free stamp left over after unlocking more is used the same way: tap to continue.
  const items = session.items;
  const sum = summarize(items);
  const stamped = stampedUris(items);
  const maybe = sessionMaybeSaved().length;
  const pendingSave = stamped.filter((u) => !session.savedUris.includes(u));

  const saveAll = async () => {
    // One save at a time: a second tap while the first runs does nothing, so no photo is saved twice.
    if (saving.current) return;
    saving.current = true;
    setSavingNow(true);
    try {
      const ledger = currentLedger();
      if (!ledger) return;
      const r = await saveCopies(ledger, {
        allowed: askToSave,
        place: placeCopy,
        persist: (l) => appRef.current.ledgerWrite(persistLedger(l)),
      });
      setSession({ savedUris: r.ledger.savedUris, saving: r.ledger.saving ?? null });
      if (r.storageFailed) setSave({ kind: 'storage' });
      else if (!r.allowed) setSave({ kind: 'denied', canAskAgain: r.canAskAgain });
      else setSave(r.failed.length ? { kind: 'partial' } : { kind: 'saved' });
    } finally {
      saving.current = false;
      setSavingNow(false);
    }
  };

  const leave = () => {
    if (!appRef.current.ledgerWrite(discardRun())) return;
    clearSession();
    router.replace('/');
  };

  const more = () => {
    const n = sessionUnsavedCount();
    if (leaveDecision(n) === 'leave') return leave();
    Alert.alert(BATCH.leaveTitle(n), BATCH.leaveBody, [
      { text: BATCH.leaveKeep, style: 'cancel' },
      { text: BATCH.leaveDiscard, style: 'destructive', onPress: leave },
    ]);
  };

  if (items.length === 0) {
    return (
      <View style={{ flex: 1, padding: SCREEN_PAD, paddingBottom: SCREEN_PAD + insets.bottom, justifyContent: 'center' }}>
        <SealMark size={96} style={{ alignSelf: 'center', marginBottom: 16, opacity: 0.6 }} />
        {session.photos.length > 0 ? <Button title={BATCH.retry} disabled={session.running} onPress={() => void start()} /> : null}
        <Button title={BATCH.stampAnother} disabled={session.running} onPress={more} />
      </View>
    );
  }

  const renderItem = ({ item }: { item: BatchItem }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.ruleSoft }}>
      <Image source={{ uri: item.outputUri ?? item.sourceUri }} style={{ width: 60, height: 60, borderRadius: 4, borderWidth: 1, borderColor: colors.rule, backgroundColor: colors.panelHi, marginRight: 12 }} />
      <View style={{ flex: 1 }}>
        <Row>
          <StatusDisc status={item.status} />
          <Text style={[type.bodySemi, { color: item.status === 'failed' ? colors.danger : item.status === 'done' ? colors.foil : colors.ivory }]}>{STATUS_WORDS[item.status]}</Text>
        </Row>
        {item.error ? <Text style={[type.small, { color: colors.danger }]}>{item.error}</Text> : null}
      </View>
      {item.status === 'failed' ? <Button title={BATCH.retry} kind="secondary" disabled={session.running || savingNow} onPress={() => void run(item.id)} style={{ minHeight: 40, paddingHorizontal: 12 }} /> : null}
      {item.status === 'done' && item.outputUri && shareOk ? <Button title={BATCH.share} kind="quiet" onPress={() => void sharePhoto(item.outputUri as string)} /> : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: SCREEN_PAD, paddingBottom: 12 }}>
        <Text style={type.title}>{BATCH.progress(sum.done, sum.total)}</Text>
        <View style={{ height: 8, borderRadius: 2, borderWidth: 1, borderColor: colors.rule, backgroundColor: colors.panel, marginTop: 10, overflow: 'hidden' }}>
          <View style={{ height: 6, borderRadius: 2, backgroundColor: colors.foil, width: `${sum.total ? Math.round((sum.done / sum.total) * 100) : 0}%` }} />
        </View>
        {sum.failed > 0 ? <Text style={[type.body, { color: colors.danger, marginTop: 8 }]}>{BATCH.failedCount(sum.failed)}</Text> : null}
        {sum.blocked > 0 ? (
          <View style={{ marginTop: 8 }}>
            <Text style={[type.body, { color: colors.warn }]}>{BATCH.blockedBody(sum.blocked)}</Text>
            <Button title={BATCH.seePlans} kind="secondary" onPress={() => router.push('/paywall')} style={{ marginTop: 8 }} />
          </View>
        ) : null}
      </View>

      <FlatList data={items} keyExtractor={(x) => x.id} renderItem={renderItem} contentContainerStyle={{ paddingHorizontal: SCREEN_PAD }} extraData={session.running} />

      <View style={[{ padding: 16, paddingBottom: 16 + insets.bottom, borderTopWidth: 1, borderTopColor: colors.rule, backgroundColor: colors.panel }, shadow.bar]}>
        {maybe > 0 ? <Text style={[type.small, { color: colors.warn, marginBottom: 8 }]}>{BATCH.maybeSaved(maybe)}</Text> : null}
        {save.kind === 'saved' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panelHi, borderWidth: 1, borderColor: colors.rule, borderRadius: 6, padding: 12, marginBottom: 10 }}>
            <Text style={{ fontFamily: face.bold, fontSize: 16, color: colors.foil, marginRight: 8 }}>{'\u2713'}</Text>
            <Text style={[type.bodySemi, { color: colors.foil }]}>{BATCH.saved}</Text>
          </View>
        ) : null}
        {save.kind === 'partial' || save.kind === 'storage' ? (
          <View style={{ backgroundColor: colors.panelHi, borderWidth: 1, borderColor: colors.warn, borderRadius: 6, padding: 12, marginBottom: 10 }}>
            <Text style={[type.body, { color: colors.ivory, textAlign: 'center' }]}>{save.kind === 'storage' ? BATCH.saveStorage : BATCH.partial}</Text>
          </View>
        ) : null}
        {save.kind === 'denied' ? (
          <View style={{ marginBottom: 10 }}>
            <Text style={type.cardTitle}>{BATCH.permissionTitle}</Text>
            <Text style={[type.secondary, { marginVertical: 4 }]}>{BATCH.permissionBody}</Text>
            <Button title={BATCH.openSettings} kind="secondary" onPress={() => void Linking.openSettings()} />
          </View>
        ) : null}
        <Button
          title={save.kind === 'denied' || save.kind === 'partial' || save.kind === 'storage' ? BATCH.saveAgain : BATCH.saveAll}
          onPress={() => void saveAll()}
          disabled={stamped.length === 0 || session.running || savingNow || (save.kind === 'saved' && pendingSave.length === 0)}
        />
        <Row style={{ marginTop: 8, justifyContent: 'space-between' }}>
          {hasWork(items) && !session.running && sum.blocked === 0 ? <Button title={BATCH.continue} kind="quiet" disabled={savingNow} onPress={() => void run()} /> : <View />}
          <Button title={BATCH.stampAnother} kind="quiet" onPress={more} disabled={session.running || savingNow} />
        </Row>
        <Text style={[type.small, { marginTop: 6 }]}>{HONESTY}</Text>
      </View>
    </View>
  );
}
