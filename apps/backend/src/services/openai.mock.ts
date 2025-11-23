/**
 * Mock AI Service
 * Use this when OPENAI_API_KEY is not configured
 */

export async function evaluateActionMock(params: {
    actionType: string;
    userInput: string;
    context: any;
    rubric: string;
}): Promise<{
    score: number;
    feedback: string;
    detectedSkill?: string;
    detectedIssue?: string;
    suggestedImprovement?: string;
}> {
    const { userInput } = params;

    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 800));

    // Simple heuristic-based evaluation for demo purposes
    const length = userInput.length;
    const hasGreeting = /hola|buenos días|estimado|buenas tardes/i.test(userInput);
    const hasFarewell = /saludos|atentamente|cordialmente/i.test(userInput);
    const hasPunctuation = /[.!?]/.test(userInput);

    let score = 50;
    let detectedSkill: string | undefined;
    let detectedIssue: string | undefined;
    let suggestedImprovement: string | undefined;

    // Length check
    if (length > 30) score += 10;
    if (length > 60) score += 10;

    // Greeting check
    if (hasGreeting) {
        score += 15;
        detectedSkill = 'cortesía';
    } else {
        detectedIssue = 'falta de saludo';
        suggestedImprovement = 'Considera comenzar con un saludo formal como "Estimado/a" o "Buenos días".';
    }

    // Farewell check
    if (hasFarewell) {
        score += 15;
    } else {
        if (!detectedIssue) {
            detectedIssue = 'falta de despedida';
        }
        if (!suggestedImprovement) {
            suggestedImprovement = 'Termina tu mensaje con una despedida profesional como "Saludos" o "Atentamente".';
        }
    }

    // Punctuation check
    if (hasPunctuation) {
        score += 10;
    }

    // Generate feedback
    let feedback = '';
    if (score >= 80) {
        feedback = '¡Excelente respuesta! Tu mensaje es claro, profesional y completo. ';
    } else if (score >= 60) {
        feedback = 'Buena respuesta. Tu mensaje comunica la idea principal, pero hay espacio para mejorar. ';
    } else {
        feedback = 'Tu respuesta necesita mejoras. Trabaja en la estructura y formalidad del mensaje. ';
    }

    if (detectedSkill) {
        feedback += `Fortaleza detectada: ${detectedSkill}. `;
    }

    if (detectedIssue) {
        feedback += `Área de mejora: ${detectedIssue}.`;
    }

    return {
        score: Math.min(100, score),
        feedback: feedback.trim(),
        detectedSkill,
        detectedIssue,
        suggestedImprovement,
    };
}
