/**
 * Admin — Coupon Codes (full CRUD)
 *
 * Aligned to the deployed schema:
 *   getCoupons → [Coupon]
 *   createCoupon(input: CouponInput!) / updateCoupon(id, input) / deleteCoupon(id) / toggleCoupon(id)
 *
 * discountType ∈ { percentage, fixed_per_ticket, fixed_overall }
 */
import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal as RNModal,
  Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CheckCircle2, IndianRupee, Pencil, Percent, Plus, Tag, Ticket, Trash2, X,
} from 'lucide-react-native';
import { format as fnsFormat, parseISO } from 'date-fns';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import SearchBar from '../../src/components/ui/SearchBar';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import DateField from '../../src/components/ui/DateField';
import { useToast } from '../../src/context/ToastContext';
import { GET_COUPONS } from '../../src/graphql/queries';
import {
  CREATE_COUPON, UPDATE_COUPON, DELETE_COUPON, TOGGLE_COUPON,
} from '../../src/graphql/mutations';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';

const DISCOUNT_TYPES = [
  { key: 'percentage',       label: '% off',        hint: 'Percentage off total' },
  { key: 'fixed_per_ticket', label: '₹ / ticket',   hint: 'Fixed amount per ticket' },
  { key: 'fixed_overall',    label: '₹ overall',    hint: 'Fixed amount off total' },
];

function fmtDate(iso) {
  if (!iso) return null;
  try { return fnsFormat(parseISO(iso), 'dd MMM yyyy'); } catch { return null; }
}

function discountLabel(c) {
  if (c.discountType === 'percentage') return `${c.discountValue}% OFF`;
  if (c.discountType === 'fixed_per_ticket') return `₹${c.discountValue}/ticket`;
  return `₹${c.discountValue} OFF`;
}

const emptyForm = {
  code: '', description: '', discountType: 'percentage', discountValue: '',
  minPeople: '1', maxUses: '', validFrom: null, validTo: null, isActive: true,
};

