import React from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Alert, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { theme } from '@laurio/shared/src/theme';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { ShopItem } from '@laurio/shared';

export default function ShopScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Fetch shop items - using mock endpoint logic directly for now as we haven't exposed it in API routes yet
  // In a real app, we'd add the route to backend/src/routes/gamification.routes.ts
  // For this MVP, we'll simulate the API call here since we're using mocks anyway
  // But wait, we need to expose it in the backend app.ts first.
  // Let's assume we will add the route shortly.
  
  const { data: items, isLoading } = useQuery<ShopItem[]>({
    queryKey: ['shop'],
    queryFn: async () => {
      // Temporary: we need to implement the route in backend
      // For now, let's mock the response client-side to unblock UI dev if backend isn't ready
      // But since I am the backend dev too, I will add the route properly.
      const res = await api.get('/shop'); 
      return res.data;
    },
  });

  const buyMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const res = await api.post('/shop/buy', { userId: user.id, itemId });
      return res.data;
    },
    onSuccess: () => {
      Alert.alert('Success', 'Item purchased!');
      queryClient.invalidateQueries({ queryKey: ['profile'] }); // Refresh coins
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
    },
    onError: (err: any) => {
      Alert.alert('Error', err.response?.data?.message || 'Failed to buy item');
    },
  });

  const renderItem = ({ item }: { item: ShopItem }) => (
    <View style={styles.card}>
      <View style={styles.iconContainer}>
        <Text style={styles.icon}>{item.icon}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.name}>{item.name}</Text>
        <Text style={styles.description}>{item.description}</Text>
        <View style={styles.priceContainer}>
          <Text style={styles.price}>{item.price} 🪙</Text>
        </View>
      </View>
      <TouchableOpacity 
        style={[styles.buyButton, user?.coins < item.price && styles.disabledButton]}
        onPress={() => buyMutation.mutate(item.id)}
        disabled={user?.coins < item.price || buyMutation.isPending}
      >
        <Text style={styles.buyText}>Buy</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Shop</Text>
        <View style={styles.coinBalance}>
          <Text style={styles.coinText}>{user?.coins || 0} 🪙</Text>
        </View>
      </View>

      <FlatList
        data={items}
        renderItem={renderItem}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.neutral[200],
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: theme.colors.text.primary,
  },
  coinBalance: {
    backgroundColor: theme.colors.accent[100],
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.full,
  },
  coinText: {
    fontWeight: 'bold',
    color: theme.colors.accent[700],
  },
  list: {
    padding: theme.spacing.md,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    alignItems: 'center',
    ...theme.shadows.sm,
  },
  iconContainer: {
    width: 50,
    height: 50,
    backgroundColor: theme.colors.neutral[100],
    borderRadius: theme.borderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.md,
  },
  icon: {
    fontSize: 24,
  },
  info: {
    flex: 1,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.text.primary,
  },
  description: {
    fontSize: 12,
    color: theme.colors.text.secondary,
    marginBottom: 4,
  },
  priceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  price: {
    fontSize: 14,
    fontWeight: 'bold',
    color: theme.colors.accent[600],
  },
  buyButton: {
    backgroundColor: theme.colors.primary[500],
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.full,
    marginLeft: theme.spacing.md,
  },
  disabledButton: {
    backgroundColor: theme.colors.neutral[300],
  },
  buyText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 14,
  },
});
