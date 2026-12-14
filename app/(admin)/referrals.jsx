/**
 * Admin — Referrals (program + active codes)
 * getReferralSettings · updateReferralSettings · getReferrals · updateReferral
 */
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal as RNModal,
  Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, Gift, Pencil, Phone, Settings, Users, X } from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import Card from '../../src/components/ui/Card';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { useToast } from '../../src/context/ToastContext';
import { GET_REFERRALS, GET_REFERRAL_SETTINGS } from '../../src/graphql/queries';
import { UPDATE_REFERRAL, UPDATE_REFERRAL_SETTINGS } from '../../src/graphql/mutations';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';
import { formatINR, maskPhone } from '../../src/utils/format';

export default function ReferralsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const settingsQ = useQuery(GET_REFERRAL_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const refsQ = useQuery(GET_REFERRALS, { fetchPolicy: 'cache-and-network' });
  const [updateSettings, { loading: savingS }] = useMutation(UPDATE_REFERRAL_SETTINGS, { refetchQueries: [{ query: GET_REFERRAL_SETTINGS }] });
  const [updateRef] = useMutation(UPDATE_REFERRAL, { refetchQueries: [{ query: GET_REFERRALS }] });

  const settings = settingsQ.data?.getReferralSettings;
  const referrals = refsQ.data?.getReferrals ?? [];

  const [enabled, setEnabled] = useState(true);
  const [discount, setDiscount] = useState('');
  const [maxUses, setMaxUses] = useState('');
  useEffect(() => {
    if (settings) {
      setEnabled(settings.enabled !== false);
      setDiscount(settings.discountAmount != null ? String(settings.discountAmount) : '');
      setMaxUses(settings.maxUsesPerCode != null ? String(settings.maxUsesPerCode) : '');
    }
  }, [settings]);

  const saveSettings = async () => {
    try {
      await updateSettings({ variables: { input: {
        enabled,
        discountAmount: discount ? parseInt(discount, 10) : 0,
        maxUsesPerCode: maxUses ? parseInt(maxUses, 10) : 0,
      } } });
      toast.success('Settings saved');
    } catch (e) { toast.error(e?.message || 'Could not save'); }
  };

  // edit referral sheet
  const [sheet, setSheet] = useState(false);
  const [editing, setEditing] = useState(null);
  const [eDiscount, setEDiscount] = useState('');
  const [eMax, setEMax] = useState('');
  const [eActive, setEActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const openEdit = (r) => {
    setEditing(r);
    setEDiscount(r.discountAmount != null ? String(r.discountAmount) : '');
    setEMax(r.maxUses != null ? String(r.maxUses) : '');
    setEActive(r.active !== false);
    setSheet(true);
  };

  const saveRef = async () => {
    setSaving(true);
    try {
      await updateRef({ variables: { id: editing._id, input: {
        discountAmount: eDiscount ? parseInt(eDiscount, 10) : null,
        maxUses: eMax ? parseInt(eMax, 10) : null,
        active: eActive,
      } } });
      toast.success('Referral updated');
      setSheet(false);
    } catch (e) { toast.error(e?.message || 'Could not save'); }
    finally { setSaving(false); }
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Referrals" subtitle="Referral program & active codes" back />
      </View>

      <FlatList
        data={referrals}
        keyExtractor={r => r._id}
        ListHeaderComponent={(
          <>
            {/* Program settings */}
            <Card>
              <View style={s.cardHead}><Settings size={16} color={palette.primary[600]} /><Text style={s.cardTitle}>Program Settings</Text></View>
              <View style={s.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.swLabel}>Referral program enabled</Text>
                  <Text style={s.swHint}>Generate codes automatically for new bookings</Text>
                </View>
                <Switch value={enabled} onValueChange={setEnabled} trackColor={{ true: palette.primary[500] }} />
              </View>
              <View style={{ flexDirection: 'row', gap: spacing[3], marginTop: spacing[3] }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Default Discount (₹)</Text>
                  <TextInput style={s.input} value={discount} onChangeText={(t) => setDiscount(t.replace(/[^0-9]/g, ''))} placeholder="500" placeholderTextColor={colors.textDisabled} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Max Uses per Code</Text>
                  <TextInput style={s.input} value={maxUses} onChangeText={(t) => setMaxUses(t.replace(/[^0-9]/g, ''))} placeholder="5" placeholderTextColor={colors.textDisabled} keyboardType="numeric" />
                </View>
              </View>
              <Pressable onPress={saveSettings} disabled={savingS} style={[s.saveBtn, savingS && { opacity: 0.7 }]}>
                {savingS ? <ActivityIndicator color="#fff" /> : <><CheckCircle2 size={16} color="#fff" /><Text style={s.saveText}>Save settings</Text></>}
              </Pressable>
            </Card>

            {/* Codes header */}
            <Text style={s.section}>Active Codes ({referrals.length})</Text>
          </>
        )}
        contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[20], gap: spacing[3] }}
        onRefresh={() => { settingsQ.refetch(); refsQ.refetch(); }}
        refreshing={settingsQ.loading || refsQ.loading}
        ListEmptyComponent={(refsQ.loading && !refsQ.data) ? (
          <View style={{ gap: spacing[3] }}>{[0, 1].map(i => <SkeletonCard key={i} height={120} />)}</View>
        ) : <EmptyState icon={Gift} title="No referrals yet" message="Codes are generated when customers book treks." />}
        renderItem={({ item: r }) => (
          <View style={s.refCard}>
            <View style={s.refTop}>
              <View style={[s.refIcon, { backgroundColor: r.active ? palette.primary[50] : palette.slate[100] }]}><Gift size={16} color={r.active ? palette.primary[600] : palette.slate[500]} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.code}>{r.code}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
                  <Phone size={10} color={colors.textSubtle} />
                  <Text style={s.refMeta}>{maskPhone(r.referrerPhone)}</Text>
                </View>
              </View>
              <View style={[s.statusPill, { backgroundColor: r.active ? palette.primary[50] : palette.slate[100] }]}>
                <Text style={[s.statusText, { color: r.active ? palette.primary[700] : palette.slate[500] }]}>{r.active ? 'Active' : 'Inactive'}</Text>
              </View>
            </View>
            <View style={s.refMetrics}>
              <View style={s.metric}><Text style={s.metricValue}>{r.discountAmount ? formatINR(r.discountAmount) : '—'}</Text><Text style={s.metricLabel}>discount</Text></View>
              <View style={s.mDiv} />
              <View style={s.metric}><Text style={s.metricValue}>{r.totalUses || 0}{r.maxUses ? `/${r.maxUses}` : ''}</Text><Text style={s.metricLabel}>uses</Text></View>
              <View style={s.mDiv} />
              <View style={s.metric}><Text style={s.metricValue}>{r.usedBy?.length || 0}</Text><Text style={s.metricLabel}>bookings</Text></View>
              <Pressable onPress={() => openEdit(r)} style={s.editBtn}><Pencil size={13} color={colors.textMuted} /></Pressable>
            </View>
          </View>
        )}
      />

      {/* edit sheet */}
      <RNModal visible={sheet} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setSheet(false)}>
        <KeyboardAvoidingView style={bs.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSheet(false)} />
          <View style={[bs.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={bs.handle} />
            <View style={bs.headerRow}>
              <Text style={bs.title}>Edit Code {editing?.code}</Text>
              <Pressable onPress={() => setSheet(false)} hitSlop={8} style={bs.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <View style={{ flexDirection: 'row', gap: spacing[3] }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Discount (₹)</Text>
                  <TextInput style={s.input} value={eDiscount} onChangeText={(t) => setEDiscount(t.replace(/[^0-9]/g, ''))} placeholderTextColor={colors.textDisabled} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Max Uses</Text>
                  <TextInput style={s.input} value={eMax} onChangeText={(t) => setEMax(t.replace(/[^0-9]/g, ''))} placeholderTextColor={colors.textDisabled} keyboardType="numeric" />
                </View>
              </View>
              <View style={s.switchRow}>
                <Text style={s.swLabel}>Active</Text>
                <Switch value={eActive} onValueChange={setEActive} trackColor={{ true: palette.primary[500] }} />
              </View>
            </ScrollView>
            <Pressable onPress={saveRef} disabled={saving} style={[s.saveBtn, saving && { opacity: 0.7 }]}>
              {saving ? <ActivityIndicator color="#fff" /> : <><CheckCircle2 size={16} color="#fff" /><Text style={s.saveText}>Save Changes</Text></>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </RNModal>
    </Screen>
  );
}

const s = StyleSheet.create({
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing[2] },
  cardTitle: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing[3], backgroundColor: colors.bgMuted, borderRadius: radius.lg, marginTop: spacing[2], gap: spacing[3] },
  swLabel: { fontSize: typography.size.sm, fontWeight: typography.weight.semibold, color: colors.text },
  swHint: { fontSize: typography.size['2xs'], color: colors.textMuted, marginTop: 1 },
  label: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginBottom: spacing[1] },
  input: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[3], borderRadius: radius.xl, marginTop: spacing[3] },
  saveText: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: '#fff' },

  section: { fontSize: typography.size.xs, fontWeight: typography.weight.bold, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[5], marginBottom: spacing[2] },
  refCard: { backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[4], gap: spacing[3], ...shadow.xs },
  refTop: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  refIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  code: { fontSize: typography.size.base, fontWeight: '800', color: colors.text, fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace', letterSpacing: 1 },
  refMeta: { fontSize: typography.size['2xs'], color: colors.textMuted },
  statusPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.full },
  statusText: { fontSize: 10, fontWeight: '800' },
  refMetrics: { flexDirection: 'row', alignItems: 'center', paddingTop: spacing[2], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderMuted },
  metric: { flex: 1, alignItems: 'center' },
  metricValue: { fontSize: typography.size.sm, fontWeight: '800', color: colors.text },
  metricLabel: { fontSize: 9, color: colors.textSubtle, fontWeight: typography.weight.medium, marginTop: 1 },
  mDiv: { width: StyleSheet.hairlineWidth, height: 26, backgroundColor: colors.borderMuted },
  editBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted, marginLeft: 6 },
});

const bs = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], maxHeight: '80%', paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] },
  title: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
});
