import OpenAI from 'openai';

const apiKey = process.env.OPENAI_API_KEY!;

if (!apiKey) {
    throw new Error('Missing OpenAI API key');
}

export const openai = new OpenAI({
    apiKey,
});

export async function evaluateAction(params: {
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
    const { actionType, userInput, context, rubric } = params;

    const prompt = `
You are an AI evaluator for a professional roleplay simulation.

ACTION TYPE: ${actionType}
CONTEXT: ${JSON.stringify(context, null, 2)}
USER INPUT: "${userInput}"
RUBRIC: ${rubric}

Evaluate the user's response based on the rubric. Provide:
1. A score from 0-100
2. Constructive feedback
3. Detected skill (if any strong points)
4. Detected issue (if any problems)
5. Suggested improvement

Respond ONLY with valid JSON in this format:
{
  "score": 85,
  "feedback": "Your response is clear and professional...",
  "detectedSkill": "clarity",
  "detectedIssue": null,
  "suggestedImprovement": "Consider adding a specific time confirmation."
}
`;

    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
            {
                role: 'system',
                content: 'You are a professional communication evaluator. Always respond with valid JSON.',
            },
            {
                role: 'user',
                content: prompt,
            },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
    });

    const result = JSON.parse(response.choices[0].message.content || '{}');
    return result;
}
