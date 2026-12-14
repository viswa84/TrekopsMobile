/**
 * Admin — Customers (full CRUD)
 * getCustomers(search) · createCustomer(CreateCustomerInput!) · updateCustomer · deleteCustomer
 */
import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Linking, Modal as RNModal,
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Award, CheckCircle2, Mail, MapPin, MessageCircle, Pencil, Phone, Plus, Tag, Trash2, Users, Wallet, X,
} from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import SearchBar from '../../src/components/ui/SearchBar';
import Avatar from '../../src/components/ui/Avatar';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { useToast } from '../../src/context/ToastContext';
import { GET_CUSTOMERS } from '../../src/graphql/queries';
import { CREATE_CUSTOMER, UPDATE_CUSTOMER, DELETE_CUSTOMER } from '../../src/graphql/mutations';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';
import { formatINR, maskPhone } from '../../src/utils/format';

const empty = { name: '', email: '', phone: '', city: '', tags: '', ltv: '', totalTreks: '' };

export default function CustomersScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [sheet, setSheet] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  const { data, loading, refetch } = useQuery(GET_CUSTOMERS, {
    variables: { search: search || null },
    fetchPolicy: 'cache-and-network',
  });
  const [createCust] = useMutation(CREATE_CUSTOMER, { refetchQueries: [{ query: GET_CUSTOMERS, variables: { search: null } }] });
  const [updateCust] = useMutation(UPDATE_CUSTOMER, { refetchQueries: [{ query: GET_CUSTOMERS, variables: { search: null } }] });
  const [deleteCust] = useMutation(DELETE_CUSTOMER, { refetchQueries: [{ query: GET_CUSTOMERS, variables: { search: null } }] });

  const list = data?.getCustomers ?? [];
  const setF = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const openCreate = () => { setEditing(null); setForm(empty); setSheet(true); };
  const openEdit = (c) => {
    setEditing(c);
    setForm({
      name: c.name || '', email: c.email || '', phone: c.phone || '',
      city: c.city || '', tags: c.tags || '',
      ltv: c.ltv != null ? String(c.ltv) : '',
      totalTreks: c.totalTreks != null ? String(c.totalTreks) : '',
    });
    setSheet(true);
  };

  const onDelete = (c) => {
    Alert.alert('Delete customer', `Remove "${c.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await deleteCust({ variables: { id: c._id } }); toast.success('Deleted'); }
        catch (e) { toast.error(e?.message || 'Could not delete'); }
      } },
    ]);
  };

  const onSave = async () => {
    if (!form.name.trim()) return toast.error('Name is required');
    if (!editing) {
      if (!form.email.trim()) return toast.error('Email is required');
      if (!form.phone.trim()) return toast.error('Phone is required');
    }
    const input = {
      name: form.name.trim(),
      email: form.email.trim() || undefined,
      phone: form.phone.trim() || undefined,
      city: form.city.trim() || undefined,
      tags: form.tags.trim() || undefined,
      ltv: form.ltv ? parseFloat(form.ltv) : undefined,
      totalTreks: form.totalTreks ? parseInt(form.totalTreks, 10) : undefined,
    };
    setSaving(true);
    try {
      if (editing) { await updateCust({ variables: { id: editing._id, input } }); toast.success('Customer updated'); }
      else { await createCust({ variables: { input } }); toast.success('Customer added'); }
      setSheet(false);
    } catch (e) { toast.error(e?.message || 'Could not save'); }
    finally { setSaving(false); }
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Customers" subtitle={`${list.length} ${list.length === 1 ? 'customer' : 'customers'}`} back />
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search name, phone, city…" />
      </View>

      {loading && !data ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2, 3].map(i => <SkeletonCard key={i} height={100} />)}</View>
      ) : list.length === 0 ? (
        <EmptyState icon={Users} title="No customers" message="As customers book treks, they'll appear here." />
      ) : (
        <FlatList
          data={list}
          keyExtractor={c => c._id}
          contentContainerStyle={{ padding: spacing[4], paddingBottom: 120, gap: spacing[3] }}
          onRefresh={refetch}
          refreshing={loading}
          renderItem={({ item: c }) => (
            <View style={styles.card}>
              <Avatar name={c.name} size={44} />
              <View style={{ flex: 1, marginLeft: spacing[3] }}>
                <Text style={styles.name}>{c.name}</Text>
                <View style={styles.metaRow}>
                  {c.phone ? <View style={styles.metaChip}><Phone size={10} color={colors.textSubtle} /><Text style={styles.meta}>{maskPhone(c.phone)}</Text></View> : null}
                  {c.city ? <View style={styles.metaChip}><MapPin size={10} color={colors.textSubtle} /><Text style={styles.meta}>{c.city}</Text></View> : null}
                  {c.totalTreks ? <View style={styles.metaChip}><Award size={10} color={palette.amber[600]} /><Text style={styles.meta}>{c.totalTreks} treks</Text></View> : null}
                </View>
                <View style={styles.bottomRow}>
                  {c.ltv ? <Text style={styles.ltv}><Wallet size={10} color={palette.primary[600]} /> {formatINR(c.ltv)} LTV</Text> : <Text />}
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {c.phone ? <Pressable onPress={() => Linking.openURL(`tel:${c.phone}`)} style={styles.miniBtn}><Phone size={13} color={palette.primary[600]} /></Pressable> : null}
                    {c.phone ? <Pressable onPress={() => Linking.openURL(`https://wa.me/${c.phone.replace(/\D/g, '')}`)} style={styles.miniBtn}><MessageCircle size={13} color={palette.primary[600]} /></Pressable> : null}
                    <Pressable onPress={() => openEdit(c)} style={styles.miniBtn}><Pencil size={13} color={colors.textMuted} /></Pressable>
                    <Pressable onPress={() => onDelete(c)} style={styles.miniBtn}><Trash2 size={13} color={palette.red[500]} /></Pressable>
                  </View>
                </View>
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
              <Text style={bs.title}>{editing ? 'Edit Customer' : 'New Customer'}</Text>
              <Pressable onPress={() => setSheet(false)} hitSlop={8} style={bs.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={bs.label}>Full Name *</Text>
              <TextInput style={bs.input} value={form.name} onChangeText={(t) => setF('name', t)} placeholder="Customer name" placeholderTextColor={colors.textDisabled} />

              <Text style={bs.label}>Email{editing ? '' : ' *'}</Text>
              <TextInput style={bs.input} value={form.email} onChangeText={(t) => setF('email', t)} placeholder="name@example.com" placeholderTextColor={colors.textDisabled} keyboardType="email-address" autoCapitalize="none" />

              <Text style={bs.label}>Phone{editing ? '' : ' *'}</Text>
              <TextInput style={bs.input} value={form.phone} onChangeText={(t) => setF('phone', t.replace(/\D/g, '').slice(0, 12))} placeholder="9876543210" placeholderTextColor={colors.textDisabled} keyboardType="phone-pad" />

              <Text style={bs.label}>City</Text>
              <TextInput style={bs.input} value={form.city} onChangeText={(t) => setF('city', t)} placeholder="Pune" placeholderTextColor={colors.textDisabled} />

              <Text style={bs.label}>Tags (comma-separated)</Text>
              <TextInput style={bs.input} value={form.tags} onChangeText={(t) => setF('tags', t)} placeholder="vip, repeat" placeholderTextColor={colors.textDisabled} />

              <View style={{ flexDirection: 'row', gap: spacing[3] }}>
                <View style={{ flex: 1 }}><Text style={bs.label}>Total Treks</Text>
                  <TextInput style={bs.input} value={form.totalTreks} onChangeText={(t) => setF('totalTreks', t.replace(/[^0-9]/g, ''))} placeholder="3" placeholderTextColor={colors.textDisabled} keyboardType="numeric" /></View>
                <View style={{ flex: 1 }}><Text style={bs.label}>LTV (₹)</Text>
                  <TextInput style={bs.input} value={form.ltv} onChangeText={(t) => setF('ltv', t.replace(/[^0-9.]/g, ''))} placeholder="15000" placeholderTextColor={colors.textDisabled} keyboardType="numeric" /></View>
              </View>
            </ScrollView>
            <Pressable onPress={onSave} disabled={saving} style={[bs.saveBtn, saving && { opacity: 0.7 }]}>
              {saving ? <ActivityIndicator color="#fff" /> : <><CheckCircle2 size={18} color="#fff" /><Text style={bs.saveText}>{editing ? 'Save Changes' : 'Add Customer'}</Text></>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </RNModal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[3], ...shadow.xs },
  name: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: 3 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  meta: { fontSize: typography.size['2xs'], color: colors.textMuted },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  ltv: { fontSize: typography.size.xs, color: palette.primary[700], fontWeight: '700' },
  miniBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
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
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[4], borderRadius: radius.xl, marginTop: spacing[4] },
  saveText: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: '#fff' },
});
