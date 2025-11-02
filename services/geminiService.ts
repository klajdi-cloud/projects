
import { GoogleGenAI, Modality } from "@google/genai";

const API_KEY = process.env.API_KEY;
if (!API_KEY) {
  throw new Error("API_KEY environment variable is not set");
}
const ai = new GoogleGenAI({ apiKey: API_KEY });

export async function editImage(prompt: string, imageBase64: string, mimeType: string): Promise<string> {
  const model = 'gemini-2.5-flash-image';
  
  try {
    const response = await ai.models.generateContent({
      model: model,
      contents: [{ // The content object must be wrapped in an array for multimodal requests.
        parts: [
          {
            inlineData: {
              data: imageBase64,
              mimeType: mimeType,
            },
          },
          {
            text: prompt,
          },
        ],
      }],
      config: {
        responseModalities: [Modality.IMAGE],
      },
    });

    if (!response.candidates || response.candidates.length === 0) {
      const blockReason = response.promptFeedback?.blockReason;
      if (blockReason) {
        throw new Error(`Request was blocked due to ${blockReason}. Please adjust your prompt.`);
      }
      throw new Error("The AI returned an empty response.");
    }

    for (const part of response.candidates[0].content?.parts || []) {
      if (part.inlineData) {
        return part.inlineData.data;
      }
    }
    
    const textResponse = response.text;
    if (textResponse) {
        throw new Error(`The AI returned a text message instead of an image: "${textResponse}"`);
    }

    throw new Error("No image data found in the response. The generation may have failed silently.");
  } catch (error) {
    console.error(`Error calling Gemini API for image editing:`, error);
    if (error instanceof Error) {
        throw error;
    }
    throw new Error('The AI failed to generate an image. Please check your prompt or try again.');
  }
}

export async function generateSpeech(text: string): Promise<string> {
  const model = 'gemini-2.5-flash-preview-tts';
  
  try {
    const response = await ai.models.generateContent({
        model: model,
        contents: [{ parts: [{ text: `Say clearly: ${text}` }] }],
        config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
                voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Kore' },
                },
            },
        },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
        throw new Error('No audio data received from API.');
    }
    return base64Audio;
  } catch (error) {
    console.error(`Error calling Gemini API for TTS:`, error);
    throw new Error('Failed to generate speech. Please try again.');
  }
}