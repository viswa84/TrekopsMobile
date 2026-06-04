import { useState, useEffect } from 'react';
import {
  View, Text, TextInput, ScrollView, StyleSheet, Pressable, Switch, Platform, Alert, ActivityIndicator, KeyboardAvoidingView
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation } from '@apollo/client/react';
import { ArrowLeft, Save, Check } from 'lucide-react-native';

import DateField from '../../../src/components/ui/DateField';
import { colors, palette, radius, spacing, typography, shadow } from '../../../src/theme';
import { GET_TREKS, GET_GUIDES, GET_DEPARTURE, GET_DEPARTURES, GET_CITIES, GET_BOARDING_POINTS } from '../../../src/graphql/queries';
import { CREATE_DEPARTURE, UPDATE_DEPARTURE } from '../../../src/graphql/mutations';

export default function DepartureFormScreen() {
  const router = useRouter();
  const { editId, duplicateId } = useLocalSearchParams();
  const isEditing = !!editId;

  const [createDep, { loading: creating }] = useMutation(CREATE_DEPARTURE, {
    refetchQueries: [{ query: GET_DEPARTURES }]
  });
  const [updateDep, { loading: updating }] = useMutation(UPDATE_DEPARTURE, {
    refetchQueries: [{ query: GET_DEPARTURES }]
  });

  const { data: treksData } = useQuery(GET_TREKS, { variables: { isActive: true } });
  const { data: guidesData } = useQuery(GET_GUIDES);
  const { data: citiesData } = useQuery(GET_CITIES, { variables: { isActive: true } });
  const { data: bpData } = useQuery(GET_BOARDING_POINTS, { variables: { isActive: true } });
  
  const { data: depData, loading: fetchingDep } = useQuery(GET_DEPARTURE, {
    variables: { id: editId || duplicateId },
    skip: !editId && !duplicateId,
  });

  // Form State
  const [trekId, setTrekId] = useState('');
  const [guideId, setGuideId] = useState('');
  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  
  const [nights, setNights] = useState('');
  const [days, setDays] = useState('');
  const [capacity, setCapacity] = useState('20');
  const [price, setPrice] = useState('');
  const [status, setStatus] = useState('Open');
  
  const [meetingPoint, setMeetingPoint] = useState('');
  const [transport, setTransport] = useState('');
  const [contact, setContact] = useState('');
  
  const [acceptPartial, setAcceptPartial] = useState(false);
  const [partialAmount, setPartialAmount] = useState('');

  const [cityPickups, setCityPickups] = useState([]); // Array of { cityId, boardingPointIds: [] }

  useEffect(() => {
    if (depData?.getDeparture) {
      const d = depData.getDeparture;
      setTrekId(d.trekId || '');
      setGuideId(d.guideId || '');
      if (d.startDate) setStartDate(new Date(d.startDate));
      if (d.endDate) setEndDate(new Date(d.endDate));
      setNights(d.nights != null ? String(d.nights) : '');
      setDays(d.days != null ? String(d.days) : '');
      setCapacity(d.capacity != null ? String(d.capacity) : '20');
      setPrice(d.price != null ? String(d.price) : '');
      setStatus(isEditing ? d.status : 'Open');
      setMeetingPoint(d.meetingPoint || '');
      setTransport(d.transport || '');
      setContact(d.contact || '');
      setAcceptPartial(!!d.acceptPartialPayment);
      setPartialAmount(d.partialPaymentAmount != null ? String(d.partialPaymentAmount) : '');

      if (d.cityPickups && d.cityPickups.length > 0) {
        setCityPickups(
          d.cityPickups.map(cp => ({
            cityId: cp.cityId,
            boardingPointIds: (cp.boardingPoints || []).map(bp => bp._id),
          }))
        );
      } else if (d.cityId) {
        setCityPickups([{ cityId: d.cityId, boardingPointIds: d.boardingPointIds || [] }]);
      }
    }
  }, [depData, isEditing]);

  const handleSave = async () => {
    if (!trekId) return Alert.alert('Error', 'Please select a trek.');
    if (!price) return Alert.alert('Error', 'Please enter a base price.');
    if (!capacity) return Alert.alert('Error', 'Please enter capacity.');

    const nNights = parseInt(nights, 10) || 0;
    const nDays = parseInt(days, 10) || 0;
    
    const trek = (treksData?.getTreks || []).find(t => t._id === trekId);

    const input = {
      trekId,
      trekName: trek?.name || '',
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      nights: nNights,
      days: nDays,
      duration: `${nNights} Night${nNights !== 1 ? 's' : ''} / ${nDays} Day${nDays !== 1 ? 's' : ''}`,
      capacity: parseInt(capacity, 10),
      price: parseFloat(price),
      guideId: guideId || undefined,
      status,
      meetingPoint,
      transport,
      contact,
      acceptPartialPayment: acceptPartial,
      partialPaymentAmount: acceptPartial && partialAmount ? parseFloat(partialAmount) : null,
      cityPickups: cityPickups.map(cp => ({ cityId: cp.cityId, boardingPointIds: cp.boardingPointIds || [] })),
      boardingPointIds: cityPickups.flatMap(cp => cp.boardingPointIds || []),
    };

    try {
      if (isEditing) {
        const updateInput = { ...input };
        delete updateInput.trekId;
        await updateDep({ variables: { id: editId, input: updateInput } });
        Alert.alert('Success', 'Batch updated successfully!');
      } else {
        await createDep({ variables: { input } });
        Alert.alert('Success', 'Batch created successfully!');
      }
      router.back();
    } catch (e) {
      Alert.alert('Error', e.message);
    }
  };

  const loading = creating || updating || fetchingDep;

  if (fetchingDep) {
    return <View style={styles.center}><ActivityIndicator size="large" color={palette.primary[600]} /></View>;
  }

  const treks = treksData?.getTreks || [];
  const guides = guidesData?.getGuides || [];
  const allCities = citiesData?.getCities || [];
  const allBps = bpData?.getBoardingPoints || [];

  const toggleCity = (cityId) => {
    setCityPickups(prev => {
      const exists = prev.find(p => p.cityId === cityId);
      if (exists) return prev.filter(p => p.cityId !== cityId);
      return [...prev, { cityId, boardingPointIds: [] }];
    });
  };

  const toggleBp = (cityId, bpId) => {
    setCityPickups(prev => prev.map(p => {
      if (p.cityId !== cityId) return p;
      const bpIds = p.boardingPointIds || [];
      if (bpIds.includes(bpId)) return { ...p, boardingPointIds: bpIds.filter(id => id !== bpId) };
      return { ...p, boardingPointIds: [...bpIds, bpId] };
    }));
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.push('/(admin)/departures')} style={styles.backBtn} hitSlop={12}>
          <ArrowLeft size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{isEditing ? 'Edit Batch' : duplicateId ? 'Duplicate Batch' : 'New Batch'}</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        
        {/* Trek Selection */}
        <View style={styles.section}>
          <Text style={styles.label}>Select Trek *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing[4] }} contentContainerStyle={{ paddingHorizontal: spacing[4], gap: spacing[2] }}>
            {treks.map(t => (
              <Pressable key={t._id} onPress={() => setTrekId(t._id)} style={[styles.chip, trekId === t._id && styles.chipActive]}>
                <Text style={[styles.chipText, trekId === t._id && styles.chipTextActive]}>{t.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Departure Cities */}
        <View style={styles.section}>
          <Text style={styles.label}>Departure Cities (Multiple)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing[4] }} contentContainerStyle={{ paddingHorizontal: spacing[4], gap: spacing[2] }}>
            {allCities.map(c => {
              const isSelected = cityPickups.some(cp => cp.cityId === c._id);
              return (
                <Pressable key={c._id} onPress={() => toggleCity(c._id)} style={[styles.chip, isSelected && styles.chipActive]}>
                  <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>{c.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Boarding Points for Selected Cities */}
        {cityPickups.map(cp => {
          const city = allCities.find(c => c._id === cp.cityId);
          if (!city) return null;
          const bps = allBps.filter(b => b.cityId === cp.cityId);
          
          return (
            <View key={cp.cityId} style={styles.section}>
              <Text style={styles.label}>{city.name} Boarding Points</Text>
              <View style={styles.bpsContainer}>
                {bps.map(bp => {
                  const isChecked = cp.boardingPointIds?.includes(bp._id);
                  return (
                    <Pressable key={bp._id} onPress={() => toggleBp(cp.cityId, bp._id)} style={styles.bpRow}>
                      <View style={[styles.checkbox, isChecked && styles.checkboxActive]}>
                        {isChecked && <Check size={14} color="#fff" />}
                      </View>
                      <Text style={styles.bpText}>{bp.name}</Text>
                    </Pressable>
                  );
                })}
                {bps.length === 0 && <Text style={styles.subText}>No boarding points found for {city.name}.</Text>}
              </View>
            </View>
          );
        })}

        {/* Dates */}
        <View style={styles.sectionRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Start Date</Text>
            <DateField
              value={startDate}
              onChange={(d) => {
                setStartDate(d);
                if (endDate < d) setEndDate(d);
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>End Date</Text>
            <DateField
              value={endDate}
              minimumDate={startDate}
              onChange={setEndDate}
            />
          </View>
        </View>

        {/* Duration & Capacity */}
        <View style={styles.sectionRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Nights</Text>
            <TextInput style={styles.input} value={nights} onChangeText={setNights} keyboardType="numeric" placeholder="e.g. 2" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Days</Text>
            <TextInput style={styles.input} value={days} onChangeText={setDays} keyboardType="numeric" placeholder="e.g. 3" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Capacity *</Text>
            <TextInput style={styles.input} value={capacity} onChangeText={setCapacity} keyboardType="numeric" placeholder="Max people" />
          </View>
        </View>

        {/* Pricing */}
        <View style={styles.section}>
          <Text style={styles.label}>Base Price (₹) *</Text>
          <TextInput style={styles.input} value={price} onChangeText={setPrice} keyboardType="numeric" placeholder="e.g. 4500" />
        </View>

        {/* Partial Payments */}
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.labelRow}>Allow Partial / Advance Payment</Text>
            <Text style={styles.subText}>Customer can book by paying an advance amount</Text>
          </View>
          <Switch value={acceptPartial} onValueChange={setAcceptPartial} trackColor={{ true: palette.primary[500] }} />
        </View>

        {acceptPartial && (
          <View style={[styles.section, { marginTop: 0 }]}>
            <Text style={styles.label}>Advance Amount Required (₹) *</Text>
            <TextInput style={styles.input} value={partialAmount} onChangeText={setPartialAmount} keyboardType="numeric" placeholder="e.g. 1500" />
          </View>
        )}

        {/* Guide Selection */}
        <View style={styles.section}>
          <Text style={styles.label}>Assign Guide</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing[4] }} contentContainerStyle={{ paddingHorizontal: spacing[4], gap: spacing[2] }}>
            <Pressable onPress={() => setGuideId('')} style={[styles.chip, !guideId && styles.chipActive]}>
              <Text style={[styles.chipText, !guideId && styles.chipTextActive]}>Unassigned</Text>
            </Pressable>
            {guides.map(g => (
              <Pressable key={g._id} onPress={() => setGuideId(g._id)} style={[styles.chip, guideId === g._id && styles.chipActive]}>
                <Text style={[styles.chipText, guideId === g._id && styles.chipTextActive]}>{g.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Details */}
        <View style={styles.section}>
          <Text style={styles.label}>Meeting Point</Text>
          <TextInput style={styles.input} value={meetingPoint} onChangeText={setMeetingPoint} placeholder="e.g. Majestic Bus Stand, Bangalore" />
        </View>
        
        <View style={styles.section}>
          <Text style={styles.label}>Transport Included</Text>
          <TextInput style={styles.input} value={transport} onChangeText={setTransport} placeholder="e.g. Non-AC Tempo Traveller" />
        </View>

        {/* Status */}
        <View style={styles.section}>
          <Text style={styles.label}>Booking Status</Text>
          <View style={{ flexDirection: 'row', gap: spacing[2] }}>
            {['Open', 'Almost Full', 'Full'].map(s => (
              <Pressable key={s} onPress={() => setStatus(s)} style={[styles.chip, status === s && styles.chipActive]}>
                <Text style={[styles.chipText, status === s && styles.chipTextActive]}>{s}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Footer Save Button */}
      <View style={styles.footer}>
        <Pressable onPress={handleSave} disabled={loading} style={[styles.saveBtn, loading && { opacity: 0.7 }]}>
          {loading ? <ActivityIndicator color="#fff" /> : <><Save size={20} color="#fff" /><Text style={styles.saveBtnText}>{isEditing ? 'Update Batch' : 'Create Batch'}</Text></>}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing[4], paddingTop: spacing[12], paddingBottom: spacing[4],
    backgroundColor: colors.bgElevated, borderBottomWidth: 1, borderBottomColor: colors.borderMuted,
    ...shadow.xs,
  },
  backBtn: { padding: 4, marginLeft: -4 },
  headerTitle: { fontSize: typography.size.lg, fontWeight: typography.weight.bold, color: colors.text },
  
  scroll: { flex: 1 },
  scrollContent: { padding: spacing[4] },
  
  section: { marginBottom: spacing[5] },
  sectionRow: { flexDirection: 'row', gap: spacing[3], marginBottom: spacing[5] },
  label: { fontSize: typography.size.sm, fontWeight: typography.weight.medium, color: colors.text, marginBottom: spacing[2] },
  
  input: {
    backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.lg, padding: spacing[3], fontSize: typography.size.base, color: colors.text,
  },
  
  dateInput: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.lg, padding: spacing[3],
  },
  dateText: { fontSize: typography.size.base, color: colors.text },
  
  chip: {
    paddingHorizontal: spacing[4], paddingVertical: spacing[2],
    borderRadius: radius.full, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.borderMuted,
  },
  chipActive: { backgroundColor: palette.primary[50], borderColor: palette.primary[200] },
  chipText: { fontSize: typography.size.sm, color: colors.textMuted, fontWeight: '500' },
  chipTextActive: { color: palette.primary[700], fontWeight: '600' },
  
  bpsContainer: { backgroundColor: colors.bgElevated, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderMuted, overflow: 'hidden' },
  bpRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], padding: spacing[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderMuted },
  checkbox: { width: 20, height: 20, borderRadius: 4, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  checkboxActive: { backgroundColor: palette.primary[600], borderColor: palette.primary[600] },
  bpText: { fontSize: typography.size.sm, color: colors.text, flex: 1 },

  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[5], padding: spacing[3], backgroundColor: colors.bgElevated, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderMuted },
  labelRow: { fontSize: typography.size.base, fontWeight: typography.weight.medium, color: colors.text },
  subText: { fontSize: typography.size.xs, color: colors.textMuted, marginTop: 2 },
  
  footer: { padding: spacing[4], paddingBottom: spacing[8], backgroundColor: colors.bgElevated, borderTopWidth: 1, borderTopColor: colors.borderMuted },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2], backgroundColor: palette.primary[600], paddingVertical: spacing[4], borderRadius: radius.xl },
  saveBtnText: { fontSize: typography.size.base, fontWeight: '700', color: '#fff' },
});
