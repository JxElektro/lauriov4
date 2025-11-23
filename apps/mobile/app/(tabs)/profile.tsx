import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth';
import { theme } from '@laurio/shared/src/theme';

export default function ProfileScreen() {
    const { user, signOut } = useAuth();

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                        {user?.id?.substring(0, 2).toUpperCase() || '??'}
                    </Text>
                </View>
                <Text style={styles.username}>{user?.id || 'User'}</Text>
                <Text style={styles.role}>Intern</Text>
            </View>

            <View style={styles.statsContainer}>
                <View style={styles.statItem}>
                    <Text style={styles.statValue}>{user?.xp || 0}</Text>
                    <Text style={styles.statLabel}>XP</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                    <Text style={styles.statValue}>100</Text>
                    <Text style={styles.statLabel}>Energy</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                    <Text style={styles.statValue}>1</Text>
                    <Text style={styles.statLabel}>Streak</Text>
                </View>
            </View>

            <View style={styles.progressSection}>
                <View style={styles.progressHeader}>
                    <Text style={styles.progressLabel}>Level Progress</Text>
                    <Text style={styles.progressValue}>{(user?.xp || 0) % 1000} / 1000 XP</Text>
                </View>
                <View style={styles.progressBarBg}>
                    <View
                        style={[
                            styles.progressBarFill,
                            { width: `${Math.min(100, ((user?.xp || 0) % 1000) / 10)}%` }
                        ]}
                    />
                </View>
                <Text style={styles.nextLevel}>Next Level: Junior</Text>
            </View>

            <View style={styles.section}>
                <TouchableOpacity style={styles.menuItem} onPress={signOut}>
                    <Text style={[styles.menuText, styles.logoutText]}>Log Out</Text>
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
    header: {
        alignItems: 'center',
        padding: theme.spacing.xl,
        backgroundColor: theme.colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.neutral[200],
    },
    avatar: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: theme.colors.primary[100],
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: theme.spacing.md,
    },
    avatarText: {
        fontSize: 32,
        fontWeight: 'bold',
        color: theme.colors.primary[700],
    },
    username: {
        fontSize: 24,
        fontWeight: 'bold',
        color: theme.colors.text.primary,
        marginBottom: theme.spacing.xs,
    },
    role: {
        fontSize: 16,
        color: theme.colors.text.secondary,
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    statsContainer: {
        flexDirection: 'row',
        backgroundColor: theme.colors.surface,
        marginTop: theme.spacing.md,
        padding: theme.spacing.lg,
        ...theme.shadows.sm,
    },
    statItem: {
        flex: 1,
        alignItems: 'center',
    },
    statValue: {
        fontSize: 24,
        fontWeight: 'bold',
        color: theme.colors.primary[600],
        marginBottom: 4,
    },
    statLabel: {
        fontSize: 12,
        color: theme.colors.text.secondary,
        textTransform: 'uppercase',
    },
    statDivider: {
        width: 1,
        backgroundColor: theme.colors.neutral[200],
    },
    progressSection: {
        backgroundColor: theme.colors.surface,
        marginTop: theme.spacing.md,
        padding: theme.spacing.lg,
        ...theme.shadows.sm,
    },
    progressHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: theme.spacing.sm,
    },
    progressLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: theme.colors.text.primary,
    },
    progressValue: {
        fontSize: 14,
        color: theme.colors.text.secondary,
    },
    progressBarBg: {
        height: 8,
        backgroundColor: theme.colors.neutral[200],
        borderRadius: 4,
        marginBottom: theme.spacing.sm,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: theme.colors.primary[500],
        borderRadius: 4,
    },
    nextLevel: {
        fontSize: 12,
        color: theme.colors.text.secondary,
        textAlign: 'right',
    },
    section: {
        marginTop: theme.spacing.xl,
        backgroundColor: theme.colors.surface,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: theme.colors.neutral[200],
    },
    menuItem: {
        padding: theme.spacing.lg,
        alignItems: 'center',
    },
    menuText: {
        fontSize: 16,
        fontWeight: '500',
    },
    logoutText: {
        color: theme.colors.error,
    },
});
