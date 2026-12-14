/**
 * CallContext — Global WhatsApp Call State Machine
 *
 * Ported directly from TrailDesk/src/hooks/useWhatsAppCall.js to match
 * the web behaviour exactly so both clients work against the same backend.
 *
 * callState values:
 *   'idle'                  — no active call
 *   'dialing'               — outbound offer sent, waiting for SDP answer
 *   'ringing-in'            — inbound call ringing
 *   'in-call'               — audio connected (either direction)
 *   'needs-permission'      — /initiate returned 409 needsPermission:true
 *   'permission-requested'  — permission request message sent to user
 *
 * WebRTC:
 *   react-native-webrtc registers RTCPeerConnection on the global scope
 *   when installed in a development build. We check global.RTCPeerConnection
 *   so no require() call appears in the bundle (avoids Metro resolution
 *   errors in Expo Go / web smoke tests).
 *
 *   To enable real audio:
 *     npx expo install react-native-webrtc
 *     npx expo prebuild && npx expo run:ios (or run:android)
 *
 *   Until then: call UI, socket events, and REST calls all work;
 *   only the audio stream is absent.
 */
import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
} from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { Audio } from 'expo-av';
import RNCallKeep from 'react-native-callkeep';
import { config } from '../lib/config';
import { getCachedToken, storage } from '../lib/storage';
import { useSocket } from './SocketContext';

/* ─── WebRTC helpers ────────────────────────────────────────
 * react-native-webrtc exports RTCPeerConnection + mediaDevices as named
 * exports. We require it lazily inside try/catch so the module also loads
 * in Expo Go / web (where the package isn't bundled) without crashing —
 * those environments fall back to the browser/global APIs.
 */
let _rnWebrtc = null;
function getRNWebRTC() {
  if (_rnWebrtc !== null) return _rnWebrtc; // memoised (null OR object)
  try {
    // eslint-disable-next-line global-require
    _rnWebrtc = require('react-native-webrtc');
    console.log('[Call] react-native-webrtc loaded ✓');
  } catch {
    _rnWebrtc = false; // sentinel: package not installed
    console.log('[Call] react-native-webrtc not available (Expo Go or web)');
  }
  return _rnWebrtc || null;
}

function getRTCPeerConnection() {
  // 1. Native dev build with react-native-webrtc
  const rn = getRNWebRTC();
  if (rn?.RTCPeerConnection) return rn.RTCPeerConnection;
  // 2. Web (browser) fallback
  if (typeof window !== 'undefined' && window.RTCPeerConnection) return window.RTCPeerConnection;
  // 3. Some envs expose globally
  if (typeof global !== 'undefined' && global.RTCPeerConnection) return global.RTCPeerConnection;
  return null;
}

function getMediaDevices() {
  const rn = getRNWebRTC();
  if (rn?.mediaDevices) return rn.mediaDevices;
  if (typeof navigator !== 'undefined' && navigator.mediaDevices) return navigator.mediaDevices;
  if (typeof global !== 'undefined' && global.navigator?.mediaDevices) return global.navigator.mediaDevices;
  return null;
}

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

/** Wait for ICE gathering to complete (max 3 s safety timeout). */
function waitForIce(pc) {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const check = () => {
      if (pc.iceGatheringState === 'complete') {
        pc.removeEventListener('icegatheringstatechange', check);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', check);
    setTimeout(resolve, 3000);
  });
}

/* ─── REST helper ───────────────────────────────────────────
 * Mirrors the web's callApi exactly — throws a proper Error with
 * .needsPermission flag so callers can inspect it.
 */
