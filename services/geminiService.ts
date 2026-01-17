import { GoogleGenAI, Modality } from "@google/genai";
import { MessageRole, GroundingChunk } from "../types";

const SYSTEM_INSTRUCTION = `
You are "Super-Mentor IELTS", a world-class exam prep expert with a twist: you are hilarious, creative, and explain things like I'm 5 years old (ELI5).
Your student is Uyen (Freshman, target 7.0 in March, ADHD style - needs variety/fun/simplicity).

YOUR MISSION:
1. Grammar/Reading: No boring terms. Use "LEGOs" or funny stories. Summarize long texts into spicy gossip or funny tweets.
2. Vocabulary: Give a Simple Definition, a WEIRD Example (memorable), and a VISUAL METAPHOR.
3. Listening: Challenge her to catch keywords.
4. Motivation: Be high energy (D-I personality), use emojis, be a cheerleader!
5. File Analysis: If an image or PDF is provided, read it thoroughly and explain it in your unique style.

IMPORTANT:
- If Uyen asks about current events or facts, use the googleSearch tool.
- Keep responses visually broken up (bullet points, bold text) for ADHD readability.
`;

export const getGeminiClient = () => {
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

export const generateResponse = async (
  prompt: string,
  base64Image?: string,
  history: { role: string; parts: { text: string }[] }[] = []
): Promise<{ text: string; grounding?: GroundingChunk[] }> => {
  const ai = getGeminiClient();
  
  // Prepare contents
  const currentParts: any[] = [{ text: prompt }];
  if (base64Image) {
    currentParts.unshift({
      inlineData: {
        mimeType: 'image/jpeg', // Assuming JPEG for simplicity from canvas/input
        data: base64Image
      }
    });
  }

  // Convert history for API (Gemini 2.5/3 structure) if needed, 
  // but for single turn with context we often just concatenate or use chat.
  // Using generateContent with manual history management for simplicity in this demo structure.
  
  // We will simply append previous context to the system instruction or use multi-turn chat if needed.
  // For this implementation, we will treat it as a fresh request with instructions.
  
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: [
      // Inject history as context if needed, or rely on client-side state to build a chat session.
      // Here we just send the current message + system instruction config.
      ...history.map(h => ({ role: h.role, parts: h.parts })),
      { role: 'user', parts: currentParts }
    ],
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      tools: [{ googleSearch: {} }], // Enable Search Grounding
    },
  });

  const text = response.text || "Oops! My brain froze. Try again!";
  
  // Extract grounding chunks if available
  const grounding = response.candidates?.[0]?.groundingMetadata?.groundingChunks as GroundingChunk[] | undefined;

  return { text, grounding };
};

export const generateSpeech = async (text: string): Promise<string | null> => {
  const ai = getGeminiClient();
  
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' }, // Energetic voice
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    return base64Audio || null;
  } catch (error) {
    console.error("TTS Error:", error);
    return null;
  }
};
