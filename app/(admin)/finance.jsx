/**
 * Admin — Finance (Invoices · Payments · Refunds)
 * getInvoices · getPayments · getRefunds (read)
 */
import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowDownLeft, ArrowUpRight, FileText, Receipt, RotateCcw, Wallet,
} from 'lucide-react-native';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import EmptyState from '../../src/components/ui/EmptyState';
import { SkeletonCard } from '../../src/components/ui/Skeleton';
import { GET_INVOICES, GET_PAYMENTS, GET_REFUNDS } from '../../src/graphql/queries';
import { colors, palette, radius, shadow, spacing, typography } from '../../src/theme';
import { formatINR } from '../../src/utils/format';

const TABS = [
  { key: 'invoices', label: 'Invoices', icon: FileText },
  { key: 'payments', label: 'Payments', icon: Wallet },
  { key: 'refunds', label: 'Refunds', icon: RotateCcw },
];

function fmtDate(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', yyyy: undefined, year: 'numeric' }); }
  catch { return '—'; }
}

function statusTone(s) {
  const v = (s || '').toLowerCase();
  if (['paid', 'completed', 'success', 'refunded'].includes(v)) return { bg: palette.primary[50], text: palette.primary[700] };
  if (['pending', 'processing', 'partial'].includes(v)) return { bg: palette.amber[50], text: palette.amber[700] };
  if (['failed', 'overdue', 'cancelled'].includes(v)) return { bg: palette.red[50], text: palette.red[700] };
  return { bg: palette.slate[100], text: palette.slate[600] };
}

function Row({ icon: Icon, iconBg, iconColor, title, sub, amount, amountColor, status }) {
  const tone = status ? statusTone(status) : null;
  return (
    <View style={styles.row}>
      <View style={[styles.rowIcon, { backgroundColor: iconBg }]}><Icon size={16} color={iconColor} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.rowSub} numberOfLines={1}>{sub}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 3 }}>
        <Text style={[styles.amount, amountColor && { color: amountColor }]}>{formatINR(amount || 0)}</Text>
        {tone ? <View style={[styles.statusPill, { backgroundColor: tone.bg }]}><Text style={[styles.statusText, { color: tone.text }]}>{status}</Text></View> : null}
      </View>
    </View>
  );
}

