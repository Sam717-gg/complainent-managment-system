import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function analyzeComplaint(description: string) {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Analyze the following complaint and suggest a category and priority level.
    Complaint: "${description}"`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            description: "One of: Technical, Billing, Service, Product, Other",
          },
          priority: {
            type: Type.STRING,
            description: "One of: Low, Medium, High, Urgent",
          },
          summary: {
            type: Type.STRING,
            description: "A brief 1-sentence summary of the issue.",
          }
        },
        required: ["category", "priority", "summary"],
      },
    },
  });

  try {
    return JSON.parse(response.text || "{}");
  } catch (e) {
    return { category: "Other", priority: "Medium", summary: "No summary available." };
  }
}

export async function draftResponse(complaintTitle: string, complaintDesc: string, history: any[]) {
  const chatHistory = history.map(m => `${m.sender}: ${m.content}`).join("\n");
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `You are a professional customer support agent. Draft a helpful response to the following complaint.
    Title: ${complaintTitle}
    Description: ${complaintDesc}
    
    Conversation History:
    ${chatHistory}
    
    Draft a response that is empathetic and professional.`,
  });

  return response.text;
}

export async function suggestSolution(title: string, description: string) {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `You are an expert problem solver. Provide an ultra-brief, actionable solution for the following complaint.
    Title: ${title}
    Description: ${description}
    
    Keep the solution extremely concise (maximum 15 words). Focus on the immediate next step.`,
  });

  return response.text;
}
