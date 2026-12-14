/**
 * Admin — Contact Inquiries (website leads)
 * getContactInquiries(status, search) · updateContactStatus(id,status) · deleteContactInquiry(id)
 */
import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, FlatList, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Inbox, Mail, MessageCircle, Phone, Trash2 } from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import SearchBar from '../../src/components/ui/SearchBar';
import Pill from '../../src/components/ui/Pill';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { useToast } from '../../src/context/ToastContext';
import { GET_CONTACT_INQUIRIES } from '../../src/graphql/queries';
import { UPDATE_CONTACT_STATUS, DELETE_CONTACT_INQUIRY } from '../../src/graphql/mutations';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';
import { relativeTime } from '../../src/utils/format';

const STATUSES = ['new', 'contacted', 'resolved'];
const FILTERS = [{ key: 'all', label: 'All' }, { key: 'new', label: 'New' }, { key: 'contacted', label: 'Contacted' }, { key: 'resolved', label: 'Resolved' }];

function tone(s) {
  const v = (s || 'new').toLowerCase();
  if (v === 'new') return { bg: palette.red[50], text: palette.red[600] };
  if (v === 'contacted') return { bg: palette.amber[50], text: palette.amber[700] };
  if (v === 'resolved') return { bg: palette.primary[50], text: palette.primary[700] };
  return { bg: palette.slate[100], text: palette.slate[600] };
}

export default function ContactsScreen() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const { data, loading, refetch } = useQuery(GET_CONTACT_INQUIRIES, {
    variables: { status: filter === 'all' ? null : filter, search: search || null },
    fetchPolicy: 'cache-and-network',
  });
  const [updateStatus] = useMutation(UPDATE_CONTACT_STATUS, { refetchQueries: [{ query: GET_CONTACT_INQUIRIES, variables: { status: null, search: null } }] });
  const [deleteInquiry] = useMutation(DELETE_CONTACT_INQUIRY, { refetchQueries: [{ query: GET_CONTACT_INQUIRIES, variables: { status: null, search: null } }] });

  const items = data?.getContactInquiries ?? [];

  const cycleStatus = async (c) => {
    const idx = STATUSES.indexOf((c.status || 'new').toLowerCase());
    const next = STATUSES[(idx + 1) % STATUSES.length];
    try { await updateStatus({ variables: { id: c._id, status: next } }); toast.success(`Marked ${next}`); refetch(); }
    catch (e) { toast.error(e?.message || 'Could not update'); }
  };
  const onDelete = (c) => {
    Alert.alert('Delete inquiry', `Delete inquiry from ${c.name || 'this lead'}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await deleteInquiry({ variables: { id: c._id } }); toast.success('Deleted'); refetch(); }
        catch (e) { toast.error(e?.message || 'Could not delete'); }
      } },
    ]);
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Inquiries" subtitle="Leads from your website contact form" back />
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search name, email, phone…" />
        <View style={{ flexDirection: 'row', gap: spacing[2], marginTop: spacing[3], paddingBottom: spacing[2] }}>
          {FILTERS.map(f => <Pill key={f.key} active={filter === f.key} onPress={() => setFilter(f.key)}>{f.label}</Pill>)}
        </View>
      </View>

      {loading && !data ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2].map(i => <SkeletonCard key={i} height={120} />)}</View>
      ) : items.length === 0 ? (
        <EmptyState icon={Inbox} title="No inquiries" message="Website contact-form submissions will show up here." />
      ) : (
        <FlatList
          data={items}
          keyExtractor={c => c._id}
          contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[20], gap: spacing[3] }}
          onRefresh={refetch}
          refreshing={loading}
          renderItem={({ item: c }) => {
            const t = tone(c.status);
            return (
              <View style={styles.card}>
                <View style={styles.top}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{c.name || 'Unknown'}</Text>
                    <Text style={styles.time}>{relativeTime(c.createdAt)}</Text>
                  </View>
                  <Pressable onPress={() => cycleStatus(c)} style={[styles.statusPill, { backgroundColor: t.bg }]}>
                    <Text style={[styles.statusText, { color: t.text }]}>{c.status || 'new'}</Text>
                  </Pressable>
                </View>
                {c.message ? <Text style={styles.msg}>{c.message}</Text> : null}
                <View style={styles.actions}>
                  {c.phone ? (
                    <>
                      <Pressable onPress={() => Linking.openURL(`tel:${c.phone}`)} style={styles.actBtn}><Phone size={14} color={palette.primary[600]} /><Text style={styles.actText}>Call</Text></Pressable>
                      <Pressable onPress={() => Linking.openURL(`https://wa.me/${c.phone.replace(/\D/g, '')}`)} style={styles.actBtn}><MessageCircle size={14} color={palette.primary[600]} /><Text style={styles.actText}>WhatsApp</Text></Pressable>
                    </>
                  ) : null}
                  {c.email ? <Pressable onPress={() => Linking.openURL(`mailto:${c.email}`)} style={styles.actBtn}><Mail size={14} color={palette.primary[600]} /><Text style={styles.actText}>Email</Text></Pressable> : null}
                  <View style={{ flex: 1 }} />
                  <Pressable onPress={() => onDelete(c)} style={styles.delBtn}><Trash2 size={15} color={palette.red[500]} /></Pressable>
                </View>
              </View>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[4], gap: spacing[2], ...shadow.xs },
  top: { flexDirection: 'row', alignItems: 'flex-start' },
  name: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  time: { fontSize: typography.size['2xs'], color: colors.textSubtle, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full },
  statusText: { fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },
  msg: { fontSize: typography.size.sm, color: colors.textMuted, lineHeight: 20 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderMuted, paddingTop: spacing[2] },
  actBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full, backgroundColor: palette.primary[50] },
  actText: { fontSize: typography.size.xs, fontWeight: '700', color: palette.primary[700] },
  delBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
});
