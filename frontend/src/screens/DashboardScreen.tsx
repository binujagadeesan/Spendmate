import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { apiRequest, formatInr, localToday } from '../api/client';

export function DashboardScreen() {
  const [data, setData] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const today = localToday();
      const month = today.slice(0, 7);
      const res = await apiRequest(`/dashboard?date=${today}&month=${month}&today=${today}`);
      setData(res);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      >
        <Text style={styles.title}>SpendMate</Text>
        <Text style={styles.subtitle}>Monthly overview & cumulative spend</Text>

        {data?.overspendingAlerts?.length > 0 && (
          <View style={styles.alertBox}>
            <Text style={styles.alertTitle}>Overspending Alerts</Text>
            {data.overspendingAlerts.map((a: any) => (
              <Text key={a.categoryId} style={styles.alertText}>
                {a.categoryName}: {a.warningMessage}
              </Text>
            ))}
          </View>
        )}

        <View style={styles.grid}>
          <View style={styles.card}>
            <Text style={styles.label}>Today</Text>
            <Text style={styles.value}>{formatInr(data?.snapshot?.todaySpentPaise || 0)}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.label}>This Month</Text>
            <Text style={styles.value}>{formatInr(data?.monthlyTotalPaise || 0)}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.label}>Cumulative</Text>
            <Text style={[styles.value, { color: '#059669' }]}>
              {formatInr(data?.snapshot?.cumulativeThroughSelectedPaise || 0)}
            </Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.label}>Remaining Budget</Text>
            <Text style={styles.value}>
              {data?.remainingMonthlyBudgetPaise !== null && data?.remainingMonthlyBudgetPaise !== undefined
                ? formatInr(data.remainingMonthlyBudgetPaise)
                : 'Not set'}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Group Balances</Text>
          <Text style={styles.rowText}>You owe: {formatInr(data?.groupOverview?.owedByYouPaise || 0)}</Text>
          <Text style={styles.rowText}>Owed to you: {formatInr(data?.groupOverview?.receivablePaise || 0)}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 16, gap: 14 },
  title: { fontSize: 24, fontWeight: '700', color: '#0F172A' },
  subtitle: { fontSize: 13, color: '#64748B' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { width: '48%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#E2E8F0' },
  label: { fontSize: 12, color: '#64748B' },
  value: { fontSize: 18, fontWeight: '700', color: '#0F172A', marginTop: 4 },
  alertBox: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, borderRadius: 14, padding: 12, gap: 4 },
  alertTitle: { color: '#B91C1C', fontWeight: '700', fontSize: 13 },
  alertText: { color: '#991B1B', fontSize: 12 },
  section: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', gap: 6 },
  sectionTitle: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  rowText: { fontSize: 13, color: '#334155' },
});
