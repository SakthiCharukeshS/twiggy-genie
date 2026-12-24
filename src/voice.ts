export type VoiceTranscript = { text:string; language:string; confidence?:number };

/** Browser adapter contract. The UI can provide SpeechRecognition or another provider. */
export function normalizeVoiceTranscript(transcript:VoiceTranscript) {
  return { text:transcript.text.trim(), language:transcript.language || "en-IN", confidence:transcript.confidence ?? 0 };
}
