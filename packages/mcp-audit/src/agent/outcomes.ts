import type { ModelMessage } from 'ai';
import { PATCH_TOOL } from './qaAgent';

export type PatchStatus = 'APPLIED' | 'REJECTED_BY_TOOL' | 'DENIED_BY_DEVELOPER';

export interface PatchOutcome {
  toolCallId: string;
  status: PatchStatus;
  detail: string;
}

// The REAL outcome of every patch call, read from the tool messages the SDK produced.
// Approved calls execute at the start of the next generate() call, so their results are in
// responseMessages, not in steps[].toolResults. Never trust the agent's own summary (EX2 F-16).
export function patchOutcomes(messages: ModelMessage[]): PatchOutcome[] {
  const outcomes: PatchOutcome[] = [];
  for (const message of messages) {
    if (message.role !== 'tool') continue;
    for (const part of message.content) {
      if (part.type !== 'tool-result' || part.toolName !== PATCH_TOOL) continue;
      const { output } = part;
      if (output.type === 'execution-denied') {
        outcomes.push({ toolCallId: part.toolCallId, status: 'DENIED_BY_DEVELOPER', detail: output.reason ?? '' });
      } else if (output.type === 'error-text' || output.type === 'error-json') {
        outcomes.push({ toolCallId: part.toolCallId, status: 'REJECTED_BY_TOOL', detail: JSON.stringify(output.value) });
      } else {
        outcomes.push({ toolCallId: part.toolCallId, status: 'APPLIED', detail: '' });
      }
    }
  }
  return outcomes;
}