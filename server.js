// server.js
// IELTS Mentor AI — backend server.
// Serves the static frontend (index.html, style.css, app.js) and exposes
// the /analyze endpoint, which sends essays to Google Gemini and
// returns structured IELTS examiner feedback as JSON.
import cors from "cors";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(cors());
app.use(express.json({ limit: "2mb" }));

// Serve the three static frontend files directly (per project spec, no
// bundler, no extra pages — just these three assets).
app.use(express.static(__dirname));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// --- Gemini setup -----------------------------------------------------
// The API key is read from the environment and never sent to the client.
const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim();

if (!GEMINI_API_KEY) {
  console.error("❌ GEMINI_API_KEY not found.");
}

const ai = GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: GEMINI_API_KEY,
    })
  : null;

const GEMINI_MODEL = "gemini-2.5-flash";

// The exact JSON contract the frontend expects back from the analyzer.
const RESPONSE_SCHEMA_DESCRIPTION = `
Return ONLY a single valid JSON object (no markdown fences, no commentary) with this exact shape:

{
  "overallBand": number,
  "taskResponse": number,
  "coherenceCohesion": number,
  "lexicalResource": number,
  "grammaticalRangeAccuracy": number,
  "grammarMistakes": [ { "original": string, "issue": string } ],
  "grammarCorrections": [ { "original": string, "corrected": string } ],
  "vocabularySuggestions": [ { "word": string, "suggestion": string } ],
  "repeatedWords": [ string ],
  "linkingWords": [ string ],
  "sentenceImprovements": [ { "original": string, "improved": string } ],
  "paragraphFeedback": [ { "paragraph": string, "feedback": string } ],
  "strengths": [ string ],
  "weaknesses": [ string ],
  "bandImprovementTips": [ string ],
  "introductionFeedback": string,
  "conclusionFeedback": string,
  "band9Introduction": string,
  "band9Conclusion": string,
  "advancedSentences": [ string ],
  "missingIdeas": [ string ]
}

All band scores must be numbers between 1 and 9 in increments of 0.5.
Every array must be present, even if empty ([]).
Do not include any text outside the JSON object.
`;

function buildPrompt({ taskType, essayType, prompt, essay }) {
  return `You are an official, highly experienced IELTS Writing examiner. Grade the following ${taskType === "task1" ? "IELTS Writing Task 1" : `IELTS Writing Task 2 (${essayType || "general"}) essay`} strictly using the official IELTS band descriptors (Task Response/Achievement, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy).

${prompt ? `Essay question/prompt given to the student:\n"""${prompt}"""\n` : ""}
Student's essay:
"""
${essay}
"""

${RESPONSE_SCHEMA_DESCRIPTION}`;
}

// NOTE: this route is intentionally NOT under "/api" — that path prefix is
// already claimed by the separate "API Server" artifact in this workspace,
// which would otherwise intercept these requests before they reach us.
app.post("/analyze", async (req, res) => {
  try {
    if (!ai) {
      return res.status(500).json({
        error:
          "The AI analyzer is not configured on the server. Please set GEMINI_API_KEY.",
      });
    }

    const { taskType, essayType, prompt, essay } = req.body || {};

    if (!essay || typeof essay !== "string" || essay.trim().length < 20) {
      return res.status(400).json({
        error: "Please provide an essay of at least 20 characters to analyze.",
      });
    }

    if (taskType !== "task1" && taskType !== "task2") {
      return res.status(400).json({
        error: "taskType must be either 'task1' or 'task2'.",
      });
    }

    const contents = buildPrompt({ taskType, essayType, prompt, essay });

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents,
      config: {
        responseMimeType: "application/json",
        maxOutputTokens: 8192,
      },
    });

    const text = response.text;

    if (!text) {
      return res.status(502).json({
        error: "The AI service returned an empty response. Please try again.",
      });
    }

    let feedback;
    try {
      feedback = JSON.parse(text);
    } catch (parseErr) {
      console.error("Failed to parse Gemini response as JSON:", parseErr);
      return res.status(502).json({
        error: "The AI service returned an unexpected response format.",
      });
    }

    return res.json(feedback);
  } catch (err) {
    console.error("Error in /analyze:", err);
    return res.status(500).json({
      error: "Something went wrong while analyzing your essay. Please try again.",
    });
  }
});

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`🚀 Server running at http://localhost:${port}`);
});