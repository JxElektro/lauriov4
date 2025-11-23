import React from 'react';
import { View, Text, FlatList, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { theme } from '@laurio/shared/src/theme';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { InventoryItem, ShopItem } from '@laurio/shared';

export default function InventoryScreen() {
  const { user } = useAuth();

  const { data: inventory } = useQuery<any[]>({
    queryKey: ['inventory'],
    queryFn: async () => {
      const res = await api.get(`/inventory?userId=${user.id}`);
      return res.data;
    },
  });

  // We need to fetch item details to show names/icons
  // In a real app, we might include this in the inventory response or have a separate cache
  const { data: shopItems } = useQuery<ShopItem[]>({
    queryKey: ['shop'],
    queryFn: async () => {
      const res = await api.get('/shop');
      return res.data;
    },
  });

  const getItemDetails = (itemId: string) => {
    return shopItems?.find(i => i.id === itemId);
  };

  const renderItem = ({ item }: { item: InventoryItem }) => {
    const details = getItemDetails(item.item_id);
    if (!details) return null;

    return (
      <View style={styles.card}>
        <View style={styles.iconContainer}>
          <Text style={styles.icon}>{details.icon}</Text>
        </View>
        <View style={styles.info}>
          <Text style={styles.name}>{details.name}</Text>
          <Text style={styles.type}>{details.type}</Text>
        </View>
        <View style={styles.quantityBadge}>
          <Text style={styles.quantity}>x{item.quantity}</Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Inventory</Text>
      </View>

      <FlatList
        data={inventory}
        renderItem={renderItem}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Your inventory is empty.</Text>
            <Text style={styles.emptySubtext}>Visit the shop to buy items!</Text>
          </View>
        }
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
  type: {
    fontSize: 12,
    color: theme.colors.text.secondary,
    textTransform: 'capitalize',
  },
  quantityBadge: {
    backgroundColor: theme.colors.neutral[200],
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2,
    borderRadius: theme.borderRadius.full,
  },
  quantity: {
    fontSize: 12,
    fontWeight: 'bold',
    color: theme.colors.text.secondary,
  },
  emptyState: {
    padding: theme.spacing.xl,
    alignItems: 'center',
    marginTop: theme.spacing.xl,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.colors.text.primary,
    marginBottom: theme.spacing.sm,
  },
  emptySubtext: {
    color: theme.colors.text.secondary,
  },
});
