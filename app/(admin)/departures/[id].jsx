import { useQuery, useMutation } from '@apollo/client/react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Bus, Calendar, Copy, CopyPlus, ExternalLink, Link2, MapPin, Package, Pencil, Phone, ShieldCheck, Trash2, Users, XCircle,
} from 'lucide-react-native';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';

import Screen from '../../../src/components/ui/Screen';
import PageHeader from '../../../src/components/ui/PageHeader';
import Card from '../../../src/components/ui/Card';
import Badge from '../../../src/components/ui/Badge';
import StatusBadge from '../../../src/components/ui/StatusBadge';
import EmptyState from '../../../src/components/ui/EmptyState';
import { Skeleton } from '../../../src/components/ui/Skeleton';
import { useToast } from '../../../src/context/ToastContext';
import { useAuth } from '../../../src/context/AuthContext';
import {
  GET_DEPARTURE,
  GET_DEPARTURES,
  GET_TREKS,
  GET_PARTICIPANTS_BY_DEPARTURE,
} from '../../../src/graphql/queries';
import { DELETE_DEPARTURE, CANCEL_DEPARTURE } from '../../../src/graphql/mutations';
import { config } from '../../../src/lib/config';
import { colors, palette, radius, spacing, typography } from '../../../src/theme';
import { formatDate, formatINR, maskPhone } from '../../../src/utils/format';

