import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Set up Gemini client safely
  const apiKey = process.env.GEMINI_API_KEY;
  let aiClient: GoogleGenAI | null = null;
  if (apiKey && apiKey !== "MY_GEMINI_API_KEY") {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }

  // API endpoint for quiz generation
  app.post("/api/generate_quiz", async (req, res) => {
    const { word, targetLang } = req.body;
    if (!word) {
      return res.status(400).json({ error: "Missing word parameter" });
    }

    const languageCode = targetLang || "ar";

    console.log(`Generating quiz for word: "${word}", targetLang: "${languageCode}"`);

    // Pre-computed high-quality mock data for demonstration
    const defaultMocks: Record<string, any> = {
      "diligent": {
        correctSentence: "She was a diligent student who spent hours studying every evening.",
        wrongSentence1: "He decided to diligent his coffee before going to work tomorrow.",
        wrongSentence2: "The diligent weather made us cancel our plans for the beach picnic.",
        meaning: languageCode === "ar" ? "مجتهد / دؤوب - يعمل بجد وعناية فائقة" : "diligent - hardworking and showing care",
        usageNote: languageCode === "ar" ? "تُستخدم هذه الصفة لوصف الأشخاص الذين يـبذلون جهداً متواصلاً في عملهم أو دراستهم." : "Used as an adjective to describe someone showing care and effort."
      },
      "ephemeral": {
        correctSentence: "The beauty of autumn leaves is ephemeral, lasting only a few short weeks.",
        wrongSentence1: "I need to purchase a new ephemeral table for the living room.",
        wrongSentence2: "She ephemeral climbed the mountain to see the gorgeous sunset.",
        meaning: languageCode === "ar" ? "زائل / عابر - يدوم لفترة قصيرة جداً" : "ephemeral - lasting a very short time",
        usageNote: languageCode === "ar" ? "تأتي لمناقشة الأشياء المؤقتة مثل المشاعر والمظاهر الطبيعية الخاطفة." : "Commonly used for fleeting, short-lived emotions or natural phenomena."
      },
      "ubiquitous": {
        correctSentence: "Smartphones are ubiquitous nowadays, as almost everyone owns one.",
        wrongSentence1: "He felt ubiquitous so he lied down on the comfortable bed.",
        wrongSentence2: "We had a ubiquitous meal with some light soup and delicious bread.",
        meaning: languageCode === "ar" ? "واسع الانتشار / كلي الوجود في كل مكان" : "ubiquitous - present everywhere",
        usageNote: languageCode === "ar" ? "تُستخدم لوصف شيء تراه في كل مكان أو يعم أرجاء الحياة اليومية." : "Used to describe things that are omnipresent and encountered everywhere."
      },
      "pristine": {
        correctSentence: "We hiked deep into the forest and found a pristine, untouched lake.",
        wrongSentence1: "She felt extremely pristine after running the long marathon in the heat.",
        wrongSentence2: "Can you please pristine the paper so I can write my assignment?",
        meaning: languageCode === "ar" ? "بكر / نقي - في حالته الطبيعية الأولى دون أي تغيير" : "pristine - in its original pure state",
        usageNote: languageCode === "ar" ? "غالباً ما تُستخدم لوصف الطبيعة الخلابة أو الأشياء النظيفة جداً وبحالتها الأصلية." : "Used to describe physical conditions of absolute cleanliness or untouched nature."
      },
      "adversity": {
        correctSentence: "She showed great resilience and courage of character when facing adversity.",
        wrongSentence1: "I would like some milk with my adversity tea, please.",
        wrongSentence2: "We went adversity down the slides and played with toys.",
        meaning: languageCode === "ar" ? "شدة / محنة - الصعوبات والظروف القاسية" : "adversity - difficulties or misfortune",
        usageNote: languageCode === "ar" ? "تُستخدم كاسم للتعبير عن الفترات الصعبة أو الضغوط المعيشية التي يواجهها الفرد." : "Used as a noun to describe a difficult situation or hardship."
      }
    };

    const lowercaseWord = word.toLowerCase().trim();

    try {
      if (aiClient) {
        const prompt = `Generate a high-quality English vocabulary quiz for the word: "${word}". The target learning language of the user is "${languageCode}". You must translate the definition/meaning and the usage hints into that target language. Returns correct sentences using this exact English vocabulary word. Ensure the word matches the target word spelling. Use the JSON format requested.`;

        const responseFlow = await aiClient.models.generateContent({
          model: "gemini-3.5-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                correctSentence: {
                  type: Type.STRING,
                  description: "A natural English sentence that uses the vocabulary word correctly and logically."
                },
                wrongSentence1: {
                  type: Type.STRING,
                  description: "An incorrect English sentence where the word is grammatically mismatching or contextually nonsensical."
                },
                wrongSentence2: {
                  type: Type.STRING,
                  description: "A different incorrect English sentence where the word is grammatically mismatching or contextually nonsensical."
                },
                meaning: {
                  type: Type.STRING,
                  description: `The clear translation/definition of the English vocabulary word's meaning, written in the target language (${languageCode}).`
                },
                usageNote: {
                  type: Type.STRING,
                  description: `A helpful grammatical tip or usage note explaining how to master the word, written in the target language (${languageCode}).`
                }
              },
              required: ["correctSentence", "wrongSentence1", "wrongSentence2", "meaning", "usageNote"]
            }
          }
        });

        const textOutput = responseFlow.text;
        if (textOutput) {
          const parsed = JSON.parse(textOutput);
          return res.json(parsed);
        }
      }

      // If we don't have Gemini API client or if generation failed:
      if (defaultMocks[lowercaseWord]) {
        return res.json(defaultMocks[lowercaseWord]);
      } else {
        // Generate a dynamic mock if not in default list
        return res.json({
          correctSentence: `We need to make sure we understand the correct usage of "${word}" in writing.`,
          wrongSentence1: `I will "${word}" my shoes before walking outside into the rain.`,
          wrongSentence2: `The fast yellow "${word}" barked loudly at the passing car.`,
          meaning: languageCode === "ar" ? `معنى الكلمة "${word}" وتفسيرها باللغة العربية.` : `Meaning/translation of the word "${word}" in target language (${languageCode}).`,
          usageNote: languageCode === "ar" ? `مثال على كيفية توظيف الكلمة "${word}" كأداة لغوية ممتازة.` : `Grammar tip about how to use "${word}" in English sentences.`
        });
      }
    } catch (err: any) {
      console.error("Gemini invocation error:", err);
      // Fallback
      if (defaultMocks[lowercaseWord]) {
        return res.json(defaultMocks[lowercaseWord]);
      } else {
        return res.json({
          correctSentence: `We need to make sure we understand the correct usage of "${word}" in writing.`,
          wrongSentence1: `I will "${word}" my shoes before walking outside into the rain.`,
          wrongSentence2: `The fast yellow "${word}" barked loudly at the passing car.`,
          meaning: languageCode === "ar" ? `معنى الكلمة "${word}" وتفسيرها باللغة العربية.` : `Meaning/translation of the word "${word}" in target language (${languageCode}).`,
          usageNote: languageCode === "ar" ? `ملاحظة هامة حول استخدام واشتقاق "${word}" في الجمل الإنجليزية.` : `Grammar tip about how to use "${word}" in English sentences.`
        });
      }
    }
  });

  // Serve Vite in development, static build in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
