import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

export interface ClauseFlag {
  clause: string;
  severity: "red" | "yellow" | "green";
  explanation: string;
  suggestion: string;
}

export interface AnalysisResult {
  summary: string;
  overallRisk: "high" | "medium" | "low";
  flags: ClauseFlag[];
  contractType: string;
  stateNotes: string;
}

export async function analyzeContract(
  text: string,
  state?: string
): Promise<AnalysisResult> {
  const stateContext = state
    ? `The user is in ${state}. Flag any clauses that may violate ${state} state law (tenant protection, consumer rights, labor law, etc).`
    : "No state specified — give general US guidance.";

  const response = await client.messages.create({
    model: "claude-sonnet-4-5-20250514",
    max_tokens: 4096,
    messages: [
      {
        role: "user",
        content: `You are a contract analysis tool that helps consumers understand if they're getting ripped off. Analyze this contract and return a JSON response.

${stateContext}

Identify:
1. Auto-renewal traps
2. One-sided termination clauses
3. Hidden fees or charges
4. Liability waivers that strip rights
5. Non-compete overreach
6. Security deposit violations
7. Forced arbitration clauses
8. Late fee structures that may exceed legal limits
9. Any other predatory or unusual clauses
10. Clauses that heavily favor one party

For each flagged clause, rate severity:
- RED: Predatory, potentially illegal, or seriously disadvantageous
- YELLOW: Unusual, one-sided, or worth negotiating
- GREEN: Standard/fair clause worth noting

Return ONLY valid JSON in this exact format:
{
  "summary": "2-3 sentence plain English summary of the contract",
  "overallRisk": "high" | "medium" | "low",
  "contractType": "lease" | "employment" | "service" | "purchase" | "other",
  "stateNotes": "any state-specific legal notes",
  "flags": [
    {
      "clause": "the exact or paraphrased clause text",
      "severity": "red" | "yellow" | "green",
      "explanation": "plain English explanation of why this matters",
      "suggestion": "what to do about it — negotiate, remove, or accept"
    }
  ]
}

CONTRACT TEXT:
${text}`,
      },
    ],
  });

  const content = response.content[0];
  if (content.type !== "text") throw new Error("Unexpected response type");

  const jsonMatch = content.text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("Failed to parse analysis response");

  return JSON.parse(jsonMatch[0]) as AnalysisResult;
}