/* ─── Coupon card ───────────────────────────────────── */
function CouponCard({ c, onEdit, onDelete, onToggle, toggling }) {
  const isPct = c.discountType === 'percentage';
  const from = fmtDate(c.validFrom);
  const to   = fmtDate(c.validTo);

  return (
    <View style={[styles.card, !c.isActive && { opacity: 0.65 }]}>
      <View style={styles.cardTop}>
        <View style={[styles.tagIcon, { backgroundColor: palette.primary[50] }]}>
          <Tag size={18} color={palette.primary[600]} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.code}>{c.code}</Text>
          {c.description ? <Text style={styles.desc} numberOfLines={1}>{c.description}</Text> : null}
        </View>
        <View style={[styles.discountChip, { backgroundColor: palette.primary[600] }]}>
          {isPct ? <Percent size={12} color="#fff" /> : <IndianRupee size={12} color="#fff" />}
          <Text style={styles.discountText}>{discountLabel(c)}</Text>
        </View>
      </View>

      <View style={styles.metaRow}>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>USED</Text>
          <Text style={styles.metaValue}>{c.usedCount || 0}{c.maxUses != null ? ` / ${c.maxUses}` : ' / ∞'}</Text>
        </View>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>MIN PPL</Text>
          <Text style={styles.metaValue}>{c.minPeople || 1}</Text>
        </View>
        <View style={[styles.metaItem, { flex: 1.6 }]}>
          <Text style={styles.metaLabel}>VALIDITY</Text>
          <Text style={styles.metaValue} numberOfLines={1}>
            {from || to ? `${from || '—'} → ${to || '—'}` : 'Always valid'}
          </Text>
        </View>
      </View>

      <View style={styles.cardFooter}>
        <Pressable
          onPress={() => onToggle(c)}
          disabled={toggling}
          style={[styles.statusPill, c.isActive ? styles.statusActive : styles.statusInactive]}
        >
          <View style={[styles.statusDot, { backgroundColor: c.isActive ? palette.primary[600] : palette.slate[400] }]} />
          <Text style={[styles.statusText, { color: c.isActive ? palette.primary[700] : palette.slate[500] }]}>
            {c.isActive ? 'Active' : 'Inactive'}
          </Text>
        </Pressable>

        <View style={{ flexDirection: 'row', gap: spacing[2] }}>
          <Pressable onPress={() => onEdit(c)} style={styles.iconBtn} hitSlop={6}>
            <Pencil size={16} color={colors.textMuted} />
          </Pressable>
          <Pressable onPress={() => onDelete(c)} style={styles.iconBtn} hitSlop={6}>
            <Trash2 size={16} color={palette.red[500]} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/* ─── Screen ────────────────────────────────────────── */
export default function CouponsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [sheet, setSheet] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const { data, loading, refetch } = useQuery(GET_COUPONS, { fetchPolicy: 'cache-and-network' });
  const [createCoupon] = useMutation(CREATE_COUPON, { refetchQueries: [{ query: GET_COUPONS }] });
  const [updateCoupon] = useMutation(UPDATE_COUPON, { refetchQueries: [{ query: GET_COUPONS }] });
  const [deleteCoupon] = useMutation(DELETE_COUPON, { refetchQueries: [{ query: GET_COUPONS }] });
  const [toggleCoupon, { loading: toggling }] = useMutation(TOGGLE_COUPON, { refetchQueries: [{ query: GET_COUPONS }] });

  const all = data?.getCoupons ?? [];
  const coupons = useMemo(() => {
    if (!search.trim()) return all;
    const q = search.toLowerCase();
    return all.filter(c => (c.code || '').toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q));
  }, [all, search]);

  const activeCount = all.filter(c => c.isActive).length;

  const setField = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const openCreate = () => { setEditing(null); setForm(emptyForm); setSheet(true); };
  const openEdit = (c) => {
    setEditing(c);
    setForm({
      code: c.code || '',
      description: c.description || '',
      discountType: c.discountType || 'percentage',
      discountValue: c.discountValue != null ? String(c.discountValue) : '',
      minPeople: c.minPeople != null ? String(c.minPeople) : '1',
      maxUses: c.maxUses != null ? String(c.maxUses) : '',
      validFrom: c.validFrom ? new Date(c.validFrom) : null,
      validTo: c.validTo ? new Date(c.validTo) : null,
      isActive: c.isActive !== false,
    });
    setSheet(true);
  };

  const onToggle = async (c) => {
    try {
      await toggleCoupon({ variables: { id: c._id } });
      toast.success(c.isActive ? 'Coupon deactivated' : 'Coupon activated');
    } catch (e) { toast.error(e?.message || 'Could not update'); }
  };

  const onDelete = (c) => {
    Alert.alert('Delete coupon', `Delete "${c.code}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await deleteCoupon({ variables: { id: c._id } });
            toast.success('Coupon deleted');
          } catch (e) { toast.error(e?.message || 'Could not delete'); }
        },
      },
    ]);
  };

  const onSave = async () => {
    const code = form.code.trim().toUpperCase();
    const val = parseFloat(form.discountValue);
    if (!code) return toast.error('Coupon code is required');
    if (!val || val <= 0) return toast.error('Enter a valid discount value');
    if (form.discountType === 'percentage' && val > 100) return toast.error('Percentage cannot exceed 100');

    const input = {
      code,
      description: form.description.trim(),
      discountType: form.discountType,
      discountValue: val,
      minPeople: parseInt(form.minPeople, 10) || 1,
      maxUses: form.maxUses !== '' ? parseInt(form.maxUses, 10) : null,
      validFrom: form.validFrom ? form.validFrom.toISOString() : null,
      validTo: form.validTo ? form.validTo.toISOString() : null,
      isActive: form.isActive,
    };

    setSaving(true);
    try {
      if (editing) {
        await updateCoupon({ variables: { id: editing._id, input } });
        toast.success('Coupon updated');
      } else {
        await createCoupon({ variables: { input } });
        toast.success('Coupon created');
      }
      setSheet(false);
    } catch (e) {
      toast.error(e?.message || 'Could not save coupon');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Coupons" subtitle={`${all.length} code${all.length === 1 ? '' : 's'} · ${activeCount} active`} back />
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search code or description…" />
      </View>

      {loading && !data ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>
          {[0, 1, 2].map(i => <SkeletonCard key={i} height={130} />)}
        </View>
      ) : coupons.length === 0 ? (
        <EmptyState icon={Ticket} title="No coupons yet" message="Create your first promo code to offer discounts on departures." />
      ) : (
        <FlatList
          data={coupons}
          keyExtractor={c => c._id}
          contentContainerStyle={{ padding: spacing[4], paddingBottom: 120, gap: spacing[3] }}
          onRefresh={refetch}
          refreshing={loading}
          renderItem={({ item }) => (
            <CouponCard c={item} onEdit={openEdit} onDelete={onDelete} onToggle={onToggle} toggling={toggling} />
          )}
        />
      )}

      {/* FAB */}
      <Pressable
        onPress={openCreate}
        style={({ pressed }) => [styles.fab, { bottom: insets.bottom + 24 }, pressed && { opacity: 0.9, transform: [{ scale: 0.96 }] }]}
      >
        <Plus size={24} color="#fff" />
      </Pressable>

      {/* Form bottom sheet */}
      <CouponSheet
        visible={sheet}
        editing={editing}
        form={form}
        setField={setField}
        onClose={() => setSheet(false)}
        onSave={onSave}
        saving={saving}
      />
    </Screen>
  );
}

/* ─── Form bottom sheet ─────────────────────────────── */
function CouponSheet({ visible, editing, form, setField, onClose, onSave, saving }) {
  const insets = useSafeAreaInsets();
  const isPct = form.discountType === 'percentage';

  return (
    <RNModal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={bs.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[bs.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={bs.handle} />
          <View style={bs.header}>
            <Text style={bs.title}>{editing ? 'Edit Coupon' : 'New Coupon'}</Text>
            <Pressable onPress={onClose} hitSlop={8} style={bs.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {/* Code */}
            <Text style={bs.label}>Coupon Code *</Text>
            <TextInput
              style={[bs.input, bs.mono]}
              value={form.code}
              onChangeText={(t) => setField('code', t.toUpperCase())}
              placeholder="e.g. SUMMER20"
              placeholderTextColor={colors.textDisabled}
              autoCapitalize="characters"
            />

            {/* Description */}
            <Text style={bs.label}>Description</Text>
            <TextInput
              style={bs.input}
              value={form.description}
              onChangeText={(t) => setField('description', t)}
              placeholder="Optional note"
              placeholderTextColor={colors.textDisabled}
            />

            {/* Discount type segmented */}
            <Text style={bs.label}>Discount Type *</Text>
            <View style={bs.segment}>
              {DISCOUNT_TYPES.map(dt => {
                const active = form.discountType === dt.key;
                return (
                  <Pressable
                    key={dt.key}
                    onPress={() => setField('discountType', dt.key)}
                    style={[bs.segmentItem, active && bs.segmentItemActive]}
                  >
                    <Text style={[bs.segmentText, active && bs.segmentTextActive]}>{dt.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Value + min people */}
            <View style={{ flexDirection: 'row', gap: spacing[3] }}>
              <View style={{ flex: 1 }}>
                <Text style={bs.label}>Discount Value *</Text>
                <View style={bs.inputWithPrefix}>
                  <Text style={bs.prefix}>{isPct ? '%' : '₹'}</Text>
                  <TextInput
                    style={bs.inputFlex}
                    value={form.discountValue}
                    onChangeText={(t) => setField('discountValue', t.replace(/[^0-9.]/g, ''))}
                    placeholder={isPct ? '20' : '500'}
                    placeholderTextColor={colors.textDisabled}
                    keyboardType="numeric"
                  />
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={bs.label}>Min Group Size</Text>
                <TextInput
                  style={bs.input}
                  value={form.minPeople}
                  onChangeText={(t) => setField('minPeople', t.replace(/[^0-9]/g, ''))}
                  placeholder="1"
                  placeholderTextColor={colors.textDisabled}
                  keyboardType="numeric"
                />
              </View>
            </View>

            {/* Max uses */}
            <Text style={bs.label}>Max Uses</Text>
            <TextInput
              style={bs.input}
              value={form.maxUses}
              onChangeText={(t) => setField('maxUses', t.replace(/[^0-9]/g, ''))}
              placeholder="Leave empty for unlimited"
              placeholderTextColor={colors.textDisabled}
              keyboardType="numeric"
            />

            {/* Validity */}
            <View style={{ flexDirection: 'row', gap: spacing[3] }}>
              <View style={{ flex: 1 }}>
                <Text style={bs.label}>Valid From</Text>
                <DateField value={form.validFrom} onChange={(d) => setField('validFrom', d)} placeholder="Any" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={bs.label}>Valid To</Text>
                <DateField value={form.validTo} minimumDate={form.validFrom} onChange={(d) => setField('validTo', d)} placeholder="Any" />
              </View>
            </View>

            {/* Active */}
            <View style={bs.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={bs.switchLabel}>Coupon is active</Text>
                <Text style={bs.switchHint}>Inactive coupons can't be applied at checkout</Text>
              </View>
              <Switch
                value={form.isActive}
                onValueChange={(v) => setField('isActive', v)}
                trackColor={{ true: palette.primary[500] }}
              />
            </View>
          </ScrollView>

          <Pressable onPress={onSave} disabled={saving} style={[bs.saveBtn, saving && { opacity: 0.7 }]}>
            {saving ? <ActivityIndicator color="#fff" /> : (
              <>
                <CheckCircle2 size={18} color="#fff" />
                <Text style={bs.saveText}>{editing ? 'Save Changes' : 'Create Coupon'}</Text>
              </>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

/* ─── styles ────────────────────────────────────────── */
const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bgElevated, borderRadius: radius.xl,
    borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[4], gap: spacing[3],
    ...shadow.xs,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  tagIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  code: { fontSize: typography.size.base, fontWeight: '800', color: colors.text, letterSpacing: 1, fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace' },
  desc: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: 2 },
  discountChip: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full },
  discountText: { fontSize: typography.size.xs, fontWeight: '800', color: '#fff' },

  metaRow: { flexDirection: 'row', gap: spacing[2], paddingVertical: spacing[2], borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderMuted },
  metaItem: { flex: 1 },
  metaLabel: { fontSize: 9, fontWeight: '800', color: colors.textSubtle, letterSpacing: 0.5 },
  metaValue: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.text, marginTop: 2 },

  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, borderWidth: 1 },
  statusActive: { backgroundColor: palette.primary[50], borderColor: palette.primary[200] },
  statusInactive: { backgroundColor: palette.slate[100], borderColor: colors.borderMuted },
  statusDot: { width: 7, height: 7, borderRadius: 3.5 },
  statusText: { fontSize: typography.size.xs, fontWeight: '700' },
  iconBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },

  fab: {
    position: 'absolute', right: spacing[5], width: 56, height: 56, borderRadius: 28,
    backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center',
    shadowColor: palette.primary[600], shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
});

const bs = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], maxHeight: '90%', paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[3] },
  title: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },

  label: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginBottom: spacing[1], marginTop: spacing[3] },
  input: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },
  mono: { fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace', letterSpacing: 1, fontWeight: '700' },
  inputWithPrefix: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3] },
  prefix: { fontSize: typography.size.base, color: colors.textMuted, fontWeight: '700', marginRight: 4 },
  inputFlex: { flex: 1, paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },

  segment: { flexDirection: 'row', backgroundColor: colors.bgMuted, borderRadius: radius.lg, padding: 3, gap: 3 },
  segmentItem: { flex: 1, paddingVertical: spacing[2], borderRadius: radius.md, alignItems: 'center' },
  segmentItemActive: { backgroundColor: colors.bgElevated, ...shadow.xs },
  segmentText: { fontSize: typography.size.xs, fontWeight: '600', color: colors.textMuted },
  segmentTextActive: { color: palette.primary[700], fontWeight: '800' },

  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginTop: spacing[4], padding: spacing[3], backgroundColor: colors.bgMuted, borderRadius: radius.lg },
  switchLabel: { fontSize: typography.size.sm, fontWeight: typography.weight.semibold, color: colors.text },
  switchHint: { fontSize: typography.size['2xs'], color: colors.textMuted, marginTop: 2 },

  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[4], borderRadius: radius.xl, marginTop: spacing[4] },
  saveText: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: '#fff' },
});
