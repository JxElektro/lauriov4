import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { theme } from '@laurio/shared/src/theme';
import type { Mission, UserMission } from '@laurio/shared';
import EmailReplyMission from '@/components/missions/EmailReplyMission';
import MissionSuccessScreen from '@/components/missions/MissionSuccessScreen';

export default function MissionDetailScreen() {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const { user } = useAuth();
    const queryClient = useQueryClient();
    const [activeUserMission, setActiveUserMission] = useState<UserMission | null>(null);

    // Fetch mission details
    const { data: mission, isLoading: isLoadingMission } = useQuery<Mission>({
        queryKey: ['mission', id],
        queryFn: async () => {
            const res = await api.get(`/missions?id=${id}`);
            // The API returns an array when filtering, but we want the specific mission
            // Since we don't have a get-by-id endpoint exposed in the list, we might need to adjust
            // For now, let's assume we can fetch all and find it, or better, fetch from the list cache
            // But for MVP, let's just fetch the list and find it to be safe
            const all = await api.get('/missions');
            return all.data.find((m: Mission) => m.id === id);
        },
    });

    // Start mission mutation
    const startMutation = useMutation({
        mutationFn: async () => {
            const res = await api.post(`/missions/${id}/start`, { userId: user.id });
            return res.data;
        },
        onSuccess: (data) => {
            console.log('Mission started:', data);
            // If we get a userMissionId, we can proceed
            // In a real app we would fetch the userMission state
            setActiveUserMission({
                id: data.userMissionId,
                mission_id: id as string,
                user_id: user.id,
                status: 'active',
                current_step_index: 0,
                // ... other fields
            } as UserMission);
        },
        onError: (error) => {
            Alert.alert('Error', 'Failed to start mission');
            console.error(error);
        },
    });

    if (isLoadingMission) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={theme.colors.primary[500]} />
            </View>
        );
    }

    if (!mission) {
        return (
            <View style={styles.container}>
                <Text>Mission not found</Text>
            </View>
        );
    }

    const [showSuccess, setShowSuccess] = useState(false);
    const [lastScore, setLastScore] = useState(0);

    // If mission is active, show the gameplay interface
    if (activeUserMission) {
        return (
            <>
                <EmailReplyMission
                    mission={mission}
                    userMission={activeUserMission}
                    onComplete={(score) => {
                        setLastScore(score);
                        setShowSuccess(true);
                        setActiveUserMission(null); // Exit gameplay mode
                    }}
                />
                <MissionSuccessScreen
                    visible={showSuccess}
                    score={lastScore}
                    xpEarned={mission.xp_reward}
                    onClose={() => {
                        setShowSuccess(false);
                        router.back();
                    }}
                />
            </>
        );
    }

    // Briefing Screen
    return (
        <SafeAreaView style={styles.container}>
            <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                        <Text style={styles.backText}>← Back</Text>
                    </TouchableOpacity>
                    <View style={[styles.badge, { backgroundColor: theme.colors.primary[100] }]}>
                        <Text style={[styles.badgeText, { color: theme.colors.primary[700] }]}>
                            {mission.role_level}
                        </Text>
                    </View>
                </View>

                <Text style={styles.title}>{mission.title}</Text>

                <View style={styles.infoRow}>
                    <View style={styles.infoItem}>
                        <Text style={styles.infoLabel}>Difficulty</Text>
                        <Text style={styles.infoValue}>{mission.difficulty}</Text>
                    </View>
                    <View style={styles.divider} />
                    <View style={styles.infoItem}>
                        <Text style={styles.infoLabel}>Reward</Text>
                        <Text style={[styles.infoValue, { color: theme.colors.primary[600] }]}>
                            +{mission.xp_reward} XP
                        </Text>
                    </View>
                    <View style={styles.divider} />
                    <View style={styles.infoItem}>
                        <Text style={styles.infoLabel}>Cost</Text>
                        <Text style={[styles.infoValue, { color: theme.colors.accent[600] }]}>
                            -{mission.energy_cost} ⚡
                        </Text>
                    </View>
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Briefing</Text>
                    <Text style={styles.description}>{mission.description}</Text>
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Objectives</Text>
                    {mission.config.steps.map((step: any, index: number) => (
                        <View key={step.id} style={styles.objectiveItem}>
                            <Text style={styles.objectiveNumber}>{index + 1}</Text>
                            <Text style={styles.objectiveText}>{step.instruction}</Text>
                        </View>
                    ))}
                </View>
            </ScrollView>

            <View style={styles.footer}>
                <TouchableOpacity
                    style={styles.startButton}
                    onPress={() => startMutation.mutate()}
                    disabled={startMutation.isPending}
                >
                    {startMutation.isPending ? (
                        <ActivityIndicator color="white" />
                    ) : (
                        <Text style={styles.startButtonText}>Start Mission</Text>
                    )}
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.background,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    content: {
        padding: theme.spacing.lg,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: theme.spacing.lg,
    },
    backButton: {
        padding: theme.spacing.xs,
    },
    backText: {
        color: theme.colors.primary[600],
        fontSize: 16,
    },
    badge: {
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: 4,
        borderRadius: theme.borderRadius.full,
    },
    badgeText: {
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'uppercase',
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: theme.colors.text.primary,
        marginBottom: theme.spacing.xl,
    },
    infoRow: {
        flexDirection: 'row',
        backgroundColor: theme.colors.surface,
        borderRadius: theme.borderRadius.md,
        padding: theme.spacing.md,
        marginBottom: theme.spacing.xl,
        ...theme.shadows.sm,
    },
    infoItem: {
        flex: 1,
        alignItems: 'center',
    },
    infoLabel: {
        fontSize: 12,
        color: theme.colors.text.secondary,
        marginBottom: 4,
        textTransform: 'uppercase',
    },
    infoValue: {
        fontSize: 16,
        fontWeight: '600',
        color: theme.colors.text.primary,
        textTransform: 'capitalize',
    },
    divider: {
        width: 1,
        backgroundColor: theme.colors.neutral[200],
    },
    section: {
        marginBottom: theme.spacing.xl,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: theme.colors.text.primary,
        marginBottom: theme.spacing.md,
    },
    description: {
        fontSize: 16,
        color: theme.colors.text.secondary,
        lineHeight: 24,
    },
    objectiveItem: {
        flexDirection: 'row',
        marginBottom: theme.spacing.md,
    },
    objectiveNumber: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: theme.colors.primary[100],
        color: theme.colors.primary[700],
        textAlign: 'center',
        lineHeight: 24,
        fontSize: 14,
        fontWeight: 'bold',
        marginRight: theme.spacing.md,
    },
    objectiveText: {
        flex: 1,
        fontSize: 16,
        color: theme.colors.text.primary,
        lineHeight: 24,
    },
    footer: {
        padding: theme.spacing.lg,
        backgroundColor: theme.colors.surface,
        borderTopWidth: 1,
        borderTopColor: theme.colors.neutral[200],
    },
    startButton: {
        backgroundColor: theme.colors.primary[500],
        padding: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
        alignItems: 'center',
        ...theme.shadows.md,
    },
    startButtonText: {
        color: 'white',
        fontSize: 18,
        fontWeight: 'bold',
    },
});
