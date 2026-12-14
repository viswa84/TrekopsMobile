/**
 * IncomingCallModal
 * Global overlay rendered in app/(admin)/_layout.jsx.
 * Visible whenever callState === 'ringing-in'.
 */
import { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { Phone, PhoneOff, PhoneIncoming } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCall } from '../../context/CallContext';
import { useCompanyTheme } from '../../context/CompanyThemeContext';
import { maskPhone } from '../../utils/format';
import { typography } from '../../theme';

function getInitials(name) {
  if (!name) return '?';
  return name.replace(/\D/g, '').slice(-2) || name.slice(0, 2).toUpperCase();
}

export function IncomingCallModal() {
  const { callState, incomingPhone, answerCall, rejectCall } = useCall();
  const { primary } = useCompanyTheme();
  const pulse = useRef(new Animated.Value(1)).current;

  const visible = callState === 'ringing-in';

  /* ── pulse animation ──────────────────────────────── */
  useEffect(() => {
    if (!visible) { pulse.setValue(1); return; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.15, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1,    duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [visible, pulse]);

  if (!visible) return null;

  const displayName = incomingPhone ? maskPhone(incomingPhone) : 'Unknown';
  const initials = getInitials(incomingPhone);

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <StatusBar barStyle="light-content" backgroundColor="#0F172A" />

      <LinearGradient
        colors={[ '#0B1120', primary[900] || '#064E3B', '#0B1120' ]}
        locations={[0, 0.55, 1]}
        style={styles.root}
      >
        {/* ── Top label ─────────────────────────────────────── */}
        <View style={styles.topBar}>
          <View style={styles.encryptionPill}>
            <Text style={styles.topLabel}>WhatsApp Voice Call</Text>
          </View>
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
          <Text style={styles.phone}>{incomingPhone}</Text>

          <View style={styles.statusRow}>
            <PhoneIncoming size={16} color="#34D399" />
            <Text style={styles.statusText}>Incoming...</Text>
          </View>
        </View>

        {/* ── Actions ── */}
        <View style={styles.actions}>
          {/* Decline */}
          <View style={styles.actionColumn}>
            <Pressable
              onPress={rejectCall}
              style={({ pressed }) => [
                styles.btn, styles.btnDecline,
                pressed && { opacity: 0.85, transform: [{ scale: 0.95 }] }
              ]}
            >
              <PhoneOff size={32} color="#FFFFFF" />
            </Pressable>
            <Text style={styles.actionLabel}>Decline</Text>
          </View>

          {/* Answer */}
          <View style={styles.actionColumn}>
            <Pressable
              onPress={answerCall}
              style={({ pressed }) => [
                styles.btn, styles.btnAnswer,
                pressed && { opacity: 0.85, transform: [{ scale: 0.95 }] }
              ]}
            >
              <Phone size={32} color="#FFFFFF" />
            </Pressable>
            <Text style={styles.actionLabel}>Answer</Text>
          </View>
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
  encryptionPill: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 999,
  },
  topLabel: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.medium,
    color: 'rgba(255,255,255,0.7)',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },

  /* center block */
  center: { alignItems: 'center', gap: 14, marginTop: -40 },
  avatarRing: {
    width: 140, height: 140,
    borderRadius: 70,
    borderWidth: 3,
    padding: 4,
    alignItems: 'center', justifyContent: 'center',
  },
  avatar: {
    width: 122, height: 122,
    borderRadius: 61,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 48, fontWeight: '900', color: '#FFFFFF', letterSpacing: 1 },
  name: { fontSize: typography.size['3xl'], fontWeight: typography.weight.bold, color: '#FFFFFF', marginTop: 12 },
  phone: { fontSize: typography.size.lg, color: 'rgba(255,255,255,0.7)', fontVariant: ['tabular-nums'] },
  
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  statusText: { fontSize: typography.size.base, color: '#34D399', fontWeight: typography.weight.semibold },

  /* actions */
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 40,
    marginBottom: 20,
  },
  actionColumn: {
    alignItems: 'center',
    gap: 12,
  },
  btn: {
    width: 76, height: 76,
    borderRadius: 38,
    alignItems: 'center', justifyContent: 'center',
    shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
  btnDecline: { backgroundColor: '#EF4444', shadowColor: '#EF4444' },
  btnAnswer: { backgroundColor: '#22C55E', shadowColor: '#22C55E' },
  actionLabel: { fontSize: typography.size.sm, color: '#FFFFFF', fontWeight: typography.weight.medium },
});
