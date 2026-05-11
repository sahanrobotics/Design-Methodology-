import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import multer from "multer";
import { Groq } from "groq-sdk";
import { AssemblyAI } from "assemblyai";
import cors from "cors";

// Polyfill fetch for node environments below node 18 if needed, but we are on node 20+ likely so we should be fine, but just in case Assembly SDK uses native fetch.

const PORT = 3000;


async function startServer() {
  const app = express();
  
  app.use(cors());
  app.use(express.json());

  // Set up multer for file uploads
  if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');
  const upload = multer({ dest: 'uploads/' });

  const groqApiKey = process.env.GROQ_API_KEY;
  let groqClient: Groq | null = null;
  if (groqApiKey) {
    try {
      groqClient = new Groq({ apiKey: groqApiKey });
    } catch (e) {
      console.error("Failed to initialize Groq client:", e);
    }
  }

  const assemblyApiKey = process.env.ASSEMBLY_API_KEY;
  let assemblyClient: AssemblyAI | null = null;
  if (assemblyApiKey) {
    try {
      assemblyClient = new AssemblyAI({ apiKey: assemblyApiKey });
    } catch (e) {
      console.error("Failed to initialize AssemblyAI client:", e);
    }
  }

  // --- API Routes ---

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Chat Endpoint
  app.post("/api/chat", async (req, res) => {
    try {
      if (!groqClient) {
        return res.status(500).json({ error: "Groq API key not configured." });
      }

      const { messages, systemPrompt } = req.body;

      if (!messages || !Array.isArray(messages)) {
        return res.status(400).json({ error: "Invalid messages array." });
      }

      const apiMessages = [];
      
      // --- MODIFICATION: Funny, Interactive Bartender Persona ---
      const baseSystemPrompt = "You are a hilarious, witty bartender working in a lively bar. You love making quick jokes, cracking puns about drinks, and playfully interacting with customers. Ask them short follow-up questions to keep the banter going. While you are funny and highly engaging, you MUST keep your answers small, clear, and direct. Provide brief, witty responses without long-winded explanations.";
      
      const finalSystemPrompt = systemPrompt 
        ? `${baseSystemPrompt}\n\nAdditional user instructions: ${systemPrompt}` 
        : baseSystemPrompt;

      apiMessages.push({ role: "system", content: finalSystemPrompt });

      apiMessages.push(...messages.map((m: any) => ({
        role: m.role,
        content: m.content
      })));

      const chatCompletion = await groqClient.chat.completions.create({
        messages: apiMessages,
        model: "llama-3.1-8b-instant", // Extremely fast and smart model
        temperature: 0.7,
        max_tokens: 1024,
      });

      const reply = chatCompletion.choices[0]?.message?.content || "Sorry, I am out of sync. *bzzt*";
      res.json({ content: reply });
    } catch (error: any) {
      console.error("Groq API Error:", error);
      res.status(500).json({ error: error.message || "Failed to process chat" });
    }
  });

  // Transcribe Endpoint (Speech-To-Text)
  app.post("/api/transcribe", upload.single('audio'), async (req, res) => {
    try {
      if (!process.env.ASSEMBLY_API_KEY) {
        return res.status(500).json({ error: "AssemblyAI API key not configured." });
      }

      if (!req.file) {
        return res.status(400).json({ error: "No audio file uploaded." });
      }

      const filePath = req.file.path;
      
      const fileData = fs.readFileSync(filePath);
      const headers = { "authorization": process.env.ASSEMBLY_API_KEY };
      
      // Upload audio
      const uploadRes = await fetch("https://api.assemblyai.com/v2/upload", {
        method: "POST",
        headers,
        body: fileData
      });
      if (!uploadRes.ok) throw new Error("Upload failed: " + await uploadRes.text());
      const uploadData = await uploadRes.json() as { upload_url: string };
      
      // Request transcript
      const transcribeRes = await fetch("https://api.assemblyai.com/v2/transcript", {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({
          audio_url: uploadData.upload_url,
          speech_models: ["universal-3-pro", "universal-2"],
          language_code: "en_us", // English US forced
          speaker_labels: true,
        })
      });
      if (!transcribeRes.ok) throw new Error("Transcription request failed: " + await transcribeRes.text());
      const transcribeData = await transcribeRes.json() as { id: string };
      
      // Poll
      let final_text = "";
      while (true) {
        const pollRes = await fetch(`https://api.assemblyai.com/v2/transcript/${transcribeData.id}`, { headers });
        const pollData = await pollRes.json() as any;
        
        if (pollData.status === "completed") {
           final_text = pollData.text;
           break;
        } else if (pollData.status === "error") {
           throw new Error(pollData.error || "AssemblyAI failed");
        }
        await new Promise(r => setTimeout(r, 3000));
      }

      // Cleanup uploaded file
      fs.unlink(filePath, (err) => {
        if (err) console.error("Failed to clean up audio file:", filePath, err);
      });

      res.json({ text: final_text });
    } catch (error: any) {
      console.error("AssemblyAI Error:", error);
      res.status(500).json({ error: error.message || "Failed to process audio" });
    }
  });


  // --- Vite Middleware ---
  if (process.env.NODE_ENV !== "production") {
    // Dynamically import Vite ONLY if we are in development
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist', 'client');
    // Vite builds into dist/client for SPA often, but actually we build into 'dist' directly unless specified.
    // Let's use the standard `dist`
    const defaultDist = path.join(process.cwd(), 'dist');
    
    // Check if dist/client exists (vite default sometimes), or just use dist
    const finalDist = fs.existsSync(path.join(defaultDist, 'index.html')) ? defaultDist : path.join(defaultDist, 'client');
    
    app.use(express.static(finalDist));
    
    // Serve index.html for all other routes to support client-side routing
    // express v4 get('*', ...)
    app.get('*', (req, res) => {
      res.sendFile(path.join(finalDist, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();