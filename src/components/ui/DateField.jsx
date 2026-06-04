/**
 * DateField — pure-JS date picker (no native module).
 *
 * Replaces @react-native-community/datetimepicker so the app bundles and runs
 * without a native rebuild. Tap → opens a month-grid calendar modal.
 *
 * Props:
 *   value        Date          currently-selected date
 *   onChange     (Date)=>void  called when a day is picked
 *   minimumDate  Date?         days before this are disabled
 *   placeholder  string?
 */
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { colors, palette, radius, spacing, typography } from '../../theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
function fmt(d) {
  if (!d) return '';
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

export default function DateField({ value, onChange, minimumDate, placeholder = 'Select date' }) {
  const [open, setOpen] = useState(false);
  const initial = value instanceof Date && !isNaN(value) ? value : new Date();
  const [viewMonth, setViewMonth] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1));

  const min = minimumDate ? startOfDay(minimumDate) : null;

  const buildGrid = () => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    return cells;
  };

  const pick = (d) => {
    if (min && startOfDay(d) < min) return;
    onChange?.(d);
    setOpen(false);
  };

  return (
    <>
      <Pressable style={styles.field} onPress={() => setOpen(true)}>
        <CalendarIcon size={16} color={colors.textMuted} />
        <Text style={[styles.fieldText, !value && { color: colors.textDisabled }]}>
          {value ? fmt(value) : placeholder}
        </Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable style={styles.overlay} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            {/* month header */}
            <View style={styles.monthHeader}>
              <Pressable
                hitSlop={10}
                onPress={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))}
                style={styles.navBtn}
              >
                <ChevronLeft size={20} color={colors.text} />
              </Pressable>
              <Text style={styles.monthTitle}>
                {MONTHS[viewMonth.getMonth()]} {viewMonth.getFullYear()}
              </Text>
              <Pressable
                hitSlop={10}
                onPress={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))}
                style={styles.navBtn}
              >
                <ChevronRight size={20} color={colors.text} />
              </Pressable>
            </View>

            {/* day-of-week labels */}
            <View style={styles.dowRow}>
              {DOW.map((d, i) => <Text key={i} style={styles.dowText}>{d}</Text>)}
            </View>

            {/* day grid */}
            <View style={styles.grid}>
              {buildGrid().map((d, i) => {
                if (!d) return <View key={i} style={styles.cell} />;
                const selected = value instanceof Date && sameDay(d, value);
                const disabled = min && startOfDay(d) < min;
                return (
                  <Pressable
                    key={i}
                    style={styles.cell}
                    onPress={() => pick(d)}
                    disabled={disabled}
                  >
                    <View style={[styles.dayCircle, selected && styles.daySelected]}>
                      <Text style={[
                        styles.dayText,
                        selected && styles.dayTextSelected,
                        disabled && styles.dayTextDisabled,
                      ]}>
                        {d.getDate()}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <Pressable style={styles.todayBtn} onPress={() => pick(new Date())}>
              <Text style={styles.todayText}>Today</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row', alignItems: 'center', gap: spacing[2],
    backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.lg, padding: spacing[3],
  },
  fieldText: { fontSize: typography.size.base, color: colors.text },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: spacing[5] },
  sheet: {
    width: '100%', maxWidth: 360, backgroundColor: colors.bgElevated,
    borderRadius: radius['2xl'], padding: spacing[4],
  },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[3] },
  navBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgMuted },
  monthTitle: { fontSize: typography.size.base, fontWeight: typography.weight.bold, color: colors.text },

  dowRow: { flexDirection: 'row', marginBottom: spacing[1] },
  dowText: { flex: 1, textAlign: 'center', fontSize: typography.size['2xs'], fontWeight: typography.weight.bold, color: colors.textSubtle },

  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  dayCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  daySelected: { backgroundColor: palette.primary[600] },
  dayText: { fontSize: typography.size.sm, color: colors.text, fontWeight: typography.weight.medium },
  dayTextSelected: { color: '#FFFFFF', fontWeight: typography.weight.bold },
  dayTextDisabled: { color: colors.textDisabled },

  todayBtn: { marginTop: spacing[3], alignSelf: 'center', paddingHorizontal: spacing[5], paddingVertical: spacing[2], borderRadius: radius.full, backgroundColor: palette.primary[50] },
  todayText: { fontSize: typography.size.sm, fontWeight: typography.weight.bold, color: palette.primary[700] },
});
