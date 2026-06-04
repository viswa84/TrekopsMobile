/**
 * Admin — Departures list (premium UI, parity with web + mobile polish)
 *
 *  • KPI strip: Open / Almost Full / Full counts
 *  • Date badge · unique-id chip · meta chips (city, duration, meeting point)
 *  • Occupancy bar with colour grades + count
 *  • Guide avatar (initials) or amber "No guide" warning
 *  • Package price range · create FAB
 */
import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle, Calendar, CalendarDays, ChevronRight, Clock, MapPin, Plus,
} from 'lucide-react-native';
import { format as fnsFormat, parseISO } from 'date-fns';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import SearchBar from '../../src/components/ui/SearchBar';
import Pill from '../../src/components/ui/Pill';
import StatusBadge from '../../src/components/ui/StatusBadge';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { GET_DEPARTURES } from '../../src/graphql/queries';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';
import { formatINR } from '../../src/utils/format';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'Open', label: 'Open' },
  { key: 'Almost Full', label: 'Almost Full' },
  { key: 'Full', label: 'Full' },
  { key: 'Canceled', label: 'Cancelled' },
];

function dateBadge(iso) {
  try {
    const dt = parseISO(iso);
    return { mon: fnsFormat(dt, 'MMM').toUpperCase(), day: fnsFormat(dt, 'dd') };
  } catch { return { mon: '—', day: '—' }; }
}

function priceDisplay(d) {
  if (d.packages?.length) {
    const prices = d.packages.map(p => p.price).filter(p => p > 0);
    if (prices.length) {
      const min = Math.min(...prices); const max = Math.max(...prices);
      return min === max ? formatINR(min) : `${formatINR(min)}–${formatINR(max)}`;
    }
  }
  return formatINR(d.price);
}

function KpiChip({ color, label, value }) {
  return (
    <View style={[styles.kpiChip, { borderColor: color + '44', backgroundColor: color + '14' }]}>
      <View style={[styles.kpiDot, { backgroundColor: color }]} />
      <Text style={[styles.kpiValue, { color }]}>{value}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

function DepartureCard({ d, onPress }) {
  const { mon, day } = dateBadge(d.startDate);
  const duration = d.duration || (d.nights != null && d.days != null ? `${d.nights}N/${d.days}D` : '');
  const booked = d.booked || 0;
  const capacity = d.capacity || 1;
  const pct = Math.min(100, Math.round((booked / capacity) * 100));
  const occColor = pct >= 100 ? palette.red[500] : pct >= 80 ? palette.amber[500] : palette.primary[500];
  const occText = pct >= 100 ? palette.red[600] : pct >= 80 ? palette.amber[600] : palette.primary[600];
  const initials = d.guideName ? d.guideName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : '';

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.93, transform: [{ scale: 0.99 }] }]}>
      <View style={styles.cardTop}>
        <View style={styles.dateBadge}>
          <Text style={styles.dateMon}>{mon}</Text>
          <Text style={styles.dateDay}>{day}</Text>
        </View>

        <View style={{ flex: 1 }}>
          <View style={styles.badgeRow}>
            {d.uniqueId ? <Text style={styles.uniqueId}>{d.uniqueId}</Text> : null}
            <StatusBadge status={d.status} />
          </View>
          <Text style={styles.trekName} numberOfLines={1}>{d.trekName}</Text>
          <View style={styles.metaRow}>
            {d.cityName ? (
              <View style={styles.metaChip}><MapPin size={11} color={colors.textSubtle} /><Text style={styles.metaText}>{d.cityName}</Text></View>
            ) : null}
            {duration ? (
              <View style={styles.metaChip}><Clock size={11} color={colors.textSubtle} /><Text style={styles.metaText}>{duration}</Text></View>
            ) : null}
            {d.meetingPoint ? (
              <View style={styles.metaChip}><Calendar size={11} color={colors.textSubtle} /><Text style={styles.metaText} numberOfLines={1}>{d.meetingPoint}</Text></View>
            ) : null}
          </View>
        </View>
      </View>

      <View style={styles.occRow}>
        <View style={styles.occBg}><View style={[styles.occFill, { width: `${pct}%`, backgroundColor: occColor }]} /></View>
        <Text style={[styles.occLabel, { color: occText }]}>{booked}/{capacity}</Text>
      </View>

      <View style={styles.cardFooter}>
        {d.guideName ? (
          <View style={styles.guideRow}>
            <View style={styles.guideAvatar}><Text style={styles.guideInitials}>{initials}</Text></View>
            <Text style={styles.guideName} numberOfLines={1}>{d.guideName}</Text>
          </View>
        ) : (
          <View style={styles.guideRow}>
            <AlertTriangle size={13} color={palette.amber[500]} />
            <Text style={[styles.guideName, { color: palette.amber[600] }]}>No guide assigned</Text>
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={styles.price}>{priceDisplay(d)}</Text>
          <ChevronRight size={14} color={colors.textSubtle} />
        </View>
      </View>
    </Pressable>
  );
}

