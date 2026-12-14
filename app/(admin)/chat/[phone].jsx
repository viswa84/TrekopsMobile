/**
 * Admin — WhatsApp Support Chat thread (rich + voice calling)
 *
 * Features:
 *   • Text + media (image / document) rendering & sending
 *   • Delivery ticks (sent / delivered / read / failed + retry)
 *   • Date separators, realtime via Socket.IO, pagination (load older)
 *   • AI on/off toggle + guide assignment (bottom sheet)
 *   • Voice calling via useCall() — full-screen overlay handled globally
 *
 * Aligned to deployed schema:
 *   getMessages → ChatMessage { messageType, mediaUrl, mediaType, fileName, raw, deliveryStatus }
 *   sendMessage(phone,text) · toggleAI · assignGuide · unassignGuide
 *   media send → POST /api/chat/:phone/send-files (FormData)
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActionSheetIOS, ActivityIndicator, Alert, FlatList, KeyboardAvoidingView,
  Modal as RNModal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as WebBrowser from 'expo-web-browser';
import {
  AlertTriangle, Bot, Camera, Check, CheckCheck, ChevronLeft, Clock, FileText,
  Image as ImageIcon, MoreVertical, Paperclip, Phone, Play, Send, Sparkles, Tag,
  UserCheck, UserCog, X, Zap,
} from 'lucide-react-native';

import Avatar from '../../../src/components/ui/Avatar';
import DateField from '../../../src/components/ui/DateField';
import { useSocket } from '../../../src/context/SocketContext';
import { useToast } from '../../../src/context/ToastContext';
import { useCall } from '../../../src/context/CallContext';
import { GET_MESSAGES, GET_CHATS, GET_GUIDES, GET_CITIES, GET_TREKS, GET_DEPARTURES, GET_CONVERSATION_LOGS } from '../../../src/graphql/queries';
import { setLead, botAction, getTemplates, sendTemplate } from '../../../src/lib/chatApi';
import { parseTemplateSpec, totalParamCount, buildTemplateComponents } from '../../../src/lib/waTemplate';
import { LEAD_CONFIG, LEAD_STATUSES, windowMsRemaining, fmtWindowLeft } from '../../../src/lib/leads';
import {
  SEND_MESSAGE, TOGGLE_AI, ASSIGN_GUIDE, UNASSIGN_GUIDE,
} from '../../../src/graphql/mutations';
import { config } from '../../../src/lib/config';
import { getCachedToken, storage } from '../../../src/lib/storage';
import { colors, palette, radius, spacing, typography } from '../../../src/theme';
import { formatTime, maskPhone } from '../../../src/utils/format';

/* ─── helpers ───────────────────────────────────────── */
function validDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}
function dayKey(iso) {
  const d = validDate(iso);
  return d ? d.toDateString() : null;
}
function dayLabel(iso) {
  const d = validDate(iso);
  if (!d) return null;
  const today = new Date(); const yest = new Date(); yest.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yest.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Resolve media for a message — mirrors the web's MediaMessage:
 *   type  from raw.type → messageType → mediaType MIME
 *   url   from mediaUrl → raw.{type}.link
 */
function mediaInfo(m) {
  const type = m.raw?.type || m.messageType || null;
  const url =
    m.mediaUrl ||
    m.raw?.image?.link || m.raw?.video?.link ||
    m.raw?.audio?.link || m.raw?.document?.link ||
    m.raw?.sticker?.link || null;
  if (!url) return { kind: null, url: null, type };
  const isImg = type === 'image' || type === 'sticker' || (m.mediaType || '').startsWith('image');
  const isAudio = type === 'audio' || (m.mediaType || '').startsWith('audio');
  return { kind: isImg ? 'image' : 'file', url, type, isAudio };
}

/* ─── Delivery tick ─────────────────────────────────── */
function Tick({ status }) {
  if (status === 'failed') return <AlertTriangle size={12} color={palette.red[300]} />;
  if (status === 'read') return <CheckCheck size={13} color="#7DD3FC" />;
  if (status === 'delivered') return <CheckCheck size={13} color="rgba(255,255,255,0.75)" />;
  return <Check size={13} color="rgba(255,255,255,0.75)" />;
}

/* ─── Message bubble ────────────────────────────────── */
function Bubble({ msg, onOpenMedia, onRetry }) {
  const out = msg.direction === 'outbound';
  const failed = msg.deliveryStatus === 'failed';
  const media = mediaInfo(msg);
  // Hide the placeholder caption ("[image]", "[document]"…) when we have real media
  const showText = msg.message && !(media.kind && /^\[(image|video|audio|document|media|sticker)\]$/i.test(msg.message.trim()));

  return (
    <View style={[styles.bubbleRow, { justifyContent: out ? 'flex-end' : 'flex-start' }]}>
      <View style={[
        media.kind === 'image' ? styles.bubbleMedia : styles.bubble,
        out
          ? { backgroundColor: palette.primary[600], borderBottomRightRadius: 4 }
          : { backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.borderMuted, borderBottomLeftRadius: 4 },
      ]}>
        {/* media */}
        {media.kind === 'image' ? (
          <Pressable onPress={() => onOpenMedia(media.url, true)} style={{ marginBottom: showText ? 6 : 0 }}>
            <Image source={{ uri: media.url }} style={styles.imageMsg} contentFit="cover" transition={150} />
          </Pressable>
        ) : media.kind === 'file' ? (
          <Pressable
            onPress={() => onOpenMedia(media.url, false)}
            style={[styles.fileChip, { backgroundColor: out ? 'rgba(255,255,255,0.15)' : colors.bgMuted, marginBottom: showText ? 6 : 0 }]}
          >
            {media.isAudio
              ? <Play size={18} color={out ? '#fff' : palette.primary[600]} />
              : <FileText size={18} color={out ? '#fff' : palette.primary[600]} />}
            <Text numberOfLines={1} style={[styles.fileName, { color: out ? '#fff' : colors.text }]}>
              {msg.fileName || (media.isAudio ? 'Voice message' : 'Document')}
            </Text>
          </Pressable>
        ) : null}

        {/* text */}
        {showText ? (
          <Text style={[styles.bubbleText, { color: out ? '#fff' : colors.text }]}>{msg.message}</Text>
        ) : null}

        {/* meta */}
        <View style={styles.bubbleMeta}>
          <Text style={[styles.bubbleTime, { color: out ? 'rgba(255,255,255,0.7)' : colors.textSubtle }]}>
            {formatTime(msg.createdAt)}
          </Text>
          {out ? <Tick status={msg.deliveryStatus} /> : null}
        </View>

        {failed && onRetry ? (
          <Pressable onPress={() => onRetry(msg)} hitSlop={6} style={{ marginTop: 2 }}>
            <Text style={styles.retry}>Failed · Retry</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/* ─── Screen ────────────────────────────────────────── */
export default function ChatThreadScreen() {
  const { phone } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { socket } = useSocket();
  const toast = useToast();
  const listRef = useRef(null);

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [viewer, setViewer] = useState(null);   // image url for full-screen viewer
  const [manageOpen, setManageOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);

  const { data, loading, refetch, fetchMore } = useQuery(GET_MESSAGES, {
    variables: { phone, limit: 40 },
    fetchPolicy: 'cache-and-network',
  });
  const { data: chatsData, refetch: refetchChats } = useQuery(GET_CHATS, { fetchPolicy: 'cache-first' });

  const [sendMutation] = useMutation(SEND_MESSAGE);
  const [toggleAi] = useMutation(TOGGLE_AI);
  const [assignGuide] = useMutation(ASSIGN_GUIDE);
  const [unassignGuide] = useMutation(UNASSIGN_GUIDE);

  const session = useMemo(
    () => (chatsData?.getChats ?? []).find(c => c.phone === phone) || null,
    [chatsData, phone],
  );
  const aiEnabled = session?.aiEnabled ?? false;

  /* 24h service window (computed from last inbound message) */
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 60000); // refresh each minute
    return () => clearInterval(t);
  }, []);
  const winMs = windowMsRemaining(session, nowTick);
  const winOpen = winMs > 0;

  /* bot-action sheet */
  const [botOpen, setBotOpen] = useState(false);
  /* template sheet */
  const [tplOpen, setTplOpen] = useState(false);

  /* lead status */
  const onSetLead = useCallback(async (body) => {
    try { await setLead(phone, body); await refetchChats(); toast.success('Lead updated'); }
    catch (e) { toast.error(e?.message || 'Could not update lead'); }
  }, [phone, refetchChats, toast]);

  /* calling */
  const { callState, activePhone, startCall, requestPermission } = useCall();
  const isThisCall = activePhone === phone && ['dialing', 'in-call'].includes(callState);

  const messages = data?.getMessages?.messages ?? [];
  const hasMore = data?.getMessages?.hasMore;

  // newest first for inverted list, plus date separators
  const listData = useMemo(() => {
    const rev = [...messages].reverse(); // newest → oldest
    const out = [];
    for (let i = 0; i < rev.length; i++) {
      const m = rev[i];
      out.push({ type: 'msg', m, key: m._id });
      const next = rev[i + 1];
      const k = dayKey(m.createdAt);
      if (k && (!next || dayKey(next.createdAt) !== k)) {
        const label = dayLabel(m.createdAt);
        if (label) out.push({ type: 'day', label, key: `day-${k}-${i}` });
      }
    }
    return out;
  }, [messages]);

  /* realtime */
  useEffect(() => {
    if (!socket) return;
    const onNew = (msg) => { if (!msg?.phone || msg.phone === phone) { refetch(); refetchChats(); } };
    const onStatus = () => refetch();
    const onSession = () => refetchChats(); // aiToggled / conversationAssigned → refresh session badge
    socket.on('newMessage', onNew);
    socket.on('messageStatusUpdate', onStatus);
    socket.on('aiToggled', onSession);
    socket.on('conversationAssigned', onSession);
    return () => {
      socket.off('newMessage', onNew);
      socket.off('messageStatusUpdate', onStatus);
      socket.off('aiToggled', onSession);
      socket.off('conversationAssigned', onSession);
    };
  }, [socket, phone, refetch, refetchChats]);

  /* send text */
  const sendText = useCallback(async () => {
    if (!text.trim() || sending) return;
    const t = text.trim();
    setText('');
    setSending(true);
    try {
      await sendMutation({ variables: { phone, text: t } });
      await refetch();
    } catch (e) {
      const reason = e?.graphQLErrors?.[0]?.message || e?.networkError?.message || e?.message || 'Could not send';
      toast.error(reason);
      setText(t);
    } finally {
      setSending(false);
    }
  }, [text, sending, phone, sendMutation, refetch, toast]);

  const retryMsg = useCallback(async (m) => {
    if (!m.message) return;
    try { await sendMutation({ variables: { phone, text: m.message } }); await refetch(); }
    catch (e) { toast.error(e?.message || 'Retry failed'); }
  }, [phone, sendMutation, refetch, toast]);

  /* media upload → REST /api/chat/:phone/send-files */
  const uploadFiles = useCallback(async (assets) => {
    if (!assets?.length) return;
    setUploading(true);
    try {
      const form = new FormData();
      assets.forEach((a) => {
        form.append('files', { uri: a.uri, name: a.name || 'file', type: a.mimeType || 'application/octet-stream' });
      });
      const token = getCachedToken() || (await storage.getToken());
      const res = await fetch(`${config.apiBaseUrl}/api/chat/${phone}/send-files`, {
        method: 'POST',
        headers: { Authorization: token ? `Bearer ${token}` : '' },
        body: form,
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || `Upload failed (${res.status})`);
      }
      await refetch();
    } catch (e) {
      toast.error(e?.message || 'Could not send file');
    } finally {
      setUploading(false);
    }
  }, [phone, refetch, toast]);

  const pickImage = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast.error('Photo permission denied');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (r.canceled) return;
    const a = r.assets[0];
    await uploadFiles([{ uri: a.uri, name: a.fileName || `photo_${Date.now()}.jpg`, mimeType: a.mimeType || 'image/jpeg' }]);
  }, [uploadFiles, toast]);

  const pickCamera = useCallback(async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return toast.error('Camera permission denied');
    const r = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (r.canceled) return;
    const a = r.assets[0];
    await uploadFiles([{ uri: a.uri, name: a.fileName || `photo_${Date.now()}.jpg`, mimeType: a.mimeType || 'image/jpeg' }]);
  }, [uploadFiles, toast]);

  const pickDocument = useCallback(async () => {
    const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (r.canceled) return;
    const a = r.assets[0];
    await uploadFiles([{ uri: a.uri, name: a.name, mimeType: a.mimeType }]);
  }, [uploadFiles]);

  /* calling */
  const onCall = useCallback(() => {
    if (callState === 'needs-permission' || session?.callPermission === false) {
      Alert.alert('Call permission', 'This customer hasn’t granted call permission. Send a request via WhatsApp?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send Request', onPress: () => requestPermission(phone) },
      ]);
      return;
    }
    startCall(phone);
  }, [callState, session, phone, startCall, requestPermission]);

  /* AI + guide management */
  const onToggleAi = useCallback(async () => {
    try {
      await toggleAi({ variables: { phone, enabled: !aiEnabled } });
      await refetchChats();
      toast.success(aiEnabled ? 'AI disabled — manual mode' : 'AI enabled');
    } catch (e) { toast.error(e?.message || 'Could not toggle AI'); }
  }, [toggleAi, phone, aiEnabled, refetchChats, toast]);

  const loadOlder = useCallback(() => {
    if (!hasMore || !messages.length) return;
    fetchMore({ variables: { phone, limit: 40, before: messages[0]._id } });
  }, [hasMore, messages, fetchMore, phone]);

  // `chat/[phone]` is now part of a Stack, so router.back() works reliably.
  const goBack = () => router.back();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={goBack} style={styles.hIcon} hitSlop={8}><ChevronLeft size={24} color={colors.text} /></Pressable>
        <Avatar name={session?.name || phone} size={38} />
        <View style={{ flex: 1, marginLeft: spacing[2] }}>
          <Text style={styles.hName} numberOfLines={1}>{session?.name || maskPhone(phone)}</Text>
          <Text style={styles.hSub}>{isThisCall ? (callState === 'dialing' ? 'Calling…' : 'In call') : 'WhatsApp'}</Text>
        </View>
        <View style={[styles.aiBadge, aiEnabled ? styles.aiOn : styles.aiOff]}>
          {aiEnabled ? <Sparkles size={11} color={palette.purple[700]} /> : <UserCheck size={11} color={palette.amber[700]} />}
          <Text style={[styles.aiText, { color: aiEnabled ? palette.purple[700] : palette.amber[700] }]}>{aiEnabled ? 'AI' : 'Manual'}</Text>
        </View>
        <Pressable onPress={() => setBotOpen(true)} style={styles.hIcon} hitSlop={8}>
          <Zap size={18} color={palette.amber[500]} />
        </Pressable>
        <Pressable onPress={onCall} style={styles.hIcon} hitSlop={8}>
          <Phone size={19} color={isThisCall ? palette.primary[600] : colors.textMuted} />
        </Pressable>
        <Pressable onPress={() => setManageOpen(true)} style={styles.hIcon} hitSlop={8}><MoreVertical size={19} color={colors.textMuted} /></Pressable>
      </View>

      {/* Messages */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>
        {loading && messages.length === 0 ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={palette.primary[600]} /></View>
        ) : (
          <FlatList
            ref={listRef}
            data={listData}
            inverted
            keyExtractor={(it) => it.key}
            contentContainerStyle={{ paddingHorizontal: spacing[4], paddingTop: spacing[3], paddingBottom: spacing[2], gap: 4 }}
            onEndReached={loadOlder}
            onEndReachedThreshold={0.3}
            renderItem={({ item }) =>
              item.type === 'day'
                ? <View style={styles.daySep}><Text style={styles.dayText}>{item.label}</Text></View>
                : <Bubble msg={item.m} onOpenMedia={(u, isImg) => (isImg ? setViewer(u) : WebBrowser.openBrowserAsync(u))} onRetry={retryMsg} />
            }
          />
        )}

        {/* 24h window status strip */}
        {session ? (
          winOpen ? (
            <View style={[styles.winStrip, { backgroundColor: palette.primary[50] }]}>
              <Clock size={12} color={palette.primary[600]} />
              <Text style={[styles.winStripText, { color: palette.primary[700] }]}>Service window open · {fmtWindowLeft(winMs)}</Text>
              <Pressable onPress={() => setTplOpen(true)} hitSlop={6} style={styles.tplLink}><Text style={styles.tplLinkText}>Template</Text></Pressable>
            </View>
          ) : (
            <View style={[styles.winStrip, { backgroundColor: palette.amber[50] }]}>
              <AlertTriangle size={12} color={palette.amber[600]} />
              <Text style={[styles.winStripText, { color: palette.amber[700], flexShrink: 1 }]}>Window closed — send an approved template</Text>
              <Pressable onPress={() => setTplOpen(true)} hitSlop={6} style={[styles.tplLink, { backgroundColor: palette.amber[600] }]}>
                <Text style={[styles.tplLinkText, { color: '#fff' }]}>Send Template</Text>
              </Pressable>
            </View>
          )
        ) : null}

        {/* Composer */}
        <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, spacing[2]) }]}>
          <Pressable onPress={() => setAttachOpen(true)} disabled={uploading} style={styles.attachBtn} hitSlop={8}>
            {uploading ? <ActivityIndicator size="small" color={palette.primary[600]} /> : <Paperclip size={20} color={colors.textMuted} />}
          </Pressable>
          <TextInput
            placeholder="Type a message…"
            placeholderTextColor={colors.textDisabled}
            value={text}
            onChangeText={setText}
            multiline
            style={styles.input}
          />
          <Pressable disabled={!text.trim() || sending} onPress={sendText} style={[styles.sendBtn, { opacity: text.trim() && !sending ? 1 : 0.5 }]}>
            {sending ? <ActivityIndicator size="small" color="#fff" /> : <Send size={18} color="#fff" />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* Image viewer */}
      <RNModal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)} statusBarTranslucent>
        <Pressable style={styles.viewerOverlay} onPress={() => setViewer(null)}>
          <Pressable onPress={() => setViewer(null)} style={[styles.viewerClose, { top: insets.top + 12 }]} hitSlop={10}><X size={26} color="#fff" /></Pressable>
          {viewer ? <Image source={{ uri: viewer }} style={styles.viewerImage} contentFit="contain" /> : null}
        </Pressable>
      </RNModal>

      {/* WhatsApp-style attachment sheet */}
      <AttachSheet
        visible={attachOpen}
        onClose={() => setAttachOpen(false)}
        onCamera={() => { setAttachOpen(false); pickCamera(); }}
        onGallery={() => { setAttachOpen(false); pickImage(); }}
        onDocument={() => { setAttachOpen(false); pickDocument(); }}
      />

      {/* Bot action sheet */}
      <BotActionSheet
        visible={botOpen}
        onClose={() => setBotOpen(false)}
        phone={phone}
        winOpen={winOpen}
        onSent={refetch}
        toast={toast}
      />

      {/* Template sheet */}
      <TemplateSheet
        visible={tplOpen}
        onClose={() => setTplOpen(false)}
        phone={phone}
        onSent={() => { refetch(); refetchChats(); }}
        toast={toast}
      />

      {/* Manage sheet (AI + guide + lead status) */}
      <ManageSheet
        visible={manageOpen}
        onClose={() => setManageOpen(false)}
        aiEnabled={aiEnabled}
        onToggleAi={onToggleAi}
        session={session}
        phone={phone}
        assignGuide={assignGuide}
        unassignGuide={unassignGuide}
        refetchChats={refetchChats}
        onSetLead={onSetLead}
        toast={toast}
      />
    </View>
  );
}

