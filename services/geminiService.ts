
import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { PlayerStats } from "../types";

/**
 * Generates an AI review of the player's performance using Gemini.
 */
export const getAIReview = async (stats: PlayerStats, playerName: string = "Player 1"): Promise<string> => {
  try {
    // Instantiate GoogleGenAI inside the function to ensure it uses the latest process.env.API_KEY
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    // Call generateContent with model name and contents directly.
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `The player ${playerName} just finished a session of CyberMotion Runner. 
      Stats: 
      Score: ${Math.round(stats.score)}
      Distance: ${stats.distance}m
      Actions: ${JSON.stringify(stats.actionsPerformed)}
      
      Provide a highly encouraging, futuristic, "Cyber-Coach" style review. 
      Mention specific actions they did well (e.g. if they jumped a lot, call them an 'Aerial Specialist').
      Keep it under 100 words. Return as plain text.`,
      config: {
        // Disabling thinking for lower latency in a game context
        thinkingConfig: { thinkingBudget: 0 }
      }
    });

    // Access the .text property directly on the GenerateContentResponse object
    return response.text || "Connection to Cyber-Coach failed. Great run though, Recruit!";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "The grid is offline, but your performance was legendary.";
  }
};