export default function DeparturesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  const { data, loading, refetch } = useQuery(GET_DEPARTURES, {
    variables: { status: filter === 'all' ? null : filter },
  });

  const all = data?.getDepartures ?? [];
  const departures = useMemo(() => {
    if (!search.trim()) return all;
    const q = search.toLowerCase();
    return all.filter(d =>
      (d.trekName || '').toLowerCase().includes(q) ||
      (d.cityName || '').toLowerCase().includes(q) ||
      (d.uniqueId || '').toLowerCase().includes(q) ||
      (d.guideName || '').toLowerCase().includes(q));
  }, [all, search]);

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <PageHeader title="Departures" subtitle={`${departures.length} batch${departures.length !== 1 ? 'es' : ''}`} />
        {data ? (
          <View style={styles.kpiRow}>
            <KpiChip color={palette.primary[500]} label="Open" value={all.filter(d => d.status === 'Open').length} />
            <KpiChip color={palette.amber[500]} label="Almost Full" value={all.filter(d => d.status === 'Almost Full').length} />
            <KpiChip color={palette.red[500]} label="Full" value={all.filter(d => d.status === 'Full').length} />
          </View>
        ) : null}
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search trek, city, guide, code…" style={{ marginTop: spacing[3] }} />
        <View style={styles.pillsRow}>
          {FILTERS.map(f => (
            <Pill key={f.key} active={filter === f.key} onPress={() => setFilter(f.key)}>{f.label}</Pill>
          ))}
        </View>
      </View>

      {loading && !data ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2].map(i => <SkeletonCard key={i} height={170} />)}</View>
      ) : departures.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No departures" message="No batches match the current filter." />
      ) : (
        <FlatList
          data={departures}
          keyExtractor={d => d._id}
          contentContainerStyle={styles.list}
          onRefresh={refetch}
          refreshing={loading}
          renderItem={({ item }) => <DepartureCard d={item} onPress={() => router.push(`/(admin)/departures/${item._id}`)} />}
        />
      )}

      <Pressable
        onPress={() => router.push('/(admin)/departures/form')}
        style={({ pressed }) => [styles.fab, { bottom: insets.bottom + 24 }, pressed && { opacity: 0.9, transform: [{ scale: 0.96 }] }]}
      >
        <Plus size={24} color="#fff" />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing[4], paddingTop: spacing[4] },
  kpiRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] },
  kpiChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing[3], paddingVertical: 6, borderRadius: radius.full, borderWidth: 1 },
  kpiDot: { width: 6, height: 6, borderRadius: 3 },
  kpiValue: { fontSize: typography.size.xs, fontWeight: typography.weight.bold },
  kpiLabel: { fontSize: typography.size['2xs'], color: colors.textMuted, fontWeight: typography.weight.medium },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[3], paddingBottom: spacing[2] },
  list: { padding: spacing[4], paddingBottom: 120, gap: spacing[3] },

  card: { backgroundColor: colors.bgElevated, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[4], gap: spacing[3], ...shadow.xs },
  cardTop: { flexDirection: 'row', gap: spacing[3], alignItems: 'flex-start' },
  dateBadge: { width: 54, height: 54, borderRadius: 13, backgroundColor: palette.primary[50], borderWidth: 1, borderColor: palette.primary[200], alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  dateMon: { fontSize: 9, fontWeight: '800', color: palette.primary[600], letterSpacing: 0.5 },
  dateDay: { fontSize: 23, fontWeight: '900', color: palette.primary[700], lineHeight: 27 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3, flexWrap: 'wrap' },
  uniqueId: { fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace', fontSize: 10, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: palette.slate[100], color: palette.slate[500], overflow: 'hidden' },
  trekName: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text, marginBottom: 3 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  metaText: { fontSize: typography.size['2xs'], color: colors.textMuted },
  occRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  occBg: { flex: 1, height: 7, borderRadius: 3.5, backgroundColor: palette.slate[100], overflow: 'hidden' },
  occFill: { height: '100%', borderRadius: 3.5 },
  occLabel: { fontSize: typography.size.xs, fontWeight: typography.weight.bold, width: 44, textAlign: 'right' },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: spacing[2], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderMuted },
  guideRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, paddingRight: spacing[2] },
  guideAvatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: palette.slate[200], alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  guideInitials: { fontSize: 8, fontWeight: '800', color: palette.slate[600] },
  guideName: { fontSize: typography.size.xs, fontWeight: typography.weight.medium, color: colors.textMuted, flex: 1 },
  price: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: colors.primaryText },

  fab: { position: 'absolute', right: spacing[5], width: 56, height: 56, borderRadius: 28, backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center', shadowColor: palette.primary[600], shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
});
