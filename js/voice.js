// voice.js — peer-to-peer voice (WebRTC mesh, max 3 players = 3 links).
// Signaling (offer/answer/ICE) travels through the same net layer as the game: rooms/CODE/rtc/<toUid>/<pushId>.
// The game decides per round who may speak / hear through setRules(); it is enforced on BOTH ends of every link:
//   speak=false -> the local mic track is disabled (silence is sent)
//   hear=false  -> every incoming <audio> element is muted
// levels() reports how loud the mic is and how loud each incoming voice is (the little bars next to the mic / headphone
// buttons). What it reports is always what the rules allow: a locked mic or silenced headphones read as zero.
// On top of that the player has two switches of their own (setUserMuted / setUserDeaf); both start ON (mic and audio open).
import { ICE_SERVERS, TURN_CREDENTIALS_URL, TURN_SERVERS } from '../rtc-config.js';

export const voiceSupported = () => typeof RTCPeerConnection !== 'undefined';

// The ICE server list: STUN, any fixed TURN servers, and (if configured) fresh TURN credentials from the provider.
// Never throws and never waits long: a slow or broken provider just means STUN-only, exactly as before.
export async function resolveIce(cfg = { stun: ICE_SERVERS, fixed: TURN_SERVERS, url: TURN_CREDENTIALS_URL }, fetchFn = (globalThis.fetch && globalThis.fetch.bind(globalThis)), timeoutMs = 3500) {
  const list = [...cfg.stun, ...(cfg.fixed || [])];
  if (!cfg.url || !fetchFn) return list;
  let timer = null;
  try {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    timer = setTimeout(() => ctl && ctl.abort(), timeoutMs);
    const res = await fetchFn(cfg.url, ctl ? { signal: ctl.signal } : undefined);
    if (!res.ok) throw new Error('http ' + res.status);
    const extra = await res.json();
    const ok = (Array.isArray(extra) ? extra : []).filter((s) => s && s.urls && (typeof s.urls === 'string' || Array.isArray(s.urls)));
    return [...list, ...ok];
  } catch (e) { return list; } finally { clearTimeout(timer); }
}

const MIC = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const STUCK_MS = 8000;                // a link that has been down this long is rebuilt (a short drop usually comes back by itself)
const SLOW_MS = 20000;                // nobody got through for this long: the network probably blocks direct links (needs TURN)

