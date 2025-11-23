import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '@laurio/shared/src/theme';
import { api } from '@/lib/api';
import type { Mission, UserMission } from '@laurio/shared';

interface Props {
    mission: Mission;
    userMission: UserMission;
    onComplete: (score: number) => void;
}

export default function EmailReplyMission({ mission, userMission, onComplete }: Props) {
    const [replyBody, setReplyBody] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [feedback, setFeedback] = useState<any>(null);

    // Get initial email from config
    const initialEmail = mission.config.initial_state.mail?.[0] || {
        id: 'default',
        from: 'system',
        subject: 'No Subject',
        body: 'No content'
    };

    const handleSubmit = async () => {
        if (!replyBody.trim()) return;

        setIsSubmitting(true);
        try {
            // 1. Evaluate with AI
            const evalRes = await api.post('/ai/evaluate', {
                actionType: 'email_reply',
                userInput: replyBody,
                context: {
                    originalEmail: initialEmail,
                    missionId: mission.id,
                },
                rubric: mission.config.steps[0].rubric,
                missionId: mission.id,
                userId: userMission.user_id,
            });

            const evaluation = evalRes.data;
            setFeedback(evaluation);

            // 2. Submit step to backend
            await api.patch(`/missions/${userMission.id}/submit`, {
                userInput: replyBody,
                score: evaluation.score,
            });

        } catch (error) {
            console.error('Submission failed', error);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Email Client</Text>
            </View>

            <ScrollView style={styles.content}>
                {/* Incoming Email */}
                <View style={styles.emailCard}>
                    <View style={styles.emailHeader}>
                        <Text style={styles.emailFrom}>From: {initialEmail.from}</Text>
                        <Text style={styles.emailSubject}>{initialEmail.subject}</Text>
                    </View>
                    <View style={styles.divider} />
                    <Text style={styles.emailBody}>{initialEmail.body}</Text>
                </View>

                {/* Reply Area */}
                <View style={styles.replyContainer}>
                    <Text style={styles.label}>Your Reply:</Text>
                    <TextInput
                        style={styles.input}
                        multiline
                        numberOfLines={10}
                        placeholder="Type your professional reply here..."
                        value={replyBody}
                        onChangeText={setReplyBody}
                        textAlignVertical="top"
                    />
                </View>
            </ScrollView>

            <View style={styles.footer}>
                <TouchableOpacity
                    style={[styles.submitButton, !replyBody.trim() && styles.disabledButton]}
                    onPress={handleSubmit}
                    disabled={isSubmitting || !replyBody.trim()}
                >
                    {isSubmitting ? (
                        <ActivityIndicator color="white" />
                    ) : (
                        <Text style={styles.submitButtonText}>Send Reply</Text>
                    )}
                </TouchableOpacity>
            </View>

            {/* Feedback Modal */}
            <Modal visible={!!feedback} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>
                            {feedback?.passed ? 'Mission Accomplished!' : 'Try Again'}
                        </Text>

                        <View style={styles.scoreContainer}>
                            <Text style={styles.scoreLabel}>Score</Text>
                            <Text style={[
                                styles.scoreValue,
                                { color: feedback?.passed ? theme.colors.success : theme.colors.warning }
                            ]}>
                                {feedback?.score}/100
                            </Text>
                        </View>

                        <ScrollView style={styles.feedbackScroll}>
                            <Text style={styles.feedbackText}>{feedback?.feedback}</Text>

                            {feedback?.suggestedImprovement && (
                                <View style={styles.tipContainer}>
                                    <Text style={styles.tipLabel}>💡 Tip:</Text>
                                    <Text style={styles.tipText}>{feedback.suggestedImprovement}</Text>
                                </View>
                            )}
                        </ScrollView>

                        <TouchableOpacity
                            style={styles.modalButton}
                            onPress={() => {
                                setFeedback(null);
                                if (feedback?.passed) {
                                    onComplete(feedback.score);
                                }
                            }}
                        >
                            <Text style={styles.modalButtonText}>
                                {feedback?.passed ? 'Continue' : 'Edit Reply'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.neutral[100],
    },
    header: {
        padding: theme.spacing.md,
        backgroundColor: theme.colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.neutral[200],
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '600',
    },
    content: {
        flex: 1,
        padding: theme.spacing.md,
    },
    emailCard: {
        backgroundColor: theme.colors.surface,
        borderRadius: theme.borderRadius.md,
        padding: theme.spacing.md,
        marginBottom: theme.spacing.lg,
        ...theme.shadows.sm,
    },
    emailHeader: {
        marginBottom: theme.spacing.sm,
    },
    emailFrom: {
        fontSize: 14,
        color: theme.colors.text.secondary,
        marginBottom: 4,
    },
    emailSubject: {
        fontSize: 16,
        fontWeight: 'bold',
        color: theme.colors.text.primary,
    },
    divider: {
        height: 1,
        backgroundColor: theme.colors.neutral[200],
        marginVertical: theme.spacing.sm,
    },
    emailBody: {
        fontSize: 16,
        lineHeight: 24,
        color: theme.colors.text.primary,
    },
    replyContainer: {
        flex: 1,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        marginBottom: theme.spacing.sm,
        color: theme.colors.text.secondary,
    },
    input: {
        backgroundColor: theme.colors.surface,
        borderRadius: theme.borderRadius.md,
        padding: theme.spacing.md,
        height: 200,
        fontSize: 16,
        borderWidth: 1,
        borderColor: theme.colors.neutral[300],
    },
    footer: {
        padding: theme.spacing.md,
        backgroundColor: theme.colors.surface,
        borderTopWidth: 1,
        borderTopColor: theme.colors.neutral[200],
    },
    submitButton: {
        backgroundColor: theme.colors.primary[500],
        padding: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
        alignItems: 'center',
    },
    disabledButton: {
        backgroundColor: theme.colors.neutral[400],
    },
    submitButtonText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: theme.spacing.lg,
    },
    modalContent: {
        backgroundColor: theme.colors.surface,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.xl,
        maxHeight: '80%',
    },
    modalTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        textAlign: 'center',
        marginBottom: theme.spacing.lg,
        color: theme.colors.text.primary,
    },
    scoreContainer: {
        alignItems: 'center',
        marginBottom: theme.spacing.lg,
    },
    scoreLabel: {
        fontSize: 14,
        color: theme.colors.text.secondary,
        textTransform: 'uppercase',
    },
    scoreValue: {
        fontSize: 48,
        fontWeight: 'bold',
    },
    feedbackScroll: {
        marginBottom: theme.spacing.lg,
    },
    feedbackText: {
        fontSize: 16,
        lineHeight: 24,
        color: theme.colors.text.primary,
        marginBottom: theme.spacing.md,
    },
    tipContainer: {
        backgroundColor: theme.colors.accent[50],
        padding: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
    },
    tipLabel: {
        fontWeight: 'bold',
        color: theme.colors.accent[700],
        marginBottom: 4,
    },
    tipText: {
        color: theme.colors.accent[900],
    },
    modalButton: {
        backgroundColor: theme.colors.primary[500],
        padding: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
        alignItems: 'center',
    },
    modalButtonText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
});