/* ─── Bot action sheet ──────────────────────────────── */
function BotActionSheet({ visible, onClose, phone, winOpen, onSent, toast }) {
  const insets = useSafeAreaInsets();
  const [action, setAction] = useState('city_list');
  const [cityId, setCityId] = useState('');
  const [trekId, setTrekId] = useState('');
  const [departureId, setDepartureId] = useState('');
  const [sending, setSending] = useState(false);

  const { data: cityData } = useQuery(GET_CITIES, { variables: { isActive: true }, skip: !visible });
  const { data: trekData } = useQuery(GET_TREKS, { variables: { isActive: true }, skip: !visible });
  const { data: depData } = useQuery(GET_DEPARTURES, { variables: { status: null }, skip: !visible });

  const cities = cityData?.getCities ?? [];
  const treks = trekData?.getTreks ?? [];
  const departures = depData?.getDepartures ?? [];

  const ACTIONS = [
    { key: 'city_list', label: 'Show City List' },
    { key: 'trek_list', label: 'Show Treks for City' },
    { key: 'trek_dates', label: 'Show Dates for Trek' },
    { key: 'booking_link', label: 'Send Booking Link' },
  ];

  const send = async () => {
    const body = { action };
    if (action === 'trek_list' || action === 'trek_dates') { if (!cityId) return toast.error('Select a city'); body.cityId = cityId; }
    if (action === 'trek_dates') { if (!trekId) return toast.error('Select a trek'); body.trekId = trekId; }
    if (action === 'booking_link') { if (!departureId) return toast.error('Select a departure'); body.departureId = departureId; }
    setSending(true);
    try { await botAction(phone, body); toast.success('Sent to customer'); onSent?.(); onClose(); }
    catch (e) { toast.error(e?.code === 'OUT_OF_WINDOW' ? '24h window closed — use a template' : (e?.message || 'Could not send')); }
    finally { setSending(false); }
  };

  const Picker = ({ items, value, onPick, labelFn }) => (
    <ScrollView style={{ maxHeight: 160 }} keyboardShouldPersistTaps="handled">
      {items.map(it => {
        const on = value === it._id;
        return (
          <Pressable key={it._id} onPress={() => onPick(it._id)} style={[bot.pickRow, on && bot.pickRowOn]}>
            <Text style={[bot.pickText, on && bot.pickTextOn]} numberOfLines={1}>{labelFn(it)}</Text>
            {on ? <Check size={16} color={palette.primary[600]} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );

  return (
    <RNModal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={bot.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[bot.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={bot.handle} />
          <View style={bot.headerRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Zap size={18} color={palette.amber[500]} />
              <Text style={bot.title}>Trigger Bot Action</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} style={bot.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
          </View>

          {!winOpen ? (
            <View style={bot.warn}><AlertTriangle size={13} color={palette.amber[600]} /><Text style={bot.warnText}>24h window closed — bot messages may be rejected.</Text></View>
          ) : null}

          <Text style={bot.label}>Action</Text>
          <View style={bot.chipsWrap}>
            {ACTIONS.map(a => {
              const on = action === a.key;
              return (
                <Pressable key={a.key} onPress={() => setAction(a.key)} style={[bot.chip, on && bot.chipOn]}>
                  <Text style={[bot.chipText, on && bot.chipTextOn]}>{a.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {(action === 'trek_list' || action === 'trek_dates') ? (
            <><Text style={bot.label}>City</Text><Picker items={cities} value={cityId} onPick={setCityId} labelFn={(c) => c.name} /></>
          ) : null}
          {action === 'trek_dates' ? (
            <><Text style={bot.label}>Trek</Text><Picker items={treks} value={trekId} onPick={setTrekId} labelFn={(t) => t.name} /></>
          ) : null}
          {action === 'booking_link' ? (
            <><Text style={bot.label}>Departure</Text><Picker items={departures} value={departureId} onPick={setDepartureId} labelFn={(d) => `${d.trekName} · ${d.uniqueId || ''}`} /></>
          ) : null}

          <Pressable onPress={send} disabled={sending} style={[bot.sendBtn, sending && { opacity: 0.7 }]}>
            {sending ? <ActivityIndicator color="#fff" /> : <><Zap size={16} color="#fff" /><Text style={bot.sendText}>Send to customer</Text></>}
          </Pressable>
        </View>
      </View>
    </RNModal>
  );
}

/* ─── Attachment sheet (WhatsApp-style) ─────────────── */
function AttachTile({ icon: Icon, label, bg, color, onPress }) {
  return (
    <Pressable onPress={onPress} style={at.tile}>
      <View style={[at.circle, { backgroundColor: bg }]}>
        <Icon size={26} color={color} />
      </View>
      <Text style={at.label}>{label}</Text>
    </Pressable>
  );
}

function AttachSheet({ visible, onClose, onCamera, onGallery, onDocument }) {
  const insets = useSafeAreaInsets();
  return (
    <RNModal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={at.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[at.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          <View style={at.handle} />
          <Text style={at.title}>Share content</Text>
          <View style={at.grid}>
            <AttachTile icon={Camera} label="Camera" bg="#FCE7F3" color="#DB2777" onPress={onCamera} />
            <AttachTile icon={ImageIcon} label="Gallery" bg="#EDE9FE" color="#7C3AED" onPress={onGallery} />
            <AttachTile icon={FileText} label="Document" bg="#DBEAFE" color="#2563EB" onPress={onDocument} />
          </View>
        </View>
      </View>
    </RNModal>
  );
}

/* ─── Template sheet ────────────────────────────────── */
function TemplateSheet({ visible, onClose, phone, onSent, toast }) {
  const insets = useSafeAreaInsets();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState(null); // template object
  const [params, setParams] = useState({ header: [], body: [], buttons: {}, headerMedia: null });
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!visible) { setPicked(null); return; }
    setLoading(true);
    getTemplates().then(setTemplates).catch(e => toast.error(e?.message || 'Could not load templates')).finally(() => setLoading(false));
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const spec = picked ? parseTemplateSpec(picked.components || []) : null;

  const pick = (t) => {
    setPicked(t);
    const s = parseTemplateSpec(t.components || []);
    setParams({ header: Array(s.headerParamCount).fill(''), body: Array(s.bodyParamCount).fill(''), buttons: {}, headerMedia: null });
  };

  const send = async () => {
    if (!picked) return;
    setSending(true);
    try {
      const components = buildTemplateComponents(spec, { headerParams: params.header, bodyParams: params.body, buttonParams: params.buttons, headerMedia: params.headerMedia });
      await sendTemplate(phone, { name: picked.name, language: picked.language, components });
      toast.success('Template sent');
      onSent?.(); onClose();
    } catch (e) { toast.error(e?.message || 'Could not send template'); }
    finally { setSending(false); }
  };

  return (
    <RNModal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={bot.root} behavior="padding">
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[bot.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={bot.handle} />
          <View style={bot.headerRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <FileText size={18} color={palette.primary[600]} />
              <Text style={bot.title}>{picked ? 'Fill template' : 'Send a Template'}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} style={bot.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
          </View>

          {loading ? (
            <View style={{ padding: spacing[6], alignItems: 'center' }}><ActivityIndicator color={palette.primary[600]} /></View>
          ) : !picked ? (
            <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
              {templates.length === 0 ? (
                <Text style={bot.empty}>No approved templates found for this number.</Text>
              ) : templates.map((t, i) => {
                const s = parseTemplateSpec(t.components || []);
                const bodyC = (t.components || []).find(c => (c.type || '').toUpperCase() === 'BODY');
                return (
                  <Pressable key={`${t.name}-${i}`} onPress={() => pick(t)} style={bot.tplRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={bot.tplName}>{t.name}</Text>
                      {bodyC?.text ? <Text style={bot.tplBody} numberOfLines={2}>{bodyC.text}</Text> : null}
                      <Text style={bot.tplMeta}>{t.language} · {totalParamCount(s)} param{totalParamCount(s) !== 1 ? 's' : ''}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
              <Text style={bot.tplPreview}>{spec.bodyText || picked.name}</Text>
              
              {spec.headerMediaFormat ? (
                <View style={{ marginBottom: 16 }}>
                  <Text style={bot.label}>Header Media ({spec.headerMediaFormat}) *</Text>
                  <Pressable 
                    onPress={async () => {
                      try {
                        let fileResult;
                        if (spec.headerMediaFormat === 'IMAGE' || spec.headerMediaFormat === 'VIDEO') {
                          await ImagePicker.requestMediaLibraryPermissionsAsync();
                          fileResult = await ImagePicker.launchImageLibraryAsync({ 
                            mediaTypes: spec.headerMediaFormat === 'VIDEO' ? ['videos'] : ['images'], 
                            quality: 0.8 
                          });
                        } else {
                          fileResult = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
                        }
                        
                        if (fileResult.canceled) return;
                        const asset = fileResult.assets[0];
                        
                        setSending(true);
                        const formData = new FormData();
                        formData.append('file', {
                          uri: asset.uri,
                          name: asset.name || asset.fileName || 'upload.bin',
                          type: asset.mimeType || 'application/octet-stream'
                        });
                        
                        const token = await getCachedToken();
                        const res = await fetch(`${config.apiBaseUrl}/api/upload?folder=documents`, {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${token}` },
                          body: formData
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error || 'Upload failed');
                        
                        setParams(p => ({ ...p, headerMedia: { url: data.url, filename: data.filename } }));
                        toast.success('Media attached');
                      } catch (err) {
                        toast.error(err.message || 'Attachment failed');
                      } finally {
                        setSending(false);
                      }
                    }}
                    style={{ padding: 12, backgroundColor: palette.primary[50], borderRadius: 8, borderWidth: 1, borderColor: palette.primary[200], alignItems: 'center' }}
                  >
                    <Text style={{ color: palette.primary[700], fontWeight: '600' }}>
                      {params.headerMedia ? (params.headerMedia.filename || 'Attached') : `Attach ${spec.headerMediaFormat}`}
                    </Text>
                  </Pressable>
                  {params.headerMedia && (
                    <Pressable onPress={() => setParams(p => ({ ...p, headerMedia: null }))} style={{ marginTop: 8, alignItems: 'flex-end' }}>
                      <Text style={{ color: colors.error, fontSize: 12, fontWeight: '500' }}>Remove Media</Text>
                    </Pressable>
                  )}
                </View>
              ) : null}
              {Array.from({ length: spec.headerParamCount }, (_, i) => (
                <View key={`h${i}`}><Text style={bot.label}>Header value {i + 1}</Text>
                  <TextInput style={bot.input} value={params.header[i] || ''} onChangeText={(t) => setParams(p => { const h = [...p.header]; h[i] = t; return { ...p, header: h }; })} placeholderTextColor={colors.textDisabled} /></View>
              ))}
              {Array.from({ length: spec.bodyParamCount }, (_, i) => (
                <View key={`b${i}`}><Text style={bot.label}>{`{{${i + 1}}}`} value</Text>
                  <TextInput style={bot.input} value={params.body[i] || ''} onChangeText={(t) => setParams(p => { const b = [...p.body]; b[i] = t; return { ...p, body: b }; })} placeholderTextColor={colors.textDisabled} /></View>
              ))}
              {spec.buttonParams?.map((b) => (
                <View key={`btn${b.index}`}>
                  {Array.from({ length: b.placeholderCount }, (_, i) => (
                    <View key={`btn${b.index}_${i}`}>
                      <Text style={bot.label}>Button {b.index + 1} - URL variable {i + 1}</Text>
                      <TextInput 
                        style={bot.input} 
                        value={params.buttons[b.index]?.[i] || ''} 
                        onChangeText={(t) => setParams(p => { 
                          const existing = p.buttons[b.index] || [];
                          const next = [...existing];
                          next[i] = t;
                          return { ...p, buttons: { ...p.buttons, [b.index]: next } }; 
                        })} 
                        placeholderTextColor={colors.textDisabled} 
                      />
                    </View>
                  ))}
                </View>
              ))}
              <Pressable onPress={() => setPicked(null)} style={bot.backLink}><Text style={bot.backText}>← Choose another template</Text></Pressable>
            </ScrollView>
          )}

          {picked ? (
            <Pressable onPress={send} disabled={sending} style={[bot.sendBtn, sending && { opacity: 0.7 }]}>
              {sending ? <ActivityIndicator color="#fff" /> : <><Send size={16} color="#fff" /><Text style={bot.sendText}>Send Template</Text></>}
            </Pressable>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </RNModal>
  );
}

/* ─── Manage sheet ──────────────────────────────────── */
function ManageSheet({ visible, onClose, aiEnabled, onToggleAi, session, phone, assignGuide, unassignGuide, refetchChats, onSetLead, toast }) {
  const insets = useSafeAreaInsets();
  const { data } = useQuery(GET_GUIDES, { skip: !visible, fetchPolicy: 'cache-and-network' });
  const { data: logsData } = useQuery(GET_CONVERSATION_LOGS, { variables: { phone }, skip: !visible, fetchPolicy: 'cache-and-network' });
  const guides = data?.getGuides ?? [];
  const logs = logsData?.getConversationLogs ?? [];
  const [busy, setBusy] = useState(false);

  const curLead = session?.leadStatus || 'needs_reply';
  const [followDate, setFollowDate] = useState(null);
  const [note, setNote] = useState('');
  useEffect(() => { setNote(session?.leadNote || ''); setFollowDate(session?.followUpAt ? new Date(session.followUpAt) : null); }, [session?.leadNote, session?.followUpAt, visible]);

  const assign = async (g) => {
    setBusy(true);
    try { await assignGuide({ variables: { phone, guideId: g._id } }); await refetchChats(); toast.success(`Assigned to ${g.name}`); onClose(); }
    catch (e) { toast.error(e?.message || 'Could not assign'); }
    finally { setBusy(false); }
  };
  const unassign = async () => {
    setBusy(true);
    try { await unassignGuide({ variables: { phone } }); await refetchChats(); toast.success('Guide unassigned'); }
    catch (e) { toast.error(e?.message || 'Could not unassign'); }
    finally { setBusy(false); }
  };

  return (
    <RNModal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={ms.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[ms.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={ms.handle} />
          <View style={ms.header}>
            <Text style={ms.title}>Manage conversation</Text>
            <Pressable onPress={onClose} hitSlop={8} style={ms.closeBtn}><X size={18} color={colors.textMuted} /></Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {/* AI toggle */}
          <Pressable onPress={onToggleAi} style={ms.aiRow}>
            <View style={[ms.aiIcon, { backgroundColor: aiEnabled ? palette.purple[50] : palette.amber[50] }]}>
              <Bot size={18} color={aiEnabled ? palette.purple[600] : palette.amber[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={ms.rowTitle}>{aiEnabled ? 'AI is replying' : 'Manual mode'}</Text>
              <Text style={ms.rowSub}>{aiEnabled ? 'Tap to take over manually' : 'Tap to let AI handle replies'}</Text>
            </View>
            <View style={[ms.toggle, aiEnabled && ms.toggleOn]}>
              <View style={[ms.knob, aiEnabled && ms.knobOn]} />
            </View>
          </Pressable>

          {/* Lead status */}
          <Text style={ms.section}>Lead status</Text>
          <View style={ms.leadRow}>
            {LEAD_STATUSES.map(st => {
              const cfg = LEAD_CONFIG[st];
              const on = curLead === st;
              return (
                <Pressable
                  key={st}
                  onPress={() => onSetLead({ status: st, ...(st === 'follow_up' && followDate ? { followUpAt: followDate.toISOString() } : {}) })}
                  style={[ms.leadChip, { backgroundColor: on ? cfg.bg : colors.bgMuted, borderColor: on ? cfg.dot : colors.borderMuted }]}
                >
                  <View style={[ms.leadDot, { backgroundColor: cfg.dot }]} />
                  <Text style={[ms.leadChipText, { color: on ? cfg.text : colors.textMuted, fontWeight: on ? '800' : '600' }]}>{cfg.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {curLead === 'follow_up' ? (
            <View style={{ marginTop: spacing[2] }}>
              <Text style={ms.miniLabel}>Follow-up date</Text>
              <DateField value={followDate} onChange={(d) => { setFollowDate(d); onSetLead({ status: 'follow_up', followUpAt: d.toISOString() }); }} placeholder="Pick a date" />
            </View>
          ) : null}
          <Text style={ms.miniLabel}>Note</Text>
          <View style={{ flexDirection: 'row', gap: spacing[2] }}>
            <TextInput
              style={[ms.noteInput, { flex: 1 }]}
              value={note}
              onChangeText={setNote}
              placeholder="Internal note about this lead…"
              placeholderTextColor={colors.textDisabled}
            />
            <Pressable onPress={() => onSetLead({ note })} style={ms.noteSave}><Check size={16} color="#fff" /></Pressable>
          </View>

          {/* Assigned guide */}
          <Text style={ms.section}>Guide assignment</Text>
          {session?.assignedGuideName ? (
            <View style={ms.assignedRow}>
              <UserCog size={16} color={palette.primary[600]} />
              <Text style={ms.assignedName}>{session.assignedGuideName}</Text>
              <Pressable onPress={unassign} disabled={busy} style={ms.unassignBtn}><Text style={ms.unassignText}>Remove</Text></Pressable>
            </View>
          ) : (
            <Text style={ms.noneText}>No guide assigned</Text>
          )}

          <Text style={ms.section}>Assign to</Text>
          <View>
            {guides.length === 0 ? (
              <Text style={ms.noneText}>No guides available</Text>
            ) : guides.map(g => (
              <Pressable key={g._id} onPress={() => assign(g)} disabled={busy} style={ms.guideRow}>
                <Avatar name={g.name} size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={ms.guideName}>{g.name}</Text>
                  {g.phone ? <Text style={ms.guidePhone}>{g.phone}</Text> : null}
                </View>
                {session?.assignedGuideId === g._id ? <Check size={16} color={palette.primary[600]} /> : null}
              </Pressable>
            ))}
          </View>

          {/* Activity log */}
          {logs.length ? (
            <>
              <Text style={ms.section}>Activity</Text>
              {logs.slice(0, 12).map(l => (
                <View key={l.id} style={ms.logRow}>
                  <View style={ms.logDot} />
                  <View style={{ flex: 1 }}>
                    <Text style={ms.logText}>
                      <Text style={{ fontWeight: '700' }}>{(l.action || '').replace(/_/g, ' ')}</Text>
                      {l.guideName ? ` · ${l.guideName}` : ''}
                      {l.performedByName ? ` — ${l.performedByName}` : ''}
                    </Text>
                    {l.note ? <Text style={ms.logNote}>{l.note}</Text> : null}
                    <Text style={ms.logTime}>{formatTime(l.createdAt)}</Text>
                  </View>
                </View>
              ))}
            </>
          ) : null}
          </ScrollView>
        </View>
      </View>
    </RNModal>
  );
}

/* ─── styles ────────────────────────────────────────── */
const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[1],
    paddingHorizontal: spacing[3], paddingBottom: spacing[3],
    backgroundColor: colors.bgElevated, borderBottomWidth: 1, borderBottomColor: colors.borderMuted,
  },
  hIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  hName: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },
  hSub: { fontSize: typography.size['2xs'], color: colors.textMuted },
  aiBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.full, borderWidth: 1 },
  aiOn: { backgroundColor: palette.purple[50], borderColor: palette.purple[200] },
  aiOff: { backgroundColor: palette.amber[50], borderColor: palette.amber[200] },
  aiText: { fontSize: 10, fontWeight: '800' },

  daySep: { alignItems: 'center', marginVertical: spacing[2] },
  dayText: { fontSize: typography.size['2xs'], color: colors.textMuted, backgroundColor: colors.bgMuted, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.full, overflow: 'hidden', fontWeight: typography.weight.semibold },

  bubbleRow: { flexDirection: 'row' },
  bubble: { maxWidth: '80%', paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.xl },
  bubbleMedia: { maxWidth: '80%', padding: 4, borderRadius: radius.xl },
  bubbleText: { fontSize: typography.size.sm, lineHeight: 20 },
  bubbleMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 3 },
  bubbleTime: { fontSize: 10, fontVariant: ['tabular-nums'] },
  retry: { fontSize: 10, color: palette.red[300], fontWeight: '700' },
  imageMsg: { width: 200, height: 200, borderRadius: radius.lg, backgroundColor: colors.bgMuted },
  fileChip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.md, maxWidth: 220 },
  fileName: { flex: 1, fontSize: typography.size.xs, fontWeight: typography.weight.medium },

  winStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 5, paddingHorizontal: spacing[3] },
  winStripText: { fontSize: typography.size['2xs'], fontWeight: typography.weight.semibold },
  tplLink: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full, backgroundColor: palette.primary[600] },
  tplLinkText: { fontSize: 10, fontWeight: '800', color: '#fff' },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: spacing[2],
    paddingHorizontal: spacing[3], paddingTop: spacing[2],
    backgroundColor: colors.bgElevated, borderTopWidth: 1, borderTopColor: colors.borderMuted,
  },
  attachBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, backgroundColor: colors.bgMuted, borderRadius: radius.xl, paddingHorizontal: spacing[3], paddingVertical: spacing[2], fontSize: typography.size.base, color: colors.text, maxHeight: 120 },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center' },

  viewerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  viewerClose: { position: 'absolute', right: 16, width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.15)' },
  viewerImage: { width: '92%', height: '80%' },
});

const ms = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], maxHeight: '85%', paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[3] },
  title: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },

  aiRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], padding: spacing[3], backgroundColor: colors.bgMuted, borderRadius: radius.xl },
  aiIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: colors.text },
  rowSub: { fontSize: typography.size['2xs'], color: colors.textMuted, marginTop: 1 },
  toggle: { width: 46, height: 28, borderRadius: 14, backgroundColor: colors.borderStrong, padding: 3, justifyContent: 'center' },
  toggleOn: { backgroundColor: palette.primary[500] },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  knobOn: { alignSelf: 'flex-end' },

  section: { fontSize: typography.size.xs, fontWeight: typography.weight.bold, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing[4], marginBottom: spacing[2] },
  assignedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], padding: spacing[3], backgroundColor: palette.primary[50], borderRadius: radius.lg, borderWidth: 1, borderColor: palette.primary[200] },
  assignedName: { flex: 1, fontSize: typography.size.sm, fontWeight: typography.weight.semibold, color: palette.primary[800] },
  unassignBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: palette.red[50] },
  unassignText: { fontSize: typography.size.xs, fontWeight: '700', color: palette.red[600] },
  noneText: { fontSize: typography.size.sm, color: colors.textMuted, paddingVertical: spacing[1] },
  guideRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: spacing[2], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderMuted },
  guideName: { fontSize: typography.size.sm, fontWeight: typography.weight.semibold, color: colors.text },
  guidePhone: { fontSize: typography.size['2xs'], color: colors.textMuted, marginTop: 1 },

  leadRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  leadChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.full, borderWidth: 1 },
  leadDot: { width: 7, height: 7, borderRadius: 4 },
  leadChipText: { fontSize: typography.size.xs },
  miniLabel: { fontSize: typography.size['2xs'], fontWeight: typography.weight.semibold, color: colors.textMuted, marginTop: spacing[3], marginBottom: spacing[1] },
  noteInput: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[2], fontSize: typography.size.sm, color: colors.text },
  noteSave: { width: 42, borderRadius: radius.lg, backgroundColor: palette.primary[600], alignItems: 'center', justifyContent: 'center' },
  logRow: { flexDirection: 'row', gap: spacing[2], paddingVertical: spacing[2] },
  logDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: palette.primary[400], marginTop: 5 },
  logText: { fontSize: typography.size.xs, color: colors.text },
  logNote: { fontSize: typography.size['2xs'], color: colors.textMuted, marginTop: 1 },
  logTime: { fontSize: typography.size['2xs'], color: colors.textSubtle, marginTop: 1 },
});

const bot = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], maxHeight: '85%', paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] },
  title: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
  warn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: palette.amber[50], borderRadius: radius.lg, padding: spacing[2], marginTop: spacing[2] },
  warnText: { fontSize: typography.size['2xs'], color: palette.amber[700], flex: 1 },
  label: { fontSize: typography.size.xs, fontWeight: typography.weight.semibold, color: colors.textMuted, marginTop: spacing[3], marginBottom: spacing[1] },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: { paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: radius.full, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted },
  chipOn: { backgroundColor: palette.primary[50], borderColor: palette.primary[300] },
  chipText: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: '600' },
  chipTextOn: { color: palette.primary[700], fontWeight: '800' },
  pickRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing[2], paddingHorizontal: spacing[3], borderRadius: radius.lg, marginTop: 4, backgroundColor: colors.bgMuted },
  pickRowOn: { backgroundColor: palette.primary[50], borderWidth: 1, borderColor: palette.primary[200] },
  pickText: { fontSize: typography.size.sm, color: colors.text, flex: 1, paddingRight: spacing[2] },
  pickTextOn: { color: palette.primary[700], fontWeight: typography.weight.semibold },
  sendBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[4], borderRadius: radius.xl, marginTop: spacing[4] },
  sendText: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: '#fff' },
  input: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing[3], paddingVertical: spacing[3], fontSize: typography.size.base, color: colors.text },
  empty: { fontSize: typography.size.sm, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing[6] },
  tplRow: { paddingVertical: spacing[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderMuted },
  tplName: { fontSize: typography.size.sm, fontWeight: '800', color: colors.text, fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace' },
  tplBody: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: 3, lineHeight: 17 },
  tplMeta: { fontSize: typography.size['2xs'], color: colors.textSubtle, marginTop: 3 },
  tplPreview: { fontSize: typography.size.sm, color: colors.text, backgroundColor: colors.bgMuted, padding: spacing[3], borderRadius: radius.lg, lineHeight: 20, marginTop: spacing[2] },
  warnInline: { fontSize: typography.size['2xs'], color: palette.amber[700], marginTop: spacing[2] },
  backLink: { marginTop: spacing[3], alignSelf: 'flex-start' },
  backText: { fontSize: typography.size.xs, color: palette.primary[600], fontWeight: '700' },
});

const at = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.bgElevated, borderTopLeftRadius: radius['3xl'], borderTopRightRadius: radius['3xl'], paddingHorizontal: spacing[5], paddingTop: spacing[3] },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: 'center', marginBottom: spacing[3] },
  title: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text, marginBottom: spacing[4] },
  grid: { flexDirection: 'row', justifyContent: 'space-around', paddingBottom: spacing[2] },
  tile: { alignItems: 'center', gap: spacing[2] },
  circle: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: typography.size.xs, color: colors.textMuted, fontWeight: typography.weight.medium },
});
