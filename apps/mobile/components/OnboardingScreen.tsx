import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Image } from 'react-native';
import { theme } from '@laurio/shared/src/theme';

interface Props {
    visible: boolean;
    onComplete: () => void;
}

export default function OnboardingScreen({ visible, onComplete }: Props) {
    if (!visible) return null;

    return (
        <Modal visible={visible} animationType="slide" transparent={false}>
            <View style={styles.container}>
                <View style={styles.content}>
                    <View style={styles.iconContainer}>
                        <Text style={styles.icon}>🏢</Text>
                    </View>

                    <Text style={styles.title}>Welcome to Laurio Corp</Text>
                    <Text style={styles.subtitle}>Professional Roleplay Simulator</Text>

                    <View style={styles.card}>
                        <Text style={styles.text}>
                            You've just been hired as an <Text style={styles.highlight}>Intern</Text>.
                        </Text>
                        <Text style={styles.text}>
                            Your goal is to handle professional situations, communicate effectively, and climb the corporate ladder.
                        </Text>
                        <Text style={styles.text}>
                            Complete missions to earn <Text style={styles.xp}>XP</Text> and prove your worth!
                        </Text>
                    </View>

                    <TouchableOpacity style={styles.button} onPress={onComplete}>
                        <Text style={styles.buttonText}>Start My First Day</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.background,
        justifyContent: 'center',
        padding: theme.spacing.xl,
    },
    content: {
        alignItems: 'center',
        maxWidth: 500,
        width: '100%',
        alignSelf: 'center',
    },
    iconContainer: {
        width: 100,
        height: 100,
        backgroundColor: theme.colors.primary[100],
        borderRadius: 50,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: theme.spacing.xl,
    },
    icon: {
        fontSize: 48,
    },
    title: {
        fontSize: 32,
        fontWeight: 'bold',
        color: theme.colors.text.primary,
        marginBottom: theme.spacing.xs,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 18,
        color: theme.colors.text.secondary,
        marginBottom: theme.spacing.xxl,
        textAlign: 'center',
    },
    card: {
        backgroundColor: theme.colors.surface,
        padding: theme.spacing.xl,
        borderRadius: theme.borderRadius.lg,
        width: '100%',
        marginBottom: theme.spacing.xl,
        ...theme.shadows.md,
    },
    text: {
        fontSize: 16,
        lineHeight: 24,
        color: theme.colors.text.primary,
        marginBottom: theme.spacing.md,
        textAlign: 'center',
    },
    highlight: {
        fontWeight: 'bold',
        color: theme.colors.primary[600],
    },
    xp: {
        fontWeight: 'bold',
        color: theme.colors.accent[600],
    },
    button: {
        backgroundColor: theme.colors.primary[500],
        paddingVertical: theme.spacing.lg,
        paddingHorizontal: theme.spacing.xl,
        borderRadius: theme.borderRadius.full,
        width: '100%',
        alignItems: 'center',
        ...theme.shadows.md,
    },
    buttonText: {
        color: 'white',
        fontSize: 18,
        fontWeight: 'bold',
    },
});