export function createVoice(net, code, uid, onChange) {
  const base = `rooms/${code}/rtc`;
  const peers = new Map();            // remoteUid -> { pc, cid, audio, pending, outbox, ready, created, downSince }
  const early = new Map();            // "uid:cid" -> ICE messages that arrived before their offer
  const seen = new Set();
  const waiting = new Map();          // remoteUid -> since when we have been trying to reach them (kept across rebuilt links)
  let stream = null; let track = null; let ice = ICE_SERVERS;
  let joined = false; let micOk = false; let userMuted = false; let userDeaf = false; let blocked = false;
  let rules = { speak: true, hear: true };
  let lastPlayers = {}; let unsub = null; let timer = null; let chain = Promise.resolve();
  let recovering = null; let wasSlow = false;

  // ---- level meters (Web Audio analysers; nothing is played through them)
  let actx = null;
  const meters = new Map();           // 'me' | remoteUid -> { src, an, buf, lv }
  function audioCtx() {
    if (actx) return actx;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try { actx = new AC(); } catch (e) { actx = null; }
    return actx;
  }
  function dropMeter(key) {
    const m = meters.get(key); if (!m) return;
    try { m.src.disconnect(); } catch (e) { /* ignore */ }
    meters.delete(key);
  }
  function addMeter(key, media) {
    const c = audioCtx(); if (!c || !media) return;
    dropMeter(key);
    try {
      const src = c.createMediaStreamSource(media);
      const an = c.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = 0.2;
      src.connect(an);                                    // not connected to the speakers: it only listens
      meters.set(key, { src, an, buf: new Uint8Array(an.fftSize), lv: 0 });
    } catch (e) { /* no bar for this one; the voice itself is unaffected */ }
  }
  // 0..1, quick to rise and slow to fall; about -55 dB (room noise) = 0 and -15 dB (loud speech) = 1
  function readLevel(m) {
    m.an.getByteTimeDomainData(m.buf);
    let sum = 0;
    for (let i = 0; i < m.buf.length; i++) { const v = (m.buf[i] - 128) / 128; sum += v * v; }
    const db = 20 * Math.log10(Math.sqrt(sum / m.buf.length) || 1e-9);
    const raw = Math.max(0, Math.min(1, (db + 55) / 40));
    m.lv = raw > m.lv ? raw : m.lv * 0.8 + raw * 0.2;
    return m.lv < 0.03 ? 0 : m.lv;
  }

  // `speak` / `hear` are what the game's rules allow; `userMuted` / `userDeaf` are the player's own on/off switches.
  // A sense is live only when the game allows it AND the player did not switch it off.
  const isSlow = () => [...waiting.values()].some((t) => Date.now() - t > SLOW_MS);
  const status = () => ({
    joined, micOk, userMuted, userDeaf, blocked, speak: rules.speak, hear: rules.hear,
    micLive: micOk && rules.speak && !userMuted, earLive: rules.hear && !userDeaf,
    total: peers.size, connected: [...peers.values()].filter((p) => p.pc.connectionState === 'connected').length,
    slow: isSlow(),
  });
  const emit = () => { if (onChange) onChange(status()); };

  function applyRules(silent) {
    if (track) track.enabled = rules.speak && !userMuted;
    for (const p of peers.values()) if (p.audio) p.audio.muted = !rules.hear || userDeaf;
    if (!silent) emit();
  }

  const send = (to, msg) => net.push(`${base}/${to}`, { from: uid, t: net.now(), ...msg });

  function flush(id, peer) {
    peer.ready = true;
    peer.outbox.splice(0).forEach((m) => send(id, m));
  }

  function makePeer(id, cid) {
    const pc = new RTCPeerConnection({ iceServers: ice });
    const peer = { pc, cid, audio: null, pending: [], outbox: [], ready: false, created: Date.now(), downSince: Date.now() };
    if (!waiting.has(id)) waiting.set(id, Date.now());
    if (track) pc.addTrack(track, stream); else pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      const m = { type: 'ice', cid, c: JSON.stringify(e.candidate.toJSON()) };
      if (peer.ready) send(id, m); else peer.outbox.push(m);
    };
    pc.ontrack = (e) => {
      const a = peer.audio || new Audio();
      a.autoplay = true; a.playsInline = true; a.setAttribute('playsinline', '');
      a.srcObject = e.streams[0] || new MediaStream([e.track]);
      a.muted = !rules.hear || userDeaf;
      peer.audio = a;
      addMeter(id, a.srcObject);
      a.play().then(() => { if (blocked) { blocked = false; emit(); } }).catch(() => { blocked = true; emit(); });
    };
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === 'connected') { peer.downSince = 0; waiting.delete(id); } else if (!peer.downSince) peer.downSince = Date.now();
      if (st === 'failed' || st === 'closed') close(id, pc);
      else emit();
    };
    peers.set(id, peer);
    (early.get(`${id}:${cid}`) || []).forEach((c) => peer.pending.push(c));
    early.delete(`${id}:${cid}`);
    emit();
    return peer;
  }

  function close(id, onlyIfPc) {
    const p = peers.get(id);
    if (!p || (onlyIfPc && p.pc !== onlyIfPc)) return;
    peers.delete(id);
    try { p.pc.onconnectionstatechange = null; p.pc.close(); } catch (e) { /* already closed */ }
    if (p.audio) { p.audio.srcObject = null; }
    dropMeter(id);
    emit();
  }

  async function startCall(id) {
    const peer = makePeer(id, Math.random().toString(36).slice(2, 8));
    try {
      await peer.pc.setLocalDescription(await peer.pc.createOffer());
      send(id, { type: 'offer', cid: peer.cid, sdp: JSON.stringify(peer.pc.localDescription) });
      flush(id, peer);
    } catch (e) { console.warn('voice offer failed', e); close(id); }
  }

  async function addPendingIce(peer) {
    for (const c of peer.pending.splice(0)) { try { await peer.pc.addIceCandidate(JSON.parse(c)); } catch (e) { /* stale candidate */ } }
  }

  async function handle(m) {
    const { from, type, cid } = m;
    try {
      if (type === 'offer') {
        close(from);                                   // a fresh offer replaces any old link
        const peer = makePeer(from, cid);
        await peer.pc.setRemoteDescription(JSON.parse(m.sdp));
        await peer.pc.setLocalDescription(await peer.pc.createAnswer());
        send(from, { type: 'answer', cid, sdp: JSON.stringify(peer.pc.localDescription) });
        flush(from, peer);
        await addPendingIce(peer);
      } else if (type === 'answer') {
        const peer = peers.get(from);
        if (!peer || peer.cid !== cid || peer.pc.signalingState !== 'have-local-offer') return;
        await peer.pc.setRemoteDescription(JSON.parse(m.sdp));
        await addPendingIce(peer);
      } else if (type === 'ice') {
        const peer = peers.get(from);
        if (!peer || peer.cid !== cid) { const k = `${from}:${cid}`; early.set(k, (early.get(k) || []).concat(m.c)); return; }
        if (peer.pc.remoteDescription) { try { await peer.pc.addIceCandidate(JSON.parse(m.c)); } catch (e) { /* stale */ } } else peer.pending.push(m.c);
      }
    } catch (e) { console.warn('voice signal failed', type, e); }
  }

  function onInbox(box) {
    if (!box) return;
    const keys = Object.keys(box).filter((k) => !seen.has(k)).sort((a, b) => (box[a].t - box[b].t) || (a < b ? -1 : 1));
    // offers first, so ICE that raced ahead of its offer is simply replayed from `early`
    keys.sort((a, b) => (box[a].type === 'offer' ? -1 : 0) - (box[b].type === 'offer' ? -1 : 0));
    for (const k of keys) {
      seen.add(k);
      chain = chain.then(() => handle(box[k])).then(() => net.remove(`${base}/${uid}/${k}`));
    }
  }

  function sync(players) {
    lastPlayers = players || {};
    if (!joined) return;
    const want = new Set(Object.keys(lastPlayers).filter((id) => id !== uid && lastPlayers[id].voice === true));
    for (const id of [...waiting.keys()]) if (!want.has(id)) waiting.delete(id);
    for (const id of want) if (!peers.has(id) && uid < id) startCall(id);       // the smaller uid always makes the offer
    for (const [id, p] of [...peers]) {
      if (!want.has(id)) close(id);
      // stuck: rebuild it. A link that worked and only dropped gets a few seconds to come back on its own first.
      else if (p.pc.connectionState !== 'connected' && p.downSince && Date.now() - p.downSince > STUCK_MS && Date.now() - p.created > 12000) close(id);
    }
    // the mic died while the page was in the background (another app took it, the phone locked it): get it back
    if (track && track.readyState === 'ended' && !(typeof document !== 'undefined' && document.hidden)) recoverMic();
    const slow = isSlow();
    if (slow !== wasSlow) { wasSlow = slow; emit(); }
  }

  // A new microphone track replaces the dead one on every link (no new handshake needed). If the mic cannot be had again,
  // the mic button says so ("no mic") and a tap on it starts the voice over.
  function watchTrack(tr) {
    tr.addEventListener('ended', () => { if (tr === track && !(typeof document !== 'undefined' && document.hidden)) recoverMic(); });
  }
  function recoverMic() {
    if (recovering || !joined) return recovering;
    const old = track;
    recovering = (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: MIC });
        const tr = s.getAudioTracks()[0];
        if (!tr || !joined) { s.getTracks().forEach((x) => x.stop()); if (!tr) throw new Error('no track'); return; }
        if (stream) stream.getTracks().forEach((x) => x.stop());
        stream = s; track = tr; micOk = true; watchTrack(tr);
        addMeter('me', s);
        for (const p of peers.values()) {
          const snd = p.pc.getSenders().find((x) => x.track === old || (x.track && x.track.kind === 'audio'));
          if (snd) { try { await snd.replaceTrack(tr); } catch (e) { /* that link is rebuilt by sync() */ } }
        }
        applyRules(true);
      } catch (e) {
        if (track === old) { micOk = false; track = null; if (stream) stream.getTracks().forEach((x) => x.stop()); stream = null; dropMeter('me'); }
      } finally { recovering = null; emit(); }
    })();
    return recovering;
  }

  return {
    async join() {
      if (joined) return status();
      const iceP = resolveIce().then((l) => { ice = l; });          // asked in parallel with the mic permission
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: MIC });
        track = stream.getAudioTracks()[0]; micOk = !!track;
        if (track) watchTrack(track);
        addMeter('me', stream);
      } catch (e) { micOk = false; stream = null; track = null; }
      await iceP;
      await net.remove(`${base}/${uid}`);
      unsub = net.on(`${base}/${uid}`, onInbox);
      timer = setInterval(() => sync(lastPlayers), 3000);
      joined = true;
      applyRules(true); emit();
      return status();
    },
    sync,
    setRules(r) {
      if (r.speak === rules.speak && r.hear === rules.hear) return;
      rules = { speak: r.speak, hear: r.hear };
      applyRules();
    },
    setUserMuted(v) { userMuted = !!v; applyRules(); },
    setUserDeaf(v) { userDeaf = !!v; applyRules(); },
    resumeAudio() {
      if (actx && actx.state === 'suspended') actx.resume().catch(() => {});       // browsers keep audio contexts asleep until a tap
      peers.forEach((p) => p.audio && p.audio.play().then(() => { blocked = false; emit(); }).catch(() => {}));
    },
    wake() { if (actx && actx.state === 'suspended') actx.resume().catch(() => {}); },       // called on every tap: a tap is what lets the browser start audio
    // back from the background: a mic the system took away is fetched again, and audio that was paused is played again
    resume() {
      if (!joined) return;
      if (track && track.readyState === 'ended') recoverMic();
      peers.forEach((p) => { if (p.audio && p.audio.paused) p.audio.play().catch(() => {}); });
    },
    recoverMic,
    // { me, ear, <uid>: ... } each 0..1. A muted / locked mic and silenced headphones read 0, so the bars never show
    // something the rules say this player cannot do (the Deaf must not see "somebody is talking").
    levels() {
      const out = { me: 0, ear: 0 };
      if (!joined) return out;
      if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
      const me = meters.get('me');
      if (me) { const l = readLevel(me); out.me = micOk && rules.speak && !userMuted ? l : 0; }
      const hearing = rules.hear && !userDeaf;
      for (const [key, m] of meters) {
        if (key === 'me') continue;
        const l = hearing ? readLevel(m) : 0;
        out[key] = l; if (l > out.ear) out.ear = l;
      }
      return out;
    },
    async leave() {
      if (!joined) return;
      joined = false;
      clearInterval(timer); if (unsub) unsub();
      [...peers.keys()].forEach((id) => close(id));
      [...meters.keys()].forEach(dropMeter);
      if (actx) { try { actx.close(); } catch (e) { /* ignore */ } actx = null; }
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = null; track = null; micOk = false; blocked = false; waiting.clear(); wasSlow = false;
      try { await net.remove(`${base}/${uid}`); } catch (e) { /* room may be gone */ }
      emit();
    },
    status,
    _peers: peers,       // exposed for tests
  };
}