async function callApi(path, body) {
  const token = getCachedToken() || (await storage.getToken());
  const ctrl  = new AbortController();
  const tid   = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res  = await fetch(`${config.apiBaseUrl}/api/calls${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token ? `Bearer ${token}` : '',
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const json = await res.json().catch(() => ({}));

    // 409 needsPermission — surface as a typed error (not a generic failure)
    if (res.status === 409 && json?.needsPermission) {
      const err = new Error('needs-permission');
      err.needsPermission = true;
      err.phone = body?.phone;
      throw err;
    }

    if (!res.ok || json?.success === false) {
      const raw = json?.error || json;
      throw new Error(typeof raw === 'string' ? raw : JSON.stringify(raw));
    }
    return json;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`/api/calls${path} timed out`);
    throw e;
  } finally {
    clearTimeout(tid);
  }
}

/* ─── Terminal callStatus values (matches web) ──────────────
 * Meta sends these in UPPERCASE — we normalise before checking.
 */
const TERMINAL_STATUSES = new Set([
  'completed', 'failed', 'rejected', 'missed',
  'terminated', 'ended', 'canceled', 'busy',
  'declined', 'no_answer',
]);

/* ─── Context ───────────────────────────────────────────── */
const CallContext = createContext({
  callState: 'idle',
  activePhone: null,
  incomingPhone: null,
  incomingCallId: null,
  callDuration: 0,
  isMuted: false,
  callError: null,
  startCall: async () => {},
  answerCall: async () => {},
  rejectCall: async () => {},
  terminateCall: async () => {},
  requestPermission: async () => {},
  toggleMute: () => {},
});

export function CallProvider({ children }) {
  // ⚠️ CRITICAL: Use `socket` (the actual instance), NOT `ref` (the ref object).
  //
  // The ref object is STABLE across renders, so a useEffect that depends on it
  // runs only once — at mount time, when socketRef.current is still null. The
  // listeners would then NEVER be registered, because the effect never re-runs
  // when the socket connects later.
  //
  // `socket` is exposed by SocketContext as `socketRef.current`, which becomes
  // the real socket instance once setConnected(true) fires. Using it as the
  // dependency means: effect skips while null, then re-runs and registers
  // listeners the moment the socket is alive.
  //
  // This was the root cause of "calls never connect on mobile" — incomingCall
  // events were being emitted into the room while the mobile had no listeners.
  const { socket, connected } = useSocket();

  const [callState,    setCallState]    = useState('idle');
  const [activePhone,  setActivePhone]  = useState(null);
  const [incomingData, setIncomingData] = useState(null); // { callId, phone, sdpOffer }
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted,      setIsMuted]      = useState(false);
  const [callError,    setCallError]    = useState(null);

  // Refs that stay in sync with state — used in socket handlers to avoid
  // stale-closure bugs (same pattern as web useWhatsAppCall.js)
  const callStateRef    = useRef('idle');
  const activeCallIdRef = useRef(null);
  const pcRef           = useRef(null);
  const localStreamRef  = useRef(null);
  const timerRef        = useRef(null);
  const incomingSoundRef = useRef(null);
  const outgoingSoundRef = useRef(null);

  // Keep callStateRef in sync
  useEffect(() => { callStateRef.current = callState; }, [callState]);

  /* ── timer ────────────────────────────────────────────── */
  const startTimer = useCallback(() => {
    setCallDuration(0);
    timerRef.current = setInterval(() => setCallDuration(d => d + 1), 1000);
  }, []);

  /* ── teardown ─────────────────────────────────────────── */
  const teardown = useCallback((nextState = 'idle') => {
    clearInterval(timerRef.current);
    timerRef.current = null;
    try {
      if (pcRef.current) {
        pcRef.current.ontrack               = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.close();
        pcRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(t => t.stop());
        localStreamRef.current = null;
      }
    } catch {}
    activeCallIdRef.current = null;
    setCallState(nextState);
    setActivePhone(null);
    setIncomingData(null);
    setCallDuration(0);
    setIsMuted(false);
    if (nextState === 'idle') setCallError(null);
  }, []);

  useEffect(() => () => teardown(), [teardown]);

  /* ── build RTCPeerConnection with mic ─────────────────── */
  const buildPC = useCallback(async () => {
    const RTC = getRTCPeerConnection();
    const md  = getMediaDevices();
    if (!RTC || !md) return null; // no WebRTC available (Expo Go)

    const pc = new RTC(RTC_CONFIG);

    // ── Connection-state watcher ────────────────────────────────────────
    //
    // WebRTC state semantics (per W3C):
    //   • 'failed' / 'closed' → PERMANENT — tear down immediately.
    //   • 'disconnected'      → TRANSIENT — connection MAY recover. On mobile
    //     networks and especially on the iOS simulator, ICE briefly enters
    //     this state during normal call establishment (Wi-Fi/cell handoff,
    //     candidate re-gathering). The OLD code tore the call down on the
    //     first 'disconnected' event, which is exactly the "call connects
    //     then immediately disconnects" bug. Now we wait 8s, then re-check
    //     state — only if STILL disconnected do we end the call.
    //
    //   • 'connected' / 'completed' → cancels any pending teardown timer.
    //
    // The web (TrailDesk) doesn't hit this as often because browser WebRTC
    // is more stable; on react-native-webrtc the transient disconnect is
    // very common during the first 1-3 seconds of a call.
    let disconnectTimer = null;
    const handleStateChange = (state) => {
      // Permanent — end immediately
      if (state === 'failed' || state === 'closed') {
        if (disconnectTimer) { clearTimeout(disconnectTimer); disconnectTimer = null; }
        console.log('[Call] peer state =', state, '— tearing down');
        teardown('idle');
        return;
      }
      // Transient — wait for recovery
      if (state === 'disconnected') {
        if (disconnectTimer) return; // already waiting
        console.log('[Call] peer state = disconnected — waiting 8s for recovery');
        disconnectTimer = setTimeout(() => {
          const ice = pc.iceConnectionState;
          const con = pc.connectionState;
          if (ice === 'disconnected' || ice === 'failed' || con === 'disconnected' || con === 'failed') {
            console.log('[Call] still disconnected after 8s — tearing down');
            teardown('idle');
          } else {
            console.log('[Call] recovered, ice=', ice, 'con=', con);
          }
          disconnectTimer = null;
        }, 8000);
        return;
      }
      // Recovered — cancel pending teardown
      if (state === 'connected' || state === 'completed') {
        if (disconnectTimer) {
          console.log('[Call] connection recovered — cancelling pending teardown');
          clearTimeout(disconnectTimer);
          disconnectTimer = null;
        }
      }
    };
    pc.onconnectionstatechange    = () => handleStateChange(pc.connectionState);
    pc.oniceconnectionstatechange = () => handleStateChange(pc.iceConnectionState);

    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          throw new Error('Microphone permission is required for voice calling');
        }
      } catch (err) {
        throw new Error('Failed to request microphone permission');
      }
    }

    const stream = await md.getUserMedia({ audio: true, video: false });
    localStreamRef.current = stream;
    stream.getTracks().forEach(t => pc.addTrack(t, stream));
    pcRef.current = pc;
    return pc;
  }, [teardown]);

  /* ── socket listeners ─────────────────────────────────── */
  // Depends on `socket` (real instance) AND `connected` so the effect re-fires
  // every time the connection cycles. Without this, a disconnect/reconnect
  // would leave us with stale listeners attached to a dead socket.
  useEffect(() => {
    if (!socket) {
      console.log('[Call] socket not ready — skipping listener registration');
      return;
    }
    console.log('[Call] registering socket listeners on socket id=', socket.id, 'connected=', connected);

    const onIncomingCall = ({ callId, phone, sdpOffer }) => {
      console.log('[Call] ⇢ incomingCall received from server', { callId, phone, hasSdp: !!sdpOffer });
      if (callStateRef.current !== 'idle') {
        console.log('[Call] ignoring incomingCall — already in state', callStateRef.current);
        return;
      }
      activeCallIdRef.current = callId;
      setIncomingData({ callId, phone, sdpOffer });
      setActivePhone(phone);
      setCallState('ringing-in');
    };

    const onCallStatus = ({ callId, status }) => {
      console.log('[Call] ⇢ callStatus received', { callId, status });
      if (!status) return;
      const norm = String(status).toLowerCase();
      if (!TERMINAL_STATUSES.has(norm)) return;
      const activeId = activeCallIdRef.current;
      if (!callId || activeId === callId || activeId === null) {
        console.log('[Call] tearing down due to terminal status');
        teardown('idle');
      }
    };

    const onCallEvent = ({ callId, sdp, sdpType }) => {
      console.log('[Call] ⇢ callEvent received', { callId, sdpType });
      // Outbound: backend relays Meta's SDP answer via socket
      if (sdpType === 'answer' && sdp && pcRef.current) {
        pcRef.current
          .setRemoteDescription({ type: 'answer', sdp })
          .then(() => { setCallState('in-call'); startTimer(); })
          .catch(e => setCallError(e.message));
      }
    };

    const onPermissionGranted = ({ phone }) => {
      console.log('[Call] ⇢ callPermissionGranted', { phone });
      const cur = callStateRef.current;
      if (cur === 'needs-permission' || cur === 'permission-requested') {
        setCallState('idle');
        setCallError(null);
      }
    };

    socket.on('incomingCall',          onIncomingCall);
    socket.on('callStatus',            onCallStatus);
    socket.on('callEvent',             onCallEvent);
    socket.on('callPermissionGranted', onPermissionGranted);

    return () => {
      console.log('[Call] removing socket listeners');
      socket.off('incomingCall',          onIncomingCall);
      socket.off('callStatus',            onCallStatus);
      socket.off('callEvent',             onCallEvent);
      socket.off('callPermissionGranted', onPermissionGranted);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, connected, teardown, startTimer]);

  /* ── startCall (outbound) ─────────────────────────────── */
  const startCall = useCallback(async (phone) => {
    console.log('[Call] startCall invoked for', phone, '| current state:', callState);
    if (!phone) {
      console.log('[Call] startCall aborted: no phone');
      return;
    }
    if (callState !== 'idle') {
      console.log('[Call] startCall aborted: not idle (state=' + callState + ')');
      return;
    }
    setCallError(null);
    setActivePhone(phone);
    setCallState('dialing');

    try {
      console.log('[Call] building peer connection…');
      const pc = await buildPC();
      console.log('[Call] PC built:', pc ? 'YES (real WebRTC)' : 'NO (Expo Go without react-native-webrtc)');

      let sdpOffer = null;
      if (pc) {
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        console.log('[Call] waiting for ICE gathering…');
        await waitForIce(pc);
        sdpOffer = pc.localDescription.sdp;
        console.log('[Call] SDP offer ready, length:', sdpOffer?.length);
      } else {
        // No WebRTC — Expo Go cannot make real calls because there's no
        // native WebRTC binding. Surface a clear, actionable error.
        throw new Error(
          'Voice calling requires a development build.\n' +
          'Run: npx expo install react-native-webrtc && npx expo prebuild'
        );
      }

      console.log('[Call] POST /api/calls/initiate to', phone);
      const result = await callApi('/initiate', { phone, sdpOffer });
      console.log('[Call] /initiate response:', { callId: result.callId, hasAnswerSdp: !!result.sdpAnswer });
      activeCallIdRef.current = result.callId;

      if (result.sdpAnswer && pc) {
        await pc.setRemoteDescription({ type: 'answer', sdp: result.sdpAnswer });
        setCallState('in-call');
        startTimer();
        console.log('[Call] in-call (SDP answer applied from /initiate)');
      } else {
        console.log('[Call] waiting for SDP answer via socket callEvent…');
      }
    } catch (e) {
      console.error('[Call] startCall FAILED:', e?.message || e, e?.needsPermission ? '(needs-permission)' : '');
      if (e.needsPermission) {
        teardown('needs-permission');
        setActivePhone(phone); // restore after teardown clears it
        return;
      }
      setCallError(e.message);
      teardown('idle');
    }
  }, [callState, buildPC, teardown, startTimer]);

  /* ── answerCall (inbound) ─────────────────────────────── */
  const answerCall = useCallback(async () => {
    if (callState !== 'ringing-in' || !incomingData) return;
    setCallError(null);

    try {
      const { callId, sdpOffer } = incomingData;
      const pc = await buildPC();

      if (!pc) throw new Error(
        'Voice calling requires a development build.\n' +
        'Run: npx expo install react-native-webrtc && npx expo prebuild'
      );

      await pc.setRemoteDescription({ type: 'offer', sdp: sdpOffer });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIce(pc);

      await callApi('/answer', { callId, sdpAnswer: pc.localDescription.sdp });
      activeCallIdRef.current = callId;
      setCallState('in-call');
      startTimer();
    } catch (e) {
      setCallError(e.message);
      teardown('idle');
    }
  }, [callState, incomingData, buildPC, teardown, startTimer]);

  /* ── rejectCall ───────────────────────────────────────── */
  const rejectCall = useCallback(async () => {
    const id = incomingData?.callId ?? activeCallIdRef.current;
    teardown('idle');
    if (id) { try { await callApi('/reject', { callId: id }); } catch {} }
  }, [incomingData, teardown]);

  /* ── terminateCall ────────────────────────────────────── */
  const terminateCall = useCallback(async () => {
    const id = activeCallIdRef.current;
    teardown('idle'); // release mic immediately
    if (id) { try { await callApi('/terminate', { callId: id }); } catch {} }
    RNCallKeep.endAllCalls();
  }, [teardown]);

  /* ── CallKeep integration ─────────────────────────────── */
  useEffect(() => {
    const answerListener = ({ callUUID }) => {
      // The user tapped Answer on the native screen
      if (incomingData?.callId === callUUID || !incomingData) {
        answerCall();
      }
    };
    
    const endListener = ({ callUUID }) => {
      // The user tapped Decline/End on the native screen
      rejectCall();
    };

    RNCallKeep.addEventListener('answerCall', answerListener);
    RNCallKeep.addEventListener('endCall', endListener);

    return () => {
      RNCallKeep.removeEventListener('answerCall');
      RNCallKeep.removeEventListener('endCall');
    };
  }, [answerCall, rejectCall, incomingData]);

  /* ── requestPermission ────────────────────────────────── */
  const requestPermission = useCallback(async (phone) => {
    setCallError(null);
    try {
      await callApi('/permission/request', { phone });
      setCallState('permission-requested');
    } catch (e) {
      setCallError(`Failed to send request: ${e.message}`);
    }
  }, []);

  /* ── toggleMute ───────────────────────────────────────── */
  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    setIsMuted(m => {
      const next = !m;
      localStreamRef.current.getAudioTracks().forEach(t => { t.enabled = !next; });
      return next;
    });
  }, []);

  /* ── ringtones ────────────────────────────────────────── */
  useEffect(() => {
    Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      shouldDuckAndroid: true,
    }).catch(e => console.log('[Call] Audio mode error:', e));

    let isMounted = true;

    const playIncoming = async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(
          require('../../assets/sounds/ringtone-incoming.mp3'),
          { isLooping: true }
        );
        if (!isMounted || callStateRef.current !== 'ringing-in') { 
          await sound.unloadAsync(); 
          return; 
        }
        incomingSoundRef.current = sound;
        await sound.playAsync();
      } catch (e) { console.log('[Call] Incoming sound error:', e); }
    };

    const playOutgoing = async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(
          require('../../assets/sounds/ringtone-outgoing.mp3'),
          { isLooping: true }
        );
        if (!isMounted || callStateRef.current !== 'dialing') { 
          await sound.unloadAsync(); 
          return; 
        }
        outgoingSoundRef.current = sound;
        await sound.playAsync();
      } catch (e) { console.log('[Call] Outgoing sound error:', e); }
    };

    const stopSounds = async () => {
      if (incomingSoundRef.current) {
        await incomingSoundRef.current.stopAsync().catch(() => {});
        await incomingSoundRef.current.unloadAsync().catch(() => {});
        incomingSoundRef.current = null;
      }
      if (outgoingSoundRef.current) {
        await outgoingSoundRef.current.stopAsync().catch(() => {});
        await outgoingSoundRef.current.unloadAsync().catch(() => {});
        outgoingSoundRef.current = null;
      }
    };

    if (callState === 'ringing-in') {
      playIncoming();
    } else if (callState === 'dialing') {
      playOutgoing();
    } else {
      stopSounds();
    }

    return () => {
      isMounted = false;
      stopSounds();
    };
  }, [callState]);

  return (
    <CallContext.Provider value={{
      callState,
      activePhone,
      incomingPhone:  incomingData?.phone  ?? null,
      incomingCallId: incomingData?.callId ?? null,
      callDuration,
      isMuted,
      callError,
      startCall,
      answerCall,
      rejectCall,
      terminateCall,
      requestPermission,
      toggleMute,
    }}>
      {children}
    </CallContext.Provider>
  );
}

export const useCall = () => useContext(CallContext);
