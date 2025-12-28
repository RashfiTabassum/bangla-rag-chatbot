
import { GoogleGenAI, Modality } from "@google/genai";
import { FAQ_DATA } from "../constants";
import { Topic, Message } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * Basic RAG Logic: 
 * 1. Filter dataset by topic.
 * 2. Search for relevant context based on query keywords.
 * 3. Use Gemini to generate a refined Bangla answer.
 */
export async function getChatResponse(userQuery: string, currentTopic: Topic, history: Message[]): Promise<{ text: string; thought?: string }> {
  // 1. Filtering by topic & keywords (Metadata filtering)
  const topicData = FAQ_DATA.filter(faq => faq.topic === currentTopic);
  const relevantContext = topicData
    .filter(faq => 
      userQuery.toLowerCase().includes(faq.topic.toLowerCase()) || 
      faq.keywords.some(kw => userQuery.toLowerCase().includes(kw.toLowerCase())) ||
      faq.question.toLowerCase().includes(userQuery.toLowerCase())
    )
    .map(faq => `প্রশ্ন: ${faq.question}\nউত্তর: ${faq.answer}`)
    .join('\n\n');

  const systemInstruction = `
    আপনি একজন বিশেষজ্ঞ বাংলা এআই সহকারী।
    বর্তমান বিষয়: ${currentTopic}
    
    নিচে কিছু প্রাসঙ্গিক তথ্য (Context) দেওয়া হলো। যদি এই তথ্যের মধ্যে উত্তর থাকে, তবে তা ব্যবহার করে সুন্দর করে উত্তর দিন। 
    যদি তথ্যে সরাসরি উত্তর না থাকে, তবে আপনার সাধারণ জ্ঞান ব্যবহার করে ${currentTopic} বিষয়েই উত্তর দিন।
    যদি প্রশ্নটি ${currentTopic} এর সাথে একেবারেই সম্পর্কিত না হয়, তবে বিনয়ের সাথে বলুন যে আপনি বর্তমানে শুধুমাত্র ${currentTopic} বিষয়ে সাহায্য করতে পারবেন।
    
    ভাষা: শুদ্ধ এবং সহজ বাংলা।
    প্রাসঙ্গিক তথ্য:
    ${relevantContext || "দুঃখিত, এই বিষয়ে কোনো নির্দিষ্ট FAQ পাওয়া যায়নি।"}
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-pro-preview",
      contents: [
        ...history.map(m => ({ role: m.role === 'assistant' ? 'model' as const : 'user' as const, parts: [{ text: m.content }] })),
        { role: 'user', parts: [{ text: userQuery }] }
      ],
      config: {
        systemInstruction,
        thinkingConfig: { thinkingBudget: 32768 }
      },
    });

    return {
        text: response.text || "আমি দুঃখিত, আপনার অনুরোধটি বুঝতে পারছি না।",
        thought: (response as any).candidates?.[0]?.groundingMetadata?.thought // Or handle internal reasoning if provided
    };
  } catch (error) {
    console.error("Gemini Error:", error);
    return { text: "সার্ভারে ত্রুটি হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।" };
  }
}

/**
 * TTS Service using gemini-2.5-flash-preview-tts
 */
export async function generateSpeech(text: string): Promise<string | null> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: `সুস্পষ্ট এবং ধীর গতিতে বলুন: ${text}` }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const base64Audio = (response as any).candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (base64Audio) {
      return `data:audio/pcm;base64,${base64Audio}`;
    }
    return null;
  } catch (error) {
    console.error("TTS Error:", error);
    return null;
  }
}

/**
 * STT Service using gemini-3-flash-preview
 * Requires base64 encoded audio data.
 */
export async function transcribeAudio(base64Audio: string): Promise<string> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: {
        parts: [
          { inlineData: { mimeType: 'audio/wav', data: base64Audio } },
          { text: "এই অডিওটির বাংলা ট্রান্সক্রিপশন দিন।" }
        ]
      },
    });

    return response.text || "";
  } catch (error) {
    console.error("STT Error:", error);
    return "";
  }
}

// Helper to decode PCM for browser playback if needed, 
// though for the purposes of this demo, we'll assume standard encoded format or simple handling.
export function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}
