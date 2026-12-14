import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Image, ActivityIndicator, TextInput, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { useQuery, useMutation } from '@apollo/client/react';
import { ShieldCheck, AlertTriangle, Copy, Phone, Users, Calendar, Check, X, ChevronLeft } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';

import Screen from '../../src/components/ui/Screen';
import PageHeader from '../../src/components/ui/PageHeader';
import Card from '../../src/components/ui/Card';
import EmptyState from '../../src/components/ui/EmptyState';
import { useToast } from '../../src/context/ToastContext';
import { MANUAL_PAYMENTS } from '../../src/graphql/queries';
import { APPROVE_MANUAL_PAYMENT, REJECT_MANUAL_PAYMENT } from '../../src/graphql/mutations';
import { colors, palette, spacing, typography, radius } from '../../src/theme';

const TABS = [
  { key: 'submitted', label: 'Awaiting review' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

function money(n) {
  if (n == null) return '—';
  return `₹${Number(n).toLocaleString('en-IN')}`;
}

function dateOnly(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function when(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.round(mins / 60)}h ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function ProofCard({ item, onApprove, onReject, busy }) {
  const toast = useToast();
  const [amount, setAmount] = useState(String(item.amountExpected ?? item.amountClaimed ?? 0));
  const [note, setNote] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [zoom, setZoom] = useState(false);

  const isPending = item.state === 'submitted';
  const needsSeats = item.bookingStatus !== 'partial';
  const notEnoughSeats = needsSeats && item.seatsAvailable != null && item.peopleCount > item.seatsAvailable;
  const amountMismatch = item.amountClaimed != null && item.amountExpected != null
    && Number(item.amountClaimed) !== Number(item.amountExpected);

  const copy = async (text, label) => {
    await Clipboard.setStringAsync(text);
    toast.success(`${label} copied.`);
  };

  return (
    <Card style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.customerName}>{item.customerName || 'Unnamed customer'}</Text>
          <Text style={styles.trekName}>{item.trekName || 'Trek booking'}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.amountText}>{money(item.amountExpected)}</Text>
          <Text style={styles.amountLabel}>
            {item.paymentType === 'partial' ? 'advance requested' : 'requested'}
          </Text>
        </View>
      </View>

      <View style={styles.screenshotContainer}>
        {item.screenshotUrl ? (
          <Pressable onPress={() => setZoom(true)} style={{ width: '100%', alignItems: 'center' }}>
            <Image
              source={{ uri: item.screenshotUrl }}
              style={styles.screenshot}
              resizeMode="contain"
            />
            <Text style={styles.zoomHint}>Tap to enlarge</Text>
          </Pressable>
        ) : (
          <Text style={styles.noScreenshot}>No screenshot</Text>
        )}
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <Text style={styles.detailLabel}>UTR / Reference</Text>
          {item.utr ? (
            <Pressable onPress={() => copy(item.utr, 'UTR')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={[styles.detailValue, { fontFamily: 'monospace', color: palette.primary[700] }]}>{item.utr}</Text>
              <Copy size={12} color={palette.primary[600]} />
            </Pressable>
          ) : <Text style={styles.detailValueMuted}>not provided</Text>}
        </View>
        <View style={styles.detailItem}>
          <Text style={styles.detailLabel}>Customer says paid</Text>
          <Text style={[styles.detailValue, amountMismatch && { color: palette.amber[700], fontWeight: '600' }]}>
            {money(item.amountClaimed)}
          </Text>
        </View>
        <View style={styles.detailItem}>
          <Text style={styles.detailLabel}>Booking ref</Text>
          <Text style={[styles.detailValue, { fontFamily: 'monospace' }]}>{item.txnid}</Text>
        </View>
      </View>

      <View style={styles.iconRow}>
        <View style={styles.iconItem}>
          <Phone size={14} color={colors.textMuted} />
          <Text style={styles.iconText}>{item.phone || '—'}</Text>
        </View>
        <View style={styles.iconItem}>
          <Users size={14} color={colors.textMuted} />
          <Text style={styles.iconText}>{item.peopleCount} {item.peopleCount === 1 ? 'person' : 'people'}</Text>
        </View>
        <View style={styles.iconItem}>
          <Calendar size={14} color={colors.textMuted} />
          <Text style={styles.iconText}>{dateOnly(item.departureDate)}</Text>
        </View>
      </View>

      <Text style={styles.submittedAt}>
        Submitted {when(item.submittedAt)}
        {item.submitCount > 1 && ` · attempt ${item.submitCount}`}
        {item.bookingStatus === 'partial' && ' · balance payment (advance already paid)'}
      </Text>

      {amountMismatch && (
        <View style={[styles.warningBox, { backgroundColor: palette.amber[50], borderColor: palette.amber[200] }]}>
          <AlertTriangle size={16} color={palette.amber[700]} style={{ marginTop: 2 }} />
          <Text style={[styles.warningText, { color: palette.amber[800] }]}>
            Customer claims {money(item.amountClaimed)} but {money(item.amountExpected)} was requested. Confirm against bank statement.
          </Text>
        </View>
      )}

      {notEnoughSeats && (
        <View style={[styles.warningBox, { backgroundColor: palette.red[50], borderColor: palette.red[200] }]}>
          <AlertTriangle size={16} color={palette.red[700]} style={{ marginTop: 2 }} />
          <Text style={[styles.warningText, { color: palette.red[800] }]}>
            Only {item.seatsAvailable} seat(s) left but booking needs {item.peopleCount}. Approving will fail.
          </Text>
        </View>
      )}

      {!isPending && (
        <View style={[styles.statusBox, item.state === 'approved' ? styles.statusApproved : styles.statusRejected]}>
          <Text style={[styles.statusBoxText, item.state === 'approved' ? { color: palette.primary[800] } : { color: palette.red[800] }]}>
            <Text style={{ fontWeight: 'bold' }}>{item.state === 'approved' ? 'Approved' : 'Rejected'}</Text>
            {item.reviewedByName && ` by ${item.reviewedByName}`}
            {item.reviewedAt && ` · ${when(item.reviewedAt)}`}
          </Text>
          {item.reviewNote ? <Text style={[styles.statusBoxText, item.state === 'approved' ? { color: palette.primary[800] } : { color: palette.red[800] }, { marginTop: 4 }]}>{item.reviewNote}</Text> : null}
        </View>
      )}

      {isPending && !rejecting && (
        <View style={styles.actionArea}>
          <View style={styles.inputRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Amount received</Text>
              <TextInput
                style={styles.input}
                value={amount}
                onChangeText={setAmount}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1.5 }}>
              <Text style={styles.inputLabel}>Note (internal)</Text>
              <TextInput
                style={styles.input}
                value={note}
                onChangeText={setNote}
                placeholder="e.g. matched HDFC stmt"
                placeholderTextColor={colors.textDisabled}
              />
            </View>
          </View>
          <View style={styles.buttonRow}>
            <Pressable style={styles.rejectBtn} onPress={() => setRejecting(true)} disabled={busy}>
              <X size={16} color={palette.red[700]} />
              <Text style={styles.rejectBtnText}>Reject</Text>
            </Pressable>
            <Pressable 
              style={[styles.approveBtn, (busy || notEnoughSeats) && { opacity: 0.5 }]} 
              onPress={() => onApprove(item, amount, note)}
              disabled={busy || notEnoughSeats}
            >
              <Check size={16} color="#fff" />
              <Text style={styles.approveBtnText}>Approve</Text>
            </Pressable>
          </View>
        </View>
      )}

      {isPending && rejecting && (
        <View style={styles.actionArea}>
          <Text style={styles.inputLabel}>Reason for rejection (shown to customer) <Text style={{ color: palette.red[500] }}>*</Text></Text>
          <TextInput
            style={styles.input}
            value={reason}
            onChangeText={setReason}
            placeholder="e.g. Screenshot blurry, payment not received"
            placeholderTextColor={colors.textDisabled}
            multiline
          />
          <View style={[styles.buttonRow, { marginTop: 12 }]}>
            <Pressable style={styles.cancelBtn} onPress={() => setRejecting(false)} disabled={busy}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable 
              style={[styles.confirmRejectBtn, (busy || !reason.trim()) && { opacity: 0.5 }]} 
              onPress={() => onReject(item, reason)}
              disabled={busy || !reason.trim()}
            >
              <Text style={styles.confirmRejectBtnText}>Confirm Reject</Text>
            </Pressable>
          </View>
        </View>
      )}

      <Modal visible={zoom} transparent={true} onRequestClose={() => setZoom(false)} animationType="fade">
        <View style={styles.zoomModal}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setZoom(false)} />
          <Image source={{ uri: item.screenshotUrl }} style={styles.zoomImage} resizeMode="contain" />
          <Pressable style={styles.closeZoomBtn} onPress={() => setZoom(false)}>
            <X size={24} color="#fff" />
          </Pressable>
        </View>
      </Modal>
    </Card>
  );
}

