import { auth } from "../config/firebase-config.js";
import { AI_API_URL } from "../common/constants.js";

const prepareMessages = (messages = []) => {
  if (!Array.isArray(messages)) return [];

  return [...messages]
    .filter(Boolean)
    .sort((a, b) => (a.createdOn || 0) - (b.createdOn || 0))
    .map((msg) => ({
      sender: msg.senderUsername || "Unknown",
      content: [
        msg.message || "",
        msg.gif ? "[GIF attachment]" : "",
        msg.image ? "[Image attachment]" : "",
      ]
        .filter(Boolean)
        .join(" "),
      createdOn: msg.createdOn || null,
    }))
    .filter((msg) => msg.content.trim() !== "");
};

const aiRequest = async (type, payload = {}) => {
  try {
    const user = auth.currentUser;

    if (!user) {
      throw new Error("You must be logged in to use AI.");
    }

    const token = await user.getIdToken();

    const response = await fetch(AI_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        type,
        ...payload,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "AI request failed.");
    }

    return data;
  } catch (error) {
    console.error(`AI ${type} error:`, error);
    throw error;
  }
};

export const generateSummary = async (messages) => {
  const data = await aiRequest("summary", {
    messages: prepareMessages(messages),
  });

  return data.result || data.summary || "";
};

export const generateReplies = async (messages) => {
  const data = await aiRequest("reply", {
    messages: prepareMessages(messages),
  });

  return data.result || data.suggestions || [];
};

export const rewriteMessage = async (text, style = "Friendly") => {
  const data = await aiRequest("rewrite", { text, style });

  return data.result || data.rewritten || "";
};
