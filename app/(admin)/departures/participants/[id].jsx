/**
 * Admin — Participants for a departure (view · add · delete)
 *
 * getParticipantsByDeparture(departureId) → bookings[] each with participants[]
 * createParticipant(departureId, bookingId, name, phone, boardingPoint…, bloodGroup, weight)
 * deleteParticipant(id)
 */
import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Modal as RNModal, Platform,
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CheckCircle2, ChevronLeft, Droplet, MapPin, Plus, Trash2, UserPlus, Users, Weight, X,
} from 'lucide-react-native';

import { useToast } from '../../../../src/context/ToastContext';
import { GET_DEPARTURE, GET_PARTICIPANTS_BY_DEPARTURE } from '../../../../src/graphql/queries';
import { CREATE_PARTICIPANT, DELETE_PARTICIPANT } from '../../../../src/graphql/mutations';
import { colors, palette, radius, shadow, spacing, typography } from '../../../../src/theme';
import { formatINR, maskPhone } from '../../../../src/utils/format';

const emptyForm = { name: '', phone: '', boardingPointId: '', boardingPointName: '', bloodGroup: '', weight: '' };

export default function ParticipantsScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const { data, loading, refetch } = useQuery(GET_PARTICIPANTS_BY_DEPARTURE, { variables: { departureId: id }, fetchPolicy: 'cache-and-network' });
  const { data: depData } = useQuery(GET_DEPARTURE, { variables: { id } });
  const [createParticipant] = useMutation(CREATE_PARTICIPANT, { refetchQueries: [{ query: GET_PARTICIPANTS_BY_DEPARTURE, variables: { departureId: id } }] });
  const [deleteParticipant] = useMutation(DELETE_PARTICIPANT, { refetchQueries: [{ query: GET_PARTICIPANTS_BY_DEPARTURE, variables: { departureId: id } }] });

  const bookings = data?.getParticipantsByDeparture ?? [];
  const dep = depData?.getDeparture;

  const boardingPoints = useMemo(() => {
    const bp = [];
    (dep?.cityPickups || []).forEach(cp => (cp.boardingPoints || []).forEach(p => bp.push(p)));
    return bp;
  }, [dep]);

  const totalPax = bookings.reduce((s, b) => s + (b.participants?.length || 0), 0);

  const [sheet, setSheet] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [bookingId, setBookingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const setF = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const openAdd = (bId) => { setBookingId(bId); setForm(emptyForm); setSheet(true); };

  const onDelete = (p) => {
    Alert.alert('Remove participant', `Remove "${p.name}" from this departure?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try { await deleteParticipant({ variables: { id: p._id } }); toast.success('Participant removed'); }
        catch (e) { toast.error(e?.message || 'Could not remove'); }
      } },
    ]);
  };

  const onSave = async () => {
    if (!form.name.trim()) return toast.error('Name is required');
    if (!form.phone.trim()) return toast.error('Phone is required');
    setSaving(true);
    try {
      await createParticipant({ variables: {
        departureId: id, bookingId,
        name: form.name.trim(), phone: form.phone.trim(),
        boardingPointId: form.boardingPointId || null,
        boardingPointName: form.boardingPointName || null,
        bloodGroup: form.bloodGroup || null,
        weight: form.weight ? parseFloat(form.weight) : null,
      } });
      toast.success('Participant added');
      setSheet(false);
    } catch (e) { toast.error(e?.message || 'Could not add'); }
    finally { setSaving(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={styles.hIcon}><ChevronLeft size={24} color={colors.text} /></Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.hTitle} numberOfLines={1}>{dep?.trekName || 'Participants'}</Text>
          <Text style={styles.hSub}>{totalPax} participant{totalPax !== 1 ? 's' : ''} · {bookings.length} booking{bookings.length !== 1 ? 's' : ''}</Text>
        </View>
      </View>

      {loading && !data ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={palette.primary[600]} /></View>
      ) : bookings.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing[8] }}>
          <Users size={40} color={colors.textSubtle} />
          <Text style={{ marginTop: spacing[3], color: colors.textMuted }}>No bookings on this departure yet.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[10], gap: spacing[4] }}
          refreshControl={undefined}
        >
          {bookings.map(b => (
            <View key={b.bookingId} style={styles.bookingCard}>
              <View style={styles.bookingHead}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bookingTxn}>{b.txnid || b.bookingId?.slice(-6)}</Text>
                  <Text style={styles.bookingMeta}>{maskPhone(b.phone)} · {b.peopleCount} pax · {formatINR(b.amount)}{b.pendingAmount ? ` · ${formatINR(b.pendingAmount)} due` : ''}</Text>
                </View>
                <Pressable onPress={() => openAdd(b.bookingId)} style={styles.addBtn} hitSlop={6}>
                  <UserPlus size={14} color={palette.primary[700]} />
                  <Text style={styles.addText}>Add</Text>
                </Pressable>
              </View>

              {(b.participants || []).length === 0 ? (
                <Text style={styles.emptyP}>No participant details added</Text>
              ) : b.participants.map(p => (
                <View key={p._id} style={styles.pRow}>
                  <View style={styles.pAvatar}><Text style={styles.pInitials}>{(p.name || '?').slice(0, 1).toUpperCase()}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pName}>{p.name}</Text>
                    <View style={styles.pMetaRow}>
                      {p.boardingPointName ? <View style={styles.pChip}><MapPin size={10} color={colors.textSubtle} /><Text style={styles.pChipText}>{p.boardingPointName}</Text></View> : null}
                      {p.bloodGroup ? <View style={styles.pChip}><Droplet size={10} color={palette.red[500]} /><Text style={styles.pChipText}>{p.bloodGroup}</Text></View> : null}
                      {p.weight ? <View style={styles.pChip}><Weight size={10} color={colors.textSubtle} /><Text style={styles.pChipText}>{p.weight}kg</Text></View> : null}
                    </View>
                  </View>
                  <Pressable onPress={() => onDelete(p)} style={styles.delBtn} hitSlop={6}><Trash2 size={15} color={palette.red[500]} /></Pressable>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      {/* Add participant sheet */}
      <RNModal visible={sheet} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setSheet(false)}>
        <KeyboardAvoidingView style={bs.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSheet(false)} />
          <View style={[bs.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={bs.handle} />
            <View style={bs.headerRow}>
              <Text style={bs.title}>Add Participant</Text>
              <Pressable onPress={() => setSheet(false)} hitSlop={8} style={bs.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={bs.label}>Full Name *</Text>
              <TextInput style={bs.input} value={form.name} onChangeText={(t) => setF('name', t)} placeholder="Participant name" placeholderTextColor={colors.textDisabled} />
              <Text style={bs.label}>Phone *</Text>
              <TextInput style={bs.input} value={form.phone} onChangeText={(t) => setF('phone', t.replace(/\D/g, '').slice(0, 12))} placeholder="9876543210" placeholderTextColor={colors.textDisabled} keyboardType="phone-pad" />

              {boardingPoints.length > 0 ? (
                <>
                  <Text style={bs.label}>Boarding Point</Text>
                  <View style={bs.chipsWrap}>
                    {boardingPoints.map(bp => {
                      const on = form.boardingPointId === bp._id;
                      return (
                        <Pressable key={bp._id} onPress={() => setForm(p => ({ ...p, boardingPointId: bp._id, boardingPointName: bp.name }))} style={[bs.chip, on && bs.chipOn]}>
                          <Text style={[bs.chipText, on && bs.chipTextOn]}>{bp.name}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              <View style={{ flexDirection: 'row', gap: spacing[3] }}>
                <View style={{ flex: 1 }}>
                  <Text style={bs.label}>Blood Group</Text>
                  <TextInput style={bs.input} value={form.bloodGroup} onChangeText={(t) => setF('bloodGroup', t)} placeholder="O+" placeholderTextColor={colors.textDisabled} autoCapitalize="characters" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={bs.label}>Weight (kg)</Text>
                  <TextInput style={bs.input} value={form.weight} onChangeText={(t) => setF('weight', t.replace(/[^0-9.]/g, ''))} placeholder="65" placeholderTextColor={colors.textDisabled} keyboardType="numeric" />
                </View>
              </View>
            </ScrollView>
            <Pressable onPress={onSave} disabled={saving} style={[bs.saveBtn, saving && { opacity: 0.7 }]}>
              {saving ? <ActivityIndicator color="#fff" /> : <><CheckCircle2 size={18} color="#fff" /><Text style={bs.saveText}>Add Participant</Text></>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </RNModal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing[1], paddingHorizontal: spacing[3], paddingBottom: spacing[3], backgroundColor: colors.bgElevated, borderBottomWidth: 1, borderBottomColor: colors.borderMuted },
  hIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  hTitle: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  hSub: { fontSize: typography.size['2xs'], color: colors.textMuted },

  bookingCard: { backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[3], ...shadow.xs },
  bookingHead: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing[2], paddingBottom: spacing[2], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderMuted },
  bookingTxn: { fontSize: typography.size.sm, fontWeight: '800', color: colors.text, fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace' },
  bookingMeta: { fontSize: typography.size['2xs'], color: colors.textMuted, marginTop: 2 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full, backgroundColor: palette.primary[50], borderWidth: 1, borderColor: palette.primary[200] },
  addText: { fontSize: typography.size.xs, fontWeight: '700', color: palette.primary[700] },
  emptyP: { fontSize: typography.size.xs, color: colors.textSubtle, paddingVertical: spacing[2] },

  pRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingVertical: spacing[2] },
  pAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: palette.primary[100], alignItems: 'center', justifyContent: 'center' },
  pInitials: { fontSize: typography.size.xs, fontWeight: '800', color: palette.primary[700] },
  pName: { fontSize: typography.size.sm, fontWeight: typography.weight.semibold, color: colors.text },
  pMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: 2 },
  pChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  pChipText: { fontSize: typography.size['2xs'], color: colors.textMuted },
  delBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
});

const bs = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], maxHeight: '88%', paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] },
  title: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
  label: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginBottom: spacing[1], marginTop: spacing[3] },
  input: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: { paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.full, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted },
  chipOn: { backgroundColor: palette.primary[50], borderColor: palette.primary[300] },
  chipText: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: '600' },
  chipTextOn: { color: palette.primary[700], fontWeight: '800' },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[4], borderRadius: radius.xl, marginTop: spacing[4] },
  saveText: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: '#fff' },
});
