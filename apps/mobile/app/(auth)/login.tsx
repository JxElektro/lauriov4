import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '@/lib/auth';
import { theme } from '@laurio/shared/src/theme';

export default function LoginScreen() {
    const [userId, setUserId] = useState('user_001'); // Default for dev
    const { signIn, isLoading } = useAuth();
    const [isSigningIn, setIsSigningIn] = useState(false);

    const handleSignIn = async () => {
        if (!userId.trim()) return;

        setIsSigningIn(true);
        try {
            await signIn(userId);
        } catch (error) {
            console.error('Login failed', error);
        } finally {
            setIsSigningIn(false);
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.content}>
                <Text style={styles.title}>Laurio</Text>
                <Text style={styles.subtitle}>Professional Roleplay Simulator</Text>

                <View style={styles.form}>
                    <Text style={styles.label}>User ID (Dev Mode)</Text>
                    <TextInput
                        style={styles.input}
                        value={userId}
                        onChangeText={setUserId}
                        placeholder="Enter user ID"
                        autoCapitalize="none"
                    />

                    <TouchableOpacity
                        style={styles.button}
                        onPress={handleSignIn}
                        disabled={isSigningIn}
                    >
                        {isSigningIn ? (
                            <ActivityIndicator color="white" />
                        ) : (
                            <Text style={styles.buttonText}>Start Simulation</Text>
                        )}
                    </TouchableOpacity>

                    <Text style={styles.hint}>
                        Use "user_001" for demo profile
                    </Text>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.background,
        justifyContent: 'center',
        padding: theme.spacing.lg,
    },
    content: {
        alignItems: 'center',
    },
    title: {
        fontSize: 40,
        fontWeight: 'bold',
        color: theme.colors.primary[600],
        marginBottom: theme.spacing.xs,
    },
    subtitle: {
        fontSize: 16,
        color: theme.colors.text.secondary,
        marginBottom: theme.spacing.xxl,
    },
    form: {
        width: '100%',
        maxWidth: 400,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: theme.colors.text.primary,
        marginBottom: theme.spacing.xs,
    },
    input: {
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.neutral[300],
        borderRadius: theme.borderRadius.md,
        padding: theme.spacing.md,
        fontSize: 16,
        marginBottom: theme.spacing.lg,
    },
    button: {
        backgroundColor: theme.colors.primary[500],
        padding: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
        alignItems: 'center',
        ...theme.shadows.sm,
    },
    buttonText: {
        color: 'white',
        fontSize: 16,
        fontWeight: '600',
    },
    hint: {
        marginTop: theme.spacing.md,
        textAlign: 'center',
        color: theme.colors.text.secondary,
        fontSize: 12,
    },
});
