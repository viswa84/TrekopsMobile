/**
 * IncomingCallModal
 * Global overlay rendered in app/(admin)/_layout.jsx.
 * Visible whenever callState === 'ringing-in'.
 */
import { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Phone, PhoneIncoming, PhoneOff } from 'lucide-react-native';
import { useCall } from '../../context/CallContext';
import { useCompanyTheme } from '../../context/CompanyThemeContext';
import { maskPhone } from '../../utils/format';
import { radius, spacing, typography } from '../../theme';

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
        Animated.timing(pulse, { toValue: 1.15, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1,    duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [visible, pulse]);

  if (!visible) return null;

  const displayName = incomingPhone ? maskPhone(incomingPhone) : 'Unknown';

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* ── header ── */}
          <View style={[styles.header, { backgroundColor: primary[600] }]}>
            <Animated.View style={{ transform: [{ scale: pulse }] }}>
              <View style={styles.iconCircle}>
                <PhoneIncoming size={28} color="#FFFFFF" />
              </View>
            </Animated.View>
            <Text style={styles.headerTitle}>Incoming Call</Text>
            <Text style={styles.headerSub}>WhatsApp Voice</Text>
          </View>

          {/* ── caller info ── */}
          <View style={styles.body}>
            <View style={[styles.avatar, { backgroundColor: primary[100] }]}>
              <Text style={[styles.avatarText, { color: primary[700] }]}>
                {(incomingPhone ?? '?').slice(-2)}
              </Text>
            </View>
            <Text style={styles.callerName}>{displayName}</Text>
            <Text style={styles.callerSub}>is calling you via WhatsApp</Text>
          </View>

          {/* ── actions ── */}
          <View style={styles.actions}>
            <Pressable
              onPress={rejectCall}
              style={({ pressed }) => [styles.btn, styles.btnDecline, pressed && { opacity: 0.85 }]}
            >
              <PhoneOff size={22} color="#FFFFFF" />
              <Text style={styles.btnText}>Decline</Text>
            </Pressable>

            <Pressable
              onPress={answerCall}
              style={({ pressed }) => [styles.btn, styles.btnAnswer, { backgroundColor: primary[600] }, pressed && { opacity: 0.85 }]}
            >
              <Phone size={22} color="#FFFFFF" />
              <Text style={styles.btnText}>Answer</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing[6],
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: radius['2xl'],
    overflow: 'hidden',
  },
  header: {
    alignItems: 'center',
    paddingVertical: spacing[6],
    gap: spacing[2],
  },
  iconCircle: {
    width: 64, height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: typography.size.xl, fontWeight: typography.weight.bold, color: '#FFFFFF' },
  headerSub: { fontSize: typography.size.sm, color: 'rgba(255,255,255,0.8)' },
  body: {
    alignItems: 'center',
    paddingVertical: spacing[6],
    gap: spacing[2],
  },
  avatar: {
    width: 72, height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[2],
  },
  avatarText: { fontSize: typography.size['3xl'], fontWeight: typography.weight.bold },
  callerName: { fontSize: typography.size.xl, fontWeight: typography.weight.bold, color: '#0F172A' },
  callerSub: { fontSize: typography.size.sm, color: '#64748B' },
  actions: {
    flexDirection: 'row',
    padding: spacing[5],
    gap: spacing[3],
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[2],
    paddingVertical: spacing[4],
    borderRadius: radius.xl,
  },
  btnDecline: { backgroundColor: '#DC2626' },
  btnAnswer: {},
  btnText: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: '#FFFFFF' },
});
