/**
 * Admin — Follow-up Rules (auto re-engagement before 24h window closes)
 * getFollowUpRules · saveFollowUpRule(id?,input) · deleteFollowUpRule · setFollowUpRuleEnabled
 */
import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal as RNModal,
  Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, Clock, Pencil, Plus, Timer, Trash2, X, Zap } from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { useToast } from '../../src/context/ToastContext';
import { GET_FOLLOW_UP_RULES } from '../../src/graphql/queries';
import { SAVE_FOLLOW_UP_RULE, DELETE_FOLLOW_UP_RULE, SET_FOLLOW_UP_RULE_ENABLED } from '../../src/graphql/mutations';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';

const CONDITIONS = [
  { key: 'no_booking',      label: 'No booking yet' },
  { key: 'pending_booking', label: 'Booking pending payment' },
  { key: 'any_inactive',    label: 'Any inactive user' },
];
const condLabel = (c) => CONDITIONS.find(x => x.key === c)?.label || c;
const empty = { name: '', condition: 'no_booking', delayHours: '23', message: '', enabled: true };

export default function FollowUpScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [sheet, setSheet] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  const { data, loading, refetch } = useQuery(GET_FOLLOW_UP_RULES, { fetchPolicy: 'cache-and-network' });
  const [saveRule] = useMutation(SAVE_FOLLOW_UP_RULE, { refetchQueries: [{ query: GET_FOLLOW_UP_RULES }] });
  const [deleteRule] = useMutation(DELETE_FOLLOW_UP_RULE, { refetchQueries: [{ query: GET_FOLLOW_UP_RULES }] });
  const [setEnabled] = useMutation(SET_FOLLOW_UP_RULE_ENABLED, { refetchQueries: [{ query: GET_FOLLOW_UP_RULES }] });

  const rules = data?.getFollowUpRules ?? [];
  const setF = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const openCreate = () => { setEditing(null); setForm(empty); setSheet(true); };
  const openEdit = (r) => {
    setEditing(r);
    setForm({ name: r.name || '', condition: r.condition || 'no_booking', delayHours: String(r.delayHours ?? 23), message: r.message || '', enabled: r.enabled !== false });
    setSheet(true);
  };

  const onToggle = async (r) => {
    try { await setEnabled({ variables: { id: r._id, enabled: !r.enabled } }); }
    catch (e) { toast.error(e?.message || 'Could not update'); }
  };
  const onDelete = (r) => {
    Alert.alert('Delete rule', `Delete "${r.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await deleteRule({ variables: { id: r._id } }); toast.success('Rule deleted'); }
        catch (e) { toast.error(e?.message || 'Could not delete'); }
      } },
    ]);
  };
  const onSave = async () => {
    if (!form.name.trim()) return toast.error('Name is required');
    if (!form.message.trim()) return toast.error('Message is required');
    const hours = Math.min(23, Math.max(1, parseInt(form.delayHours, 10) || 23));
    const input = { name: form.name.trim(), condition: form.condition, delayHours: hours, message: form.message.trim(), enabled: form.enabled };
    setSaving(true);
    try {
      await saveRule({ variables: { id: editing?._id || null, input } });
      toast.success(editing ? 'Rule updated' : 'Rule created');
      setSheet(false);
    } catch (e) { toast.error(e?.message || 'Could not save'); }
    finally { setSaving(false); }
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Follow-up Rules" subtitle="Auto re-engage leads before the 24h window closes" back />
      </View>

      {loading && !data ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2].map(i => <SkeletonCard key={i} height={110} />)}</View>
      ) : rules.length === 0 ? (
        <EmptyState icon={Timer} title="No follow-up rules" message="Create rules to auto-message inactive leads (e.g. 23h after no booking)." />
      ) : (
        <FlatList
          data={rules}
          keyExtractor={r => r._id}
          contentContainerStyle={{ padding: spacing[4], paddingBottom: 120, gap: spacing[3] }}
          onRefresh={refetch}
          refreshing={loading}
          renderItem={({ item: r }) => (
            <View style={[styles.card, !r.enabled && { opacity: 0.6 }]}>
              <View style={styles.cardTop}>
                <View style={[styles.icon, { backgroundColor: palette.amber[50] }]}><Zap size={16} color={palette.amber[600]} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{r.name}</Text>
                  <View style={styles.metaRow}>
                    <View style={styles.metaChip}><Text style={styles.metaText}>{condLabel(r.condition)}</Text></View>
                    <View style={styles.metaChip}><Clock size={10} color={colors.textSubtle} /><Text style={styles.metaText}>{r.delayHours}h</Text></View>
                  </View>
                </View>
                <Switch value={!!r.enabled} onValueChange={() => onToggle(r)} trackColor={{ true: palette.primary[500] }} />
              </View>
              <Text style={styles.msg} numberOfLines={2}>{r.message}</Text>
              <View style={styles.footer}>
                <Pressable onPress={() => openEdit(r)} style={styles.iconBtn}><Pencil size={15} color={colors.textMuted} /></Pressable>
                <Pressable onPress={() => onDelete(r)} style={styles.iconBtn}><Trash2 size={15} color={palette.red[500]} /></Pressable>
              </View>
            </View>
          )}
        />
      )}

      <Pressable onPress={openCreate} style={({ pressed }) => [styles.fab, { bottom: insets.bottom + 24 }, pressed && { opacity: 0.9, transform: [{ scale: 0.96 }] }]}>
        <Plus size={24} color="#fff" />
      </Pressable>

      <RNModal visible={sheet} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setSheet(false)}>
        <KeyboardAvoidingView style={bs.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSheet(false)} />
          <View style={[bs.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={bs.handle} />
            <View style={bs.headerRow}>
              <Text style={bs.title}>{editing ? 'Edit Rule' : 'New Follow-up Rule'}</Text>
              <Pressable onPress={() => setSheet(false)} hitSlop={8} style={bs.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={bs.label}>Rule Name *</Text>
              <TextInput style={bs.input} value={form.name} onChangeText={(t) => setF('name', t)} placeholder="e.g. Nudge inactive leads" placeholderTextColor={colors.textDisabled} />

              <Text style={bs.label}>Trigger when</Text>
              <View style={bs.chips}>
                {CONDITIONS.map(c => {
                  const on = form.condition === c.key;
                  return <Pressable key={c.key} onPress={() => setF('condition', c.key)} style={[bs.chip, on && bs.chipOn]}><Text style={[bs.chipText, on && bs.chipTextOn]}>{c.label}</Text></Pressable>;
                })}
              </View>

              <Text style={bs.label}>Send after (hours, 1–23)</Text>
              <TextInput style={bs.input} value={form.delayHours} onChangeText={(t) => setF('delayHours', t.replace(/[^0-9]/g, ''))} placeholder="23" placeholderTextColor={colors.textDisabled} keyboardType="numeric" />

              <Text style={bs.label}>Message *</Text>
              <TextInput style={[bs.input, { minHeight: 90, textAlignVertical: 'top' }]} value={form.message} onChangeText={(t) => setF('message', t)} placeholder="Hi! Still planning your trek? Reply and we'll help 🏔️" placeholderTextColor={colors.textDisabled} multiline />

              <View style={bs.switchRow}>
                <Text style={bs.switchLabel}>Rule enabled</Text>
                <Switch value={form.enabled} onValueChange={(v) => setF('enabled', v)} trackColor={{ true: palette.primary[500] }} />
              </View>
            </ScrollView>
            <Pressable onPress={onSave} disabled={saving} style={[bs.saveBtn, saving && { opacity: 0.7 }]}>
              {saving ? <ActivityIndicator color="#fff" /> : <><CheckCircle2 size={18} color="#fff" /><Text style={bs.saveText}>{editing ? 'Save Changes' : 'Create Rule'}</Text></>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </RNModal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[4], gap: spacing[2], ...shadow.xs },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  icon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  metaRow: { flexDirection: 'row', gap: spacing[2], marginTop: 3 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.bgMuted, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full },
  metaText: { fontSize: typography.size['2xs'], color: colors.textMuted, fontWeight: typography.weight.medium },
  msg: { fontSize: typography.size.sm, color: colors.textMuted, lineHeight: 19 },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing[2], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderMuted, paddingTop: spacing[2] },
  iconBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
  fab: { position: 'absolute', right: spacing[5], width: 56, height: 56, borderRadius: 28, backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center', shadowColor: palette.primary[600], shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
});

const bs = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], maxHeight: '90%', paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] },
  title: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
  label: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginBottom: spacing[1], marginTop: spacing[3] },
  input: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: { paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.full, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted },
  chipOn: { backgroundColor: palette.primary[50], borderColor: palette.primary[300] },
  chipText: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: '600' },
  chipTextOn: { color: palette.primary[700], fontWeight: '800' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing[4], padding: spacing[3], backgroundColor: colors.bgMuted, borderRadius: radius.lg },
  switchLabel: { fontSize: typography.size.sm, fontWeight: typography.weight.semibold, color: colors.text },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[4], borderRadius: radius.xl, marginTop: spacing[4] },
  saveText: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: '#fff' },
});