export default function DepartureDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const { data, loading } = useQuery(GET_DEPARTURE, { variables: { id } });
  const { data: pData } = useQuery(GET_PARTICIPANTS_BY_DEPARTURE, { variables: { departureId: id } });
  const { data: treksData } = useQuery(GET_TREKS, { variables: { isActive: null } });
  const [deleteDeparture] = useMutation(DELETE_DEPARTURE, { refetchQueries: [{ query: GET_DEPARTURES }] });
  const [cancelDeparture] = useMutation(CANCEL_DEPARTURE, { refetchQueries: [{ query: GET_DEPARTURES }, { query: GET_DEPARTURE, variables: { id } }] });

  const d = data?.getDeparture;
  const participants = pData?.getParticipantsByDeparture ?? [];

  // ── Booking links (mirror web BatchDetailPage logic) ──
  const PUBLIC_BASE = (config.apiBaseUrl || '').replace(/\/$/, '');
  const companyCode = user?.companyCode || '';
  const trekForUrl = (treksData?.getTreks || []).find(t => String(t._id) === String(d?.trekId));
  const trekCode = trekForUrl?.trekCode || '';
  const depCode = d?.departureCode || d?.uniqueId || '';
  const bookingUrl = d ? (companyCode && trekCode && depCode
    ? `${PUBLIC_BASE}/book/${companyCode}/${trekCode}/${depCode}`
    : `${PUBLIC_BASE}/book/${d.uniqueId || d._id}`) : '';
  const trekUrl = d?.trekId ? (companyCode && trekCode
    ? `${PUBLIC_BASE}/book/${companyCode}/${trekCode}`
    : `${PUBLIC_BASE}/book/trek/${d.trekId}`) : '';

  const copyLink = async (url, label) => {
    await Clipboard.setStringAsync(url);
    toast.success(`${label} copied`);
  };

  const onEdit = () => router.push(`/(admin)/departures/form?editId=${id}`);
  const onDuplicate = () => router.push(`/(admin)/departures/form?duplicateId=${id}`);

  const doCancel = async (reason) => {
    try { await cancelDeparture({ variables: { id, reason: reason || 'Cancelled by admin' } }); toast.success('Departure cancelled'); }
    catch (e) { toast.error(e?.message || 'Could not cancel'); }
  };

  const onCancel = () => {
    // iOS supports a text prompt; Android falls back to a simple confirm.
    if (Platform.OS === 'ios' && Alert.prompt) {
      Alert.prompt('Cancel departure', 'Enter a reason (shown to participants):', (reason) => {
        if (reason) doCancel(reason);
      });
    } else {
      Alert.alert('Cancel departure', 'Cancel this departure? Participants will be notified.', [
        { text: 'No', style: 'cancel' },
        { text: 'Yes, cancel', style: 'destructive', onPress: () => doCancel() },
      ]);
    }
  };

  const onDelete = () => {
    Alert.alert('Delete departure', 'This permanently deletes the batch. Continue?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await deleteDeparture({ variables: { id } }); toast.success('Departure deleted'); router.back(); }
        catch (e) { toast.error(e?.message || 'Could not delete'); }
      } },
    ]);
  };

  return (
    <Screen scroll>
      <PageHeader title={d?.trekName || 'Departure'} subtitle={d?.uniqueId} back />
      {loading || !d ? (
        <Card><Skeleton height={120} /></Card>
      ) : (
        <>
          {d.imageUrl ? (
            <Image
              source={{ uri: d.imageUrl }}
              style={{ width: '100%', height: 180, borderRadius: radius.xl, marginBottom: spacing[3] }}
              contentFit="cover"
            />
          ) : null}

          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
                  <MapPin size={14} color={colors.textSubtle} />
                  <Text style={styles.metaText}>{d.cityName}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: 4 }}>
                  <Calendar size={14} color={colors.textSubtle} />
                  <Text style={styles.metaText}>
                    {formatDate(d.startDate)} — {formatDate(d.endDate)}
                  </Text>
                </View>
                {d.duration ? <Text style={styles.metaText}>{d.duration}</Text> : null}
              </View>
              <StatusBadge status={d.status} />
            </View>
          </Card>

          {/* Actions */}
          <View style={styles.actionsRow}>
            <Pressable onPress={onEdit} style={({ pressed }) => [styles.actionBtn, styles.editBtn, pressed && { opacity: 0.85 }]}>
              <Pencil size={15} color="#fff" />
              <Text style={styles.actionTextLight}>Edit</Text>
            </Pressable>
            <Pressable onPress={onDuplicate} style={({ pressed }) => [styles.actionBtn, styles.dupBtn, pressed && { opacity: 0.85 }]}>
              <CopyPlus size={15} color={palette.primary[700]} />
              <Text style={[styles.actionText, { color: palette.primary[700] }]}>Duplicate</Text>
            </Pressable>
          </View>
          <View style={[styles.actionsRow, { marginTop: spacing[2] }]}>
            {d.status !== 'Canceled' ? (
              <Pressable onPress={onCancel} style={({ pressed }) => [styles.actionBtn, styles.cancelBtn, pressed && { opacity: 0.85 }]}>
                <XCircle size={15} color={palette.amber[700]} />
                <Text style={[styles.actionText, { color: palette.amber[700] }]}>Cancel</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={onDelete} style={({ pressed }) => [styles.actionBtn, styles.deleteBtn, pressed && { opacity: 0.85 }]}>
              <Trash2 size={15} color={palette.red[600]} />
              <Text style={[styles.actionText, { color: palette.red[600] }]}>Delete</Text>
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', gap: spacing[3], marginTop: spacing[3] }}>
            <Stat label="Booked" value={`${d.booked || 0}/${d.capacity || 0}`} />
            <Stat label="Per seat" value={formatINR(d.price)} />
          </View>

          {/* Package price breakdown */}
          {d.packages?.length ? (
            <Card style={{ marginTop: spacing[3] }}>
              <View style={styles.cardHeadRow}><Package size={16} color={palette.primary[600]} /><Text style={styles.cardTitle2}>Pricing</Text></View>
              {d.packages.map((p, i) => (
                <View key={i} style={styles.pkgRow}>
                  <Text style={styles.pkgName}>{p.name}</Text>
                  <Text style={styles.pkgPrice}>{formatINR(p.price)}</Text>
                </View>
              ))}
            </Card>
          ) : null}

          {/* Booking links */}
          <LinkCard
            icon={Link2}
            title="CUSTOMER BOOKING LINK"
            url={bookingUrl}
            hint="Share to let customers book this specific departure."
            onCopy={() => copyLink(bookingUrl, 'Booking link')}
            onOpen={() => WebBrowser.openBrowserAsync(bookingUrl)}
          />
          {trekUrl ? (
            <LinkCard
              icon={Link2}
              title="SHARE ENTIRE TREK PAGE (ALL DATES)"
              url={trekUrl}
              hint="Lets the customer pick any upcoming date for this trek."
              onCopy={() => copyLink(trekUrl, 'Trek link')}
              onOpen={() => WebBrowser.openBrowserAsync(trekUrl)}
            />
          ) : null}

          {d.guideName ? (
            <Card style={{ marginTop: spacing[3] }}>
              <Text style={styles.cardTitle}>Guide</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
                <ShieldCheck size={16} color={palette.primary[600]} />
                <Text style={{ fontSize: typography.size.base, fontWeight: typography.weight.semibold, color: colors.text }}>
                  {d.guideName}
                </Text>
              </View>
            </Card>
          ) : null}

          {d.meetingPoint || d.transport ? (
            <Card style={{ marginTop: spacing[3] }}>
              <Text style={styles.cardTitle}>Logistics</Text>
              {d.meetingPoint ? (
                <Row icon={MapPin} label="Meeting point" value={d.meetingPoint} />
              ) : null}
              {d.transport ? (
                <Row icon={Bus} label="Transport" value={d.transport} />
              ) : null}
            </Card>
          ) : null}

          <Card style={{ marginTop: spacing[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[3] }}>
              <Text style={styles.cardTitle}>Participants</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
                <Badge tone="primary">{participants.length}</Badge>
                <Pressable onPress={() => router.push(`/(admin)/departures/participants/${id}`)} style={styles.manageBtn}>
                  <Text style={styles.manageText}>Manage</Text>
                </Pressable>
              </View>
            </View>
            {participants.length === 0 ? (
              <EmptyState icon={Users} title="No participants yet" />
            ) : (
              <View style={{ gap: spacing[3] }}>
                {participants.map((p) => (
                  <View key={p.bookingId} style={styles.participant}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: typography.weight.semibold, color: colors.text }}>
                        {p.participants?.[0]?.name || 'Guest'}
                      </Text>
                      <Text style={{ fontSize: typography.size.xs, color: colors.textMuted, marginTop: 2 }}>
                        {maskPhone(p.phone)} · {p.peopleCount} ppl · {formatINR(p.amount)}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <Text
                        onPress={() => Linking.openURL(`tel:${p.phone}`)}
                        style={[styles.pill, { backgroundColor: palette.primary[50], color: palette.primary[700] }]}
                      >
                        Call
                      </Text>
                      <Text
                        onPress={() => Linking.openURL(`https://wa.me/${p.phone}`)}
                        style={[styles.pill, { backgroundColor: palette.primary[600], color: '#FFFFFF' }]}
                      >
                        Chat
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}

function LinkCard({ icon: Icon, title, url, hint, onCopy, onOpen }) {
  return (
    <Card style={{ marginTop: spacing[3] }}>
      <View style={styles.cardHeadRow}>
        <Icon size={14} color={palette.primary[600] } />
        <Text style={styles.linkTitle}>{title}</Text>
      </View>
      <View style={styles.linkBox}>
        <Text style={styles.linkUrl} numberOfLines={1}>{url}</Text>
        <Pressable onPress={onCopy} hitSlop={6} style={styles.linkIconBtn}><Copy size={16} color={colors.textMuted} /></Pressable>
        <Pressable onPress={onOpen} hitSlop={6} style={styles.linkIconBtn}><ExternalLink size={16} color={palette.primary[600]} /></Pressable>
      </View>
      <Text style={styles.linkHint}>{hint}</Text>
    </Card>
  );
}

function Stat({ label, value }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[4] }}>
      <Text style={{ fontSize: typography.size.xs, color: colors.textMuted }}>{label}</Text>
      <Text style={{ fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text, marginTop: 4 }}>{value}</Text>
    </View>
  );
}

function Row({ icon: Icon, label, value }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3], paddingVertical: spacing[2] }}>
      <Icon size={16} color={colors.textSubtle} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: typography.size.xs, color: colors.textMuted }}>{label}</Text>
        <Text style={{ fontSize: typography.size.sm, color: colors.text }}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  actionsRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: spacing[3], borderRadius: radius.lg, borderWidth: 1 },
  editBtn: { backgroundColor: palette.primary[600], borderColor: palette.primary[600] },
  dupBtn: { backgroundColor: palette.primary[50], borderColor: palette.primary[200] },
  cancelBtn: { backgroundColor: palette.amber[50], borderColor: palette.amber[200] },
  deleteBtn: { backgroundColor: palette.red[50], borderColor: palette.red[200] },
  actionTextLight: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: '#fff' },
  actionText: { fontSize: typography.size.sm, fontWeight: typography.weight.bold },
  cardTitle: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text, marginBottom: spacing[3] },
  manageBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: palette.primary[50], borderWidth: 1, borderColor: palette.primary[200] },
  manageText: { fontSize: typography.size.xs, fontWeight: '700', color: palette.primary[700] },
  cardHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing[2] },
  cardTitle2: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  pkgRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing[2], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderMuted },
  pkgName: { fontSize: typography.size.sm, color: colors.text, fontWeight: typography.weight.medium, flex: 1 },
  pkgPrice: { fontSize: typography.size.sm, fontWeight: '800', color: colors.primaryText },
  linkTitle: { fontSize: typography.size['2xs'], fontWeight: '800', color: colors.textMuted, letterSpacing: 0.5 },
  linkBox: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], backgroundColor: colors.bgMuted, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderMuted, paddingHorizontal: spacing[3], paddingVertical: spacing[2] },
  linkUrl: { flex: 1, fontSize: typography.size.xs, color: palette.primary[700], fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace' },
  linkIconBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated },
  linkHint: { fontSize: typography.size['2xs'], color: colors.textSubtle, marginTop: spacing[2] },
  metaText: { fontSize: typography.size.sm, color: colors.textMuted },
  participant: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing[2], borderBottomWidth: 1, borderBottomColor: colors.borderMuted },
  pill: {
    fontSize: typography.size['2xs'],
    fontWeight: typography.weight.bold,
    paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
});
