/**
 * ActiveCallScreen — WhatsApp-style full-screen call overlay
 *
 * Mounted globally in app/_layout.jsx so it covers any screen the user is on.
 * Visible whenever callState ∈ { 'dialing', 'in-call' }.
 *
 * Design mirrors WhatsApp's native call screen:
 *   • Dark gradient background (slate-900 → emerald-900)
 *   • Large avatar (96 px) with pulsing ring while dialing
 *   • Caller name + number + status line ("Calling…", "Ringing…", duration)
 *   • Bottom action row: Mute · Speaker · End Call (red, larger)
 */
import { useEffect, useRef } from 'react';
import {
  Animated, Easing, Modal, Platform, Pressable,
  StatusBar, StyleSheet, Text, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Mic, MicOff, PhoneOff, Volume2, VolumeX,
} from 'lucide-react-native';
import { useCall } from '../../context/CallContext';
import { useCompanyTheme } from '../../context/CompanyThemeContext';
import { maskPhone } from '../../utils/format';
import { typography } from '../../theme';

function pad(n) { return String(n).padStart(2, '0'); }
function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}:${pad(m % 60)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

function getInitials(name) {
  if (!name) return '?';
  return name
    .replace(/\D/g, '') // strip non-digits if it's a phone number
    .slice(-2) || name.slice(0, 2).toUpperCase();
}

export function ActiveCallScreen() {
  const {
    callState, activePhone, callDuration, isMuted, callError,
    toggleMute, terminateCall,
  } = useCall();
  const { primary } = useCompanyTheme();

  // Pulse for "dialing" state
  const pulse = useRef(new Animated.Value(1)).current;
  // Speaker toggle (UI-only for now — full speaker routing needs InCallManager)
  const speakerOn = useRef(false);

  const visible = callState === 'dialing' || callState === 'in-call';

  useEffect(() => {
    if (callState !== 'dialing') { pulse.setValue(1); return; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.18, duration: 800,
          easing: Easing.inOut(Easing.ease), useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1, duration: 800,
          easing: Easing.inOut(Easing.ease), useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [callState, pulse]);

  if (!visible) return null;

  const displayName  = activePhone ? maskPhone(activePhone) : 'Unknown';
  const initials     = getInitials(activePhone);
  const statusLine   = callState === 'dialing'
    ? 'Calling…'
    : `${formatDuration(callDuration)}`;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent
           onRequestClose={terminateCall}>
      <StatusBar barStyle="light-content" backgroundColor="#0F172A" />

      <LinearGradient
        colors={[ '#0B1120', primary[900] || '#064E3B', '#0B1120' ]}
        locations={[0, 0.55, 1]}
        style={styles.root}
      >
        {/* ── Top label ─────────────────────────────────────── */}
        <View style={styles.topBar}>
          <Text style={styles.topLabel}>WhatsApp Voice</Text>
        </View>

        {/* ── Avatar + name + status ─────────────────────────── */}
        <View style={styles.center}>
          <Animated.View
            style={[
              styles.avatarRing,
              { transform: [{ scale: pulse }], borderColor: primary[400] || '#34D399' },
            ]}
          >
            <View style={[styles.avatar, { backgroundColor: primary[600] || '#059669' }]}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
          </Animated.View>

          <Text style={styles.name} numberOfLines={1}>{displayName}</Text>
          <Text style={styles.phone}>{activePhone}</Text>

          <View style={styles.statusRow}>
            <View style={[
              styles.statusDot,
              { backgroundColor: callState === 'in-call' ? '#34D399' : '#FBBF24' },
            ]} />
            <Text style={styles.statusText}>
              {callState === 'dialing' ? 'Calling…' : `In call · ${statusLine}`}
            </Text>
          </View>

          {callError ? (
            <Text style={styles.errorText} numberOfLines={3}>{callError}</Text>
          ) : null}
        </View>

        {/* ── Action row ─────────────────────────────────────── */}
        <View style={styles.actions}>
          {/* Mute */}
          <Pressable
            onPress={toggleMute}
            style={({ pressed }) => [
              styles.actionBtn,
              isMuted && styles.actionBtnActive,
              pressed && { opacity: 0.7 },
            ]}
          >
            {isMuted
              ? <MicOff size={26} color="#0F172A" />
              : <Mic    size={26} color="#FFFFFF" />}
            <Text style={[styles.actionLabel, isMuted && { color: '#0F172A' }]}>
              {isMuted ? 'Muted' : 'Mute'}
            </Text>
          </Pressable>

          {/* Speaker — UI placeholder. Full routing requires react-native-incall-manager */}
          <Pressable
            onPress={() => { speakerOn.current = !speakerOn.current; }}
            style={({ pressed }) => [styles.actionBtn, pressed && { opacity: 0.7 }]}
          >
            <Volume2 size={26} color="#FFFFFF" />
            <Text style={styles.actionLabel}>Speaker</Text>
          </Pressable>

          {/* End call */}
          <Pressable
            onPress={terminateCall}
            style={({ pressed }) => [
              styles.endBtn,
              pressed && { opacity: 0.85, transform: [{ scale: 0.95 }] },
            ]}
          >
            <PhoneOff size={30} color="#FFFFFF" />
          </Pressable>
        </View>
      </LinearGradient>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
    paddingBottom: 60,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
  },

  /* top */
  topBar: { alignItems: 'center' },
  topLabel: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.semibold,
    color: 'rgba(255,255,255,0.6)',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },

  /* center block */
  center: { alignItems: 'center', gap: 14 },

  avatarRing: {
    width: 132,
    height: 132,
    borderRadius: 66,
    borderWidth: 3,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 116,
    height: 116,
    borderRadius: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 44,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 1,
  },

  name: {
    fontSize: typography.size['2xl'],
    fontWeight: typography.weight.bold,
    color: '#FFFFFF',
    marginTop: 8,
  },
  phone: {
    fontSize: typography.size.base,
    color: 'rgba(255,255,255,0.7)',
    fontVariant: ['tabular-nums'],
  },

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: {
    fontSize: typography.size.sm,
    color: '#FFFFFF',
    fontWeight: typography.weight.medium,
    fontVariant: ['tabular-nums'],
  },

  errorText: {
    marginTop: 18,
    fontSize: typography.size.sm,
    color: '#FCA5A5',
    textAlign: 'center',
    paddingHorizontal: 16,
  },

  /* actions */
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  actionBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  actionBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  actionLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#FFFFFF',
    marginTop: 2,
  },
  endBtn: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#DC2626',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
});
