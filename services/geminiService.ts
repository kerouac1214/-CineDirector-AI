
import { GoogleGenAI, Type, GenerateContentResponse } from "@google/genai";
import { WorkMode, Shot, AnalysisReport } from "../types";

const API_KEY = process.env.API_KEY || "";

export const getGeminiClient = () => {
  return new GoogleGenAI({ apiKey: API_KEY });
};

export const analyzeImage = async (base64Image: string): Promise<AnalysisReport> => {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: {
      parts: [
        { inlineData: { data: base64Image, mimeType: "image/jpeg" } },
        { text: "Analyze this cinematic still. Identify: 1. Aspect Ratio (e.g., 16:9, 2.39:1). 2. Visual style (lighting, color palette, camera lens feel). 3. Main character visual traits. 4. Lighting mood. Return in JSON format." }
      ]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          aspectRatio: { type: Type.STRING },
          visualStyle: { type: Type.STRING },
          characterDescription: { type: Type.STRING },
          lighting: { type: Type.STRING }
        },
        required: ["aspectRatio", "visualStyle", "characterDescription", "lighting"]
      }
    }
  });

  return JSON.parse(response.text || "{}");
};

export const generateScript = async (
  base64Image: string,
  analysis: AnalysisReport,
  mode: WorkMode,
  outline?: string
): Promise<Shot[]> => {
  const ai = getGeminiClient();
  const prompt = mode === WorkMode.A 
    ? "Act as a film director. Based on this image, infer 2 shots before it and 4 shots after it to create a logic-consistent sequence."
    : `Act as a film director. Using this image as a visual anchor (character and style), and this story outline: "${outline}", generate 6 key narrative shots.`;

  const response = await ai.models.generateContent({
    model: "gemini-3-pro-preview",
    contents: {
      parts: [
        { inlineData: { data: base64Image, mimeType: "image/jpeg" } },
        { text: `${prompt} For each of the 6 shots, provide: 1. Label (e.g. Shot -1, Shot 02). 2. Camera Angle (e.g. Close-up). 3. Narrative Description in Chinese. 4. Detailed Image Generation Prompt in English (must include character description, lighting, style matching the source, and suffix parameters --cref, --sref, --ar ${analysis.aspectRatio}). IMPORTANT: Do not include any negative prompts, negative constraints, or lists of forbidden items (e.g., 'no blur', 'no distortion'). Return as a JSON array of 6 objects.` }
      ]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.NUMBER },
            label: { type: Type.STRING },
            angle: { type: Type.STRING },
            description: { type: Type.STRING },
            prompt: { type: Type.STRING }
          },
          required: ["id", "label", "angle", "description", "prompt"]
        }
      }
    }
  });

  return JSON.parse(response.text || "[]");
};

export const renderShot = async (
  refImageBase64: string,
  shotPrompt: string,
  aspectRatio: string = "16:9"
): Promise<string> => {
  const ai = getGeminiClient();
  // Filter out Midjourney specific suffixes for Gemini image generation but use the essence
  const cleanPrompt = shotPrompt.replace(/--\w+ [\d.:/]+/g, '').trim();
  
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-image",
    contents: {
      parts: [
        { inlineData: { data: refImageBase64, mimeType: "image/jpeg" } },
        { text: `Create a cinematic movie still that perfectly matches the character and style of the attached reference image. Action: ${cleanPrompt}. Maintain strict consistency. Do not use or append any negative prompts.` }
      ]
    },
    config: {
      imageConfig: {
        aspectRatio: aspectRatio as any
      }
    }
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  throw new Error("Failed to generate image part");
};
