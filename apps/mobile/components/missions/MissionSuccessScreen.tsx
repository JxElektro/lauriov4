import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import { theme } from '@laurio/shared/src/theme';
import { useRouter } from 'expo-router';

interface Props {
    visible: boolean;
    score: number;
    xpEarned: number;
    onClose: () => void;
}

export default function MissionSuccessScreen({ visible, score, xpEarned, onClose }: Props) {
    const router = useRouter();

    if (!visible) return null;

    return (
        <Modal visible={visible} animationType="fade" transparent>
            <View style={styles.overlay}>
                <View style={styles.card}>
                    <View style={styles.header}>
                        <Text style={styles.emoji}>🎉</Text>
                        <Text style={styles.title}>Mission Complete!</Text>
                    </View>

                    <View style={styles.statsContainer}>
                        <View style={styles.statItem}>
                            <Text style={styles.statLabel}>Score</Text>
                            <Text style={styles.statValue}>{score}%</Text>
                        </View>
                        <View style={styles.divider} />
                        <View style={styles.statItem}>
                            <Text style={styles.statLabel}>XP Earned</Text>
                            <Text style={[styles.statValue, { color: theme.colors.primary[600] }]}>
                                +{xpEarned}
                            </Text>
                        </View>
                    </View>

                    <Text style={styles.message}>
                        Excellent work! You're demonstrating great professional communication skills.
                    </Text>

                    <TouchableOpacity
                        style={styles.button}
                        onPress={onClose}
                    >
                        <Text style={styles.buttonText}>Continue</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: theme.spacing.lg,
    },
    card: {
        backgroundColor: theme.colors.surface,
        borderRadius: theme.borderRadius.xl,
        padding: theme.spacing.xl,
        width: '100%',
        maxWidth: 400,
        alignItems: 'center',
        ...theme.shadows.lg,
    },
    header: {
        alignItems: 'center',
        marginBottom: theme.spacing.xl,
    },
    emoji: {
        fontSize: 64,
        marginBottom: theme.spacing.md,
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: theme.colors.text.primary,
    },
    statsContainer: {
        flexDirection: 'row',
        backgroundColor: theme.colors.neutral[50],
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.lg,
        marginBottom: theme.spacing.xl,
        width: '100%',
    },
    statItem: {
        flex: 1,
        alignItems: 'center',
    },
    statLabel: {
        fontSize: 14,
        color: theme.colors.text.secondary,
        textTransform: 'uppercase',
        marginBottom: 4,
        fontWeight: '600',
    },
    statValue: {
        fontSize: 32,
        fontWeight: 'bold',
        color: theme.colors.text.primary,
    },
    divider: {
        width: 1,
        backgroundColor: theme.colors.neutral[200],
    },
    message: {
        textAlign: 'center',
        color: theme.colors.text.secondary,
        fontSize: 16,
        lineHeight: 24,
        marginBottom: theme.spacing.xl,
    },
    button: {
        backgroundColor: theme.colors.primary[500],
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.xl,
        borderRadius: theme.borderRadius.full,
        width: '100%',
        alignItems: 'center',
    },
    buttonText: {
        color: 'white',
        fontSize: 18,
        fontWeight: 'bold',
    },
});