export default function FinanceScreen() {
  const [tab, setTab] = useState('invoices');

  const invoices = useQuery(GET_INVOICES, { fetchPolicy: 'cache-and-network' });
  const payments = useQuery(GET_PAYMENTS, { fetchPolicy: 'cache-and-network' });
  const refunds = useQuery(GET_REFUNDS, { fetchPolicy: 'cache-and-network' });

  const inv = invoices.data?.getInvoices ?? [];
  const pay = payments.data?.getPayments ?? [];
  const ref = refunds.data?.getRefunds ?? [];

  const totals = {
    invoices: inv.reduce((s, x) => s + (x.amount || 0), 0),
    payments: pay.reduce((s, x) => s + (x.amount || 0), 0),
    refunds: ref.reduce((s, x) => s + (x.amount || 0), 0),
  };

  const active = tab === 'invoices' ? invoices : tab === 'payments' ? payments : refunds;
  const list = tab === 'invoices' ? inv : tab === 'payments' ? pay : ref;
  const loading = active.loading && !active.data;

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: spacing[4], paddingTop: spacing[4] }}>
        <PageHeader title="Finance" subtitle="Invoices, payments & refunds" back />

        {/* summary cards */}
        <View style={styles.summaryRow}>
          <View style={[styles.sumCard, { borderColor: palette.primary[200] }]}>
            <ArrowDownLeft size={15} color={palette.primary[600]} />
            <Text style={styles.sumValue}>{formatINR(totals.payments)}</Text>
            <Text style={styles.sumLabel}>Collected</Text>
          </View>
          <View style={[styles.sumCard, { borderColor: palette.amber[200] }]}>
            <FileText size={15} color={palette.amber[600]} />
            <Text style={styles.sumValue}>{formatINR(totals.invoices)}</Text>
            <Text style={styles.sumLabel}>Invoiced</Text>
          </View>
          <View style={[styles.sumCard, { borderColor: palette.red[200] }]}>
            <ArrowUpRight size={15} color={palette.red[600]} />
            <Text style={styles.sumValue}>{formatINR(totals.refunds)}</Text>
            <Text style={styles.sumLabel}>Refunded</Text>
          </View>
        </View>

        {/* tabs */}
        <View style={styles.tabs}>
          {TABS.map(t => {
            const on = tab === t.key;
            return (
              <Pressable key={t.key} onPress={() => setTab(t.key)} style={[styles.tab, on && styles.tabActive]}>
                <t.icon size={14} color={on ? palette.primary[700] : colors.textMuted} />
                <Text style={[styles.tabText, on && styles.tabTextActive]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {loading ? (
        <View style={{ padding: spacing[4], gap: spacing[3] }}>{[0, 1, 2, 3].map(i => <SkeletonCard key={i} height={64} />)}</View>
      ) : list.length === 0 ? (
        <EmptyState icon={Receipt} title={`No ${tab}`} message={`No ${tab} recorded yet.`} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(x) => x._id}
          contentContainerStyle={{ padding: spacing[4], paddingBottom: spacing[20], gap: spacing[2] }}
          onRefresh={active.refetch}
          refreshing={active.loading}
          renderItem={({ item }) => {
            if (tab === 'invoices') return (
              <Row icon={FileText} iconBg={palette.amber[50]} iconColor={palette.amber[600]}
                title={item.customerName || 'Customer'} sub={`${fmtDate(item.date)} · due ${fmtDate(item.dueDate)}`}
                amount={item.amount} status={item.status} />
            );
            if (tab === 'payments') return (
              <Row icon={Wallet} iconBg={palette.primary[50]} iconColor={palette.primary[600]}
                title={item.customerName || 'Customer'} sub={`${fmtDate(item.date)}${item.method ? ` · ${item.method}` : ''}`}
                amount={item.amount} amountColor={palette.primary[700]} />
            );
            return (
              <Row icon={RotateCcw} iconBg={palette.red[50]} iconColor={palette.red[600]}
                title={item.customerName || 'Customer'} sub={`${fmtDate(item.date)}${item.reason ? ` · ${item.reason}` : ''}`}
                amount={item.amount} amountColor={palette.red[600]} status={item.status} />
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summaryRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  sumCard: { flex: 1, backgroundColor: colors.bgElevated, borderWidth: 1, borderRadius: radius.lg, padding: spacing[3], gap: 4 },
  sumValue: { fontSize: typography.size.sm, fontWeight: '800', color: colors.text },
  sumLabel: { fontSize: typography.size['2xs'], color: colors.textMuted, fontWeight: typography.weight.medium },

  tabs: { flexDirection: 'row', backgroundColor: colors.bgMuted, borderRadius: radius.lg, padding: 3, gap: 3, marginTop: spacing[3], marginBottom: spacing[1] },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: spacing[2], borderRadius: radius.md },
  tabActive: { backgroundColor: colors.bgElevated, ...shadow.xs },
  tabText: { fontSize: typography.size.xs, fontWeight: '600', color: colors.textMuted },
  tabTextActive: { color: palette.primary[700], fontWeight: '800' },

  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], backgroundColor: colors.bgElevated, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderMuted, padding: spacing[3], ...shadow.xs },
  rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: colors.text },
  rowSub: { fontSize: typography.size['2xs'], color: colors.textMuted, marginTop: 2 },
  amount: { fontSize: typography.size.sm, fontWeight: '800', color: colors.text },
  statusPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.full },
  statusText: { fontSize: 9, fontWeight: '800', textTransform: 'capitalize' },
});
