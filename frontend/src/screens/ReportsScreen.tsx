import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { apiRequest, formatInr, localToday } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function ReportsScreen() {
  const { logout } = useAuth();
  const [totalPaise, setTotalPaise] = useState(0);

  const load = useCallback(async () => {
    const today = localToday();
    const start = `${today.slice(0, 7)}-01`;
    const res = await apiRequest<{ totalPaise: number }>(`/reports?type=monthly&startDate=${start}&endDate=${today}&today=${today}`);
    setTotalPaise(res.totalPaise);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Monthly Report</Text>
        <Text style={styles.value}>{formatInr(totalPaise)}</Text>
        <Pressable style={styles.btn} onPress={() => Alert.alert('CSV Export', 'Use the web dashboard or backend /api/reports?format=csv endpoint to download CSV reports.')}>
          <Text style={styles.btnText}>Export CSV</Text>
        </Pressable>
        <Pressable style={styles.logoutBtn} onPress={logout}>
          <Text style={styles.logoutText}>Sign out</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC', padding: 16 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#E2E8F0', gap: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#0F172A' },
  value: { fontSize: 28, fontWeight: '700', color: '#059669' },
  btn: { height: 44, borderRadius: 10, backgroundColor: '#059669', justifyContent: 'center', alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '600' },
  logoutBtn: { height: 44, borderRadius: 10, borderWidth: 1, borderColor: '#FCA5A5', justifyContent: 'center', alignItems: 'center' },
  logoutText: { color: '#DC2626', fontWeight: '600' },
});