export default function PaymentVerificationPage() {
  const router = useRouter();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('submitted');
  const [busyId, setBusyId] = useState(null);

  const { data, loading, refetch } = useQuery(MANUAL_PAYMENTS, {
    variables: { state: activeTab, limit: 50, offset: 0 },
    fetchPolicy: 'cache-and-network',
  });

  const [approveMut] = useMutation(APPROVE_MANUAL_PAYMENT);
  const [rejectMut] = useMutation(REJECT_MANUAL_PAYMENT);

  const items = data?.manualPayments?.items || [];

  const handleApprove = async (item, amount, note) => {
    setBusyId(item.bookingId);
    try {
      const res = await approveMut({
        variables: {
          bookingId: item.bookingId,
          amountReceived: parseFloat(amount) || 0,
          note
        }
      });
      if (res.data?.approveManualPayment?.success) {
        toast.success('Payment approved!');
        refetch();
      } else {
        toast.error(res.data?.approveManualPayment?.message || 'Approval failed');
      }
    } catch (e) {
      toast.error(e.message || 'Error approving payment');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (item, reason) => {
    setBusyId(item.bookingId);
    try {
      const res = await rejectMut({
        variables: {
          bookingId: item.bookingId,
          reason
        }
      });
      if (res.data?.rejectManualPayment?.success) {
        toast.success('Payment rejected');
        refetch();
      } else {
        toast.error(res.data?.rejectManualPayment?.message || 'Rejection failed');
      }
    } catch (e) {
      toast.error(e.message || 'Error rejecting payment');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Payment Verification</Text>
      </View>

      <View style={styles.tabs}>
        {TABS.map(tab => (
          <Pressable 
            key={tab.key} 
            style={[styles.tab, activeTab === tab.key && styles.tabActive]}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>
              {tab.label} {tab.key === 'submitted' && data?.manualPayments?.pendingCount > 0 ? `(${data.manualPayments.pendingCount})` : ''}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        {loading && !data ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator color={palette.primary[600]} size="large" />
          </View>
        ) : items.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="All caught up!"
            subtitle={activeTab === 'submitted' ? "No payments waiting for verification right now." : `No ${activeTab} payments found.`}
          />
        ) : (
          items.map(item => (
            <ProofCard 
              key={item.bookingId} 
              item={item} 
              onApprove={handleApprove}
              onReject={handleReject}
              busy={busyId === item.bookingId}
            />
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing[4], paddingVertical: spacing[3], borderBottomWidth: 1, borderBottomColor: colors.border },
  backBtn: { marginRight: spacing[3], padding: 4, marginLeft: -4 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.text, flex: 1 },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing[2] },
  tab: { paddingVertical: spacing[3], paddingHorizontal: spacing[3], borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: palette.primary[600] },
  tabText: { fontSize: 14, color: colors.textMuted, fontWeight: '500' },
  tabTextActive: { color: palette.primary[700], fontWeight: '600' },
  content: { flex: 1, backgroundColor: colors.backgroundDim },
  contentContainer: { padding: spacing[4], gap: spacing[4], paddingBottom: spacing[8] },
  loadingContainer: { padding: spacing[8], alignItems: 'center', justifyContent: 'center' },
  
  card: { padding: 0, overflow: 'hidden' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: spacing[4], borderBottomWidth: 1, borderBottomColor: colors.border },
  customerName: { fontSize: 14, fontWeight: '600', color: colors.text },
  trekName: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  amountText: { fontSize: 16, fontWeight: '700', color: colors.text },
  amountLabel: { fontSize: 10, color: colors.textMuted, marginTop: 1 },
  
  screenshotContainer: { backgroundColor: colors.backgroundDim, padding: spacing[3], borderBottomWidth: 1, borderBottomColor: colors.border, alignItems: 'center' },
  screenshot: { width: '100%', height: 160, borderRadius: radius.md },
  noScreenshot: { paddingVertical: spacing[6], color: colors.textDisabled, fontSize: 12 },
  zoomHint: { fontSize: 10, color: colors.textMuted, marginTop: 6 },
  
  detailsGrid: { flexDirection: 'row', padding: spacing[4], paddingBottom: spacing[2], gap: spacing[4], flexWrap: 'wrap' },
  detailItem: { flexBasis: '45%', flexGrow: 1, marginBottom: spacing[2] },
  detailLabel: { fontSize: 10, color: colors.textMuted, marginBottom: 2 },
  detailValue: { fontSize: 12, color: colors.text },
  detailValueMuted: { fontSize: 12, color: colors.textDisabled },
  
  iconRow: { flexDirection: 'row', paddingHorizontal: spacing[4], paddingBottom: spacing[3], gap: spacing[4], flexWrap: 'wrap' },
  iconItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconText: { fontSize: 12, color: colors.textMuted },
  
  submittedAt: { fontSize: 10, color: colors.textMuted, paddingHorizontal: spacing[4], paddingBottom: spacing[4] },
  
  warningBox: { marginHorizontal: spacing[4], marginBottom: spacing[4], padding: spacing[3], borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', gap: spacing[2] },
  warningText: { fontSize: 11, flex: 1, lineHeight: 16 },
  
  statusBox: { marginHorizontal: spacing[4], marginBottom: spacing[4], padding: spacing[3], borderRadius: radius.md, borderWidth: 1 },
  statusApproved: { backgroundColor: palette.primary[50], borderColor: palette.primary[200] },
  statusRejected: { backgroundColor: palette.red[50], borderColor: palette.red[200] },
  statusBoxText: { fontSize: 12 },
  
  actionArea: { padding: spacing[4], borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: '#f8fafc' },
  inputRow: { flexDirection: 'row', gap: spacing[3], marginBottom: spacing[4] },
  inputLabel: { fontSize: 10, fontWeight: '500', color: colors.textMuted, marginBottom: 4 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing[3], paddingVertical: 8, fontSize: 13, color: colors.text },
  buttonRow: { flexDirection: 'row', gap: spacing[3] },
  
  rejectBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: radius.md, backgroundColor: palette.red[50], borderWidth: 1, borderColor: palette.red[200] },
  rejectBtnText: { color: palette.red[700], fontWeight: '600', fontSize: 13 },
  approveBtn: { flex: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: radius.md, backgroundColor: palette.primary[600] },
  approveBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  
  cancelBtn: { flex: 1, paddingVertical: 10, borderRadius: radius.md, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  cancelBtnText: { color: colors.textMuted, fontWeight: '600', fontSize: 13 },
  confirmRejectBtn: { flex: 1.5, paddingVertical: 10, borderRadius: radius.md, backgroundColor: palette.red[600], alignItems: 'center' },
  confirmRejectBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  
  zoomModal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center' },
  zoomImage: { width: '90%', height: '90%' },
  closeZoomBtn: { position: 'absolute', top: 50, right: 20, padding: 10 },
});
