import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { countAndWrite, remaining, type Counter } from '../core/counter';
import { activeDesign, chooseDesign, readLibrary, saveDesign, type DesignLibrary, type StampDesign } from '../core/design';
import { isEntitled, type Entitlement } from '../core/entitlement';
import { profileReady, readProfile, type SellerProfile } from '../core/profile';
import { noteWrite, storageProblem as hasStorageProblem } from '../core/screens';
import { newId } from './id';
import { cachedEntitlement, startIap } from './iap';
import { countAfterBoot } from './ledgerStore';
import { KEYS, loadCounter, loadJson, saveCounter, saveJson } from './storage';

interface AppState {
  profile: SellerProfile;
  ready: boolean;
  library: DesignLibrary;
  design: StampDesign;
  counter: Counter;
  entitlement: Entitlement;
  /** True once the seller has paid, so the count no longer applies. */
  unlimited: boolean;
  /** Stamps left before the paywall. Infinity when unlimited. */
  left: number;
  saveProfile: (p: SellerProfile) => void;
  saveLibrary: (l: DesignLibrary) => void;
  saveOne: (d: StampDesign) => void;
  choose: (id: string) => void;
  /** Counts one stamp by its id, once, and keeps the count on the phone. False when the phone would not take the write. */
  countStamp: (key: string) => boolean;
  /** True after the phone refused a write, until a later write works. Nothing shown as saved may be trusted while it is true. */
  storageProblem: boolean;
  /** Records whether the saved batch was written, and shows or clears the storage warning to match. */
  ledgerWrite: (ok: boolean) => boolean;
  setEntitlement: (e: Entitlement) => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<SellerProfile>(() => readProfile(loadJson<unknown>(KEYS.profile, null)));
  const [library, setLibrary] = useState<DesignLibrary>(() => {
    const p = readProfile(loadJson<unknown>(KEYS.profile, null));
    return readLibrary(loadJson<unknown>(KEYS.designs, null), newId(), p);
  });
  const [counter, setCounter] = useState<Counter>(() => {
    // A stamp recorded before the app closed is counted now if it was not counted then.
    const c = loadCounter();
    const next = countAfterBoot(c);
    if (next !== c) saveCounter(next);
    return next;
  });
  const counterRef = useRef(counter);
  // Each kind of write is tracked on its own, so a good write of one thing never hides a failed write of another.
  const [failing, setFailing] = useState<string[]>([]);
  const note = useCallback((ok: boolean, key: string) => {
    setFailing((f) => noteWrite(f, key, ok));
    return ok;
  }, []);
  const storageProblem = hasStorageProblem(failing);
  const [entitlement, setEnt] = useState<Entitlement>(() => cachedEntitlement());


  const saveProfile = useCallback((p: SellerProfile) => {
    setProfile(p);
    note(saveJson(KEYS.profile, p), 'profile');
    // The first design takes the room the seller just named, so a new seller never sees a blank stamp.
    setLibrary((lib) => {
      const first = lib.designs[0];
      const next = lib.designs.length === 1 && first.roomName === '' ? saveDesign(lib, { ...first, roomName: p.roomName, label: p.roomName || first.label }) : lib;
      if (next !== lib) note(saveJson(KEYS.designs, next), 'designs');
      return next;
    });
  }, [note]);

  const saveLibrary = useCallback((l: DesignLibrary) => {
    setLibrary(l);
    note(saveJson(KEYS.designs, l), 'designs');
  }, [note]);

  const saveOne = useCallback((d: StampDesign) => setLibrary((lib) => {
    const next = saveDesign(lib, d);
    note(saveJson(KEYS.designs, next), 'designs');
    return next;
  }), [note]);

  const choose = useCallback((id: string) => setLibrary((lib) => {
    const next = chooseDesign(lib, id);
    note(saveJson(KEYS.designs, next), 'designs');
    return next;
  }), [note]);

  const counterDirty = useRef(false);
  const countStamp = useCallback((key: string) => {
    const r = countAndWrite(counterRef.current, counterDirty.current, key, saveCounter);
    counterDirty.current = r.dirty;
    if (r.counter !== counterRef.current) {
      counterRef.current = r.counter;
      setCounter(r.counter);
    }
    return note(r.ok, 'counter');
  }, [note]);
  const ledgerWrite = useCallback((ok: boolean) => note(ok, 'ledger'), [note]);
  const setEntitlement = useCallback((e: Entitlement) => {
    setEnt(e);
    note(saveJson(KEYS.entitlement, e), 'entitlement');
  }, [note]);
  useEffect(() => startIap(setEntitlement), [setEntitlement]);

  // eslint-disable-next-line react-hooks/purity -- expiry is judged against the clock at render
  const unlimited = isEntitled(entitlement, Date.now());
  const value = useMemo<AppState>(
    () => ({
      profile,
      ready: profileReady(profile),
      library,
      design: activeDesign(library),
      counter,
      entitlement,
      unlimited,
      left: remaining(counter, unlimited),
      saveProfile,
      saveLibrary,
      saveOne,
      choose,
      countStamp,
      storageProblem,
      ledgerWrite,
      setEntitlement,
    }),
    [profile, library, counter, entitlement, unlimited, saveProfile, saveLibrary, saveOne, choose, countStamp, storageProblem, ledgerWrite, setEntitlement],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}

