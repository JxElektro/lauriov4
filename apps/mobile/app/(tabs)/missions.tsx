import React from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { api } from '@/lib/api';
import { theme } from '@laurio/shared/src/theme';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Mission } from '@laurio/shared';
import OnboardingScreen from '@/components/OnboardingScreen';

export default function MissionsScreen() {
    const router = useRouter();

    const { data: missions, isLoading, refetch } = useQuery<Mission[]>({
        queryKey: ['missions'],
        queryFn: async () => {
            const res = await api.get('/missions');
            return res.data;
        },
    });

    const [showOnboarding, setShowOnboarding] = React.useState(false);

    React.useEffect(() => {
        // Check if it's the first time (mock logic for now)
        // In real app, check AsyncStorage or user profile flag
        if (missions && missions.length > 0) {
            // Simple check: if user has 0 XP, show onboarding
            // We'd need user context here, but let's just show it once per session for demo
            // Or better, use a local state that defaults to true if we want to force it for the demo
            // Let's use a simple "hasSeenOnboarding" in memory for this session
            if (!(global as any).hasSeenOnboarding) {
                setShowOnboarding(true);
                (global as any).hasSeenOnboarding = true;
            }
        }
    }, [missions]);

    const handleMissionPress = (missionId: string) => {
        router.push(`/mission/${missionId}`);
    };

    const renderMission = ({ item }: { item: Mission }) => (
        <TouchableOpacity
            style={styles.card}
            onPress={() => handleMissionPress(item.id)}
        >
            <View style={styles.cardHeader}>
                <Text style={styles.missionTitle}>{item.title}</Text>
                <View style={[styles.badge, { backgroundColor: getDifficultyColor(item.difficulty) }]}>
                    <Text style={styles.badgeText}>{item.difficulty}</Text>
                </View>
            </View>

            <Text style={styles.missionDesc} numberOfLines={2}>
                {item.description}
            </Text>

            <View style={styles.cardFooter}>
                <Text style={styles.rewardText}>+{item.xp_reward} XP</Text>
                <Text style={styles.costText}>-{item.energy_cost} ⚡</Text>
            </View>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Available Missions</Text>
            </View>

            <FlatList
                data={missions}
                renderItem={renderMission}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.list}
                refreshControl={
                    <RefreshControl refreshing={isLoading} onRefresh={refetch} />
                }
                ListEmptyComponent={
                    !isLoading ? (
                        <View style={styles.emptyState}>
                            <Text style={styles.emptyText}>No missions available</Text>
                        </View>
                    ) : null
                }
            />

            <OnboardingScreen
                visible={showOnboarding}
                onComplete={() => setShowOnboarding(false)}
            />
        </SafeAreaView>
    );
}

function getDifficultyColor(difficulty: string) {
    switch (difficulty) {
        case 'easy': return theme.colors.success;
        case 'medium': return theme.colors.warning;
        case 'hard': return theme.colors.error;
        default: return theme.colors.neutral[500];
    }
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
        backgroundColor: theme.colors.surface,
        borderRadius: theme.borderRadius.md,
        padding: theme.spacing.md,
        marginBottom: theme.spacing.md,
        ...theme.shadows.sm,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: theme.spacing.sm,
    },
    missionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: theme.colors.text.primary,
        flex: 1,
        marginRight: theme.spacing.sm,
    },
    badge: {
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: 2,
        borderRadius: theme.borderRadius.full,
    },
    badgeText: {
        color: 'white',
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'capitalize',
    },
    missionDesc: {
        fontSize: 14,
        color: theme.colors.text.secondary,
        marginBottom: theme.spacing.md,
        lineHeight: 20,
    },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: theme.spacing.md,
    },
    rewardText: {
        fontSize: 14,
        fontWeight: '600',
        color: theme.colors.primary[600],
    },
    costText: {
        fontSize: 14,
        fontWeight: '600',
        color: theme.colors.accent[600],
    },
    emptyState: {
        padding: theme.spacing.xl,
        alignItems: 'center',
    },
    emptyText: {
        color: theme.colors.text.secondary,
    },
});
