import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import { extractText, getDocumentProxy } from "npm:unpdf@0.12.1";

// Standard CORS headers for cross-origin browser requests
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Response helper
function jsonResponse(data: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

// Memory-safe, chunked Uint8Array to Base64 conversion (avoids call-stack limits)
function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const len = bytes.byteLength;
  const chunkSize = 8192;
  for (let i = 0; i < len; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, len));
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(binary);
}

Deno.serve(async (req: Request) => {
  // 1. Handle CORS Preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed. Use POST." }, 405);
  }

  try {
    // 2. Authenticate Request via Supabase Auth Session Header
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse(
        { error: "Authentication required. Missing Authorization header." },
        401
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey =
      Deno.env.get("SUPABASE_ANON_KEY") ||
      Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY");

    if (!supabaseUrl || !supabaseAnonKey) {
      return jsonResponse(
        { error: "Server misconfiguration: Supabase environment variables missing." },
        500
      );
    }

    if (!geminiApiKey) {
      return jsonResponse(
        {
          error:
            "GEMINI_API_KEY secret is not configured in Supabase Edge Functions. Please configure it in your Supabase project settings or via `supabase secrets set GEMINI_API_KEY=...`.",
        },
        500
      );
    }

    const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();

    // Create user-scoped Supabase client that strictly preserves RLS
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false },
    });

    // Verify token validity and get authenticated user
    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser(jwt);

    if (userError || !user) {
      return jsonResponse(
        { error: "Unauthorized: Invalid or expired session." },
        401
      );
    }

    // 3. Parse and Validate Request Payload
    let body: any;
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON request payload." }, 400);
    }

    const { fileId, action = "summarize", question = "" } = body;

    if (!fileId) {
      return jsonResponse({ error: "Missing required parameter: fileId." }, 400);
    }

    if (action !== "summarize" && action !== "qa") {
      return jsonResponse(
        { error: 'Invalid action. Supported actions are "summarize" and "qa".' },
        400
      );
    }

    if (action === "qa" && (!question || !question.trim())) {
      return jsonResponse(
        { error: 'A non-empty "question" is required for the "qa" action.' },
        400
      );
    }

    // 4. Verify Document Ownership and Retrieve Metadata
    // The query is explicitly filtered by auth.uid() (user.id) and governed by RLS
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        String(fileId)
      );

    let docQuery = userClient
      .from("documents")
      .select("*")
      .eq("user_id", user.id);

    if (isUuid) {
      docQuery = docQuery.eq("id", fileId);
    } else {
      docQuery = docQuery.eq("storage_path", fileId);
    }

    const { data: doc, error: docError } = await docQuery.maybeSingle();

    if (docError || !doc) {
      return jsonResponse(
        { error: "Document not found or access denied." },
        404
      );
    }

    // 5. Detect and Validate Supported File Formats (PDF + Images)
    const rawFileName = doc.file_name || "";
    const lowerFileName = rawFileName.toLowerCase();
    const mimeType = (doc.mime_type || "").toLowerCase();
    const storagePath = doc.storage_path || doc.file_path || "";
    const lowerStoragePath = storagePath.toLowerCase();

    const isPdf =
      mimeType.includes("pdf") ||
      lowerFileName.endsWith(".pdf") ||
      lowerStoragePath.endsWith(".pdf");

    const isPng =
      mimeType.includes("png") ||
      lowerFileName.endsWith(".png") ||
      lowerStoragePath.endsWith(".png");

    const isJpg =
      mimeType.includes("jpeg") ||
      mimeType.includes("jpg") ||
      lowerFileName.endsWith(".jpg") ||
      lowerFileName.endsWith(".jpeg") ||
      lowerStoragePath.endsWith(".jpg") ||
      lowerStoragePath.endsWith(".jpeg");

    const isWebp =
      mimeType.includes("webp") ||
      lowerFileName.endsWith(".webp") ||
      lowerStoragePath.endsWith(".webp");

    const isImage = isPng || isJpg || isWebp;

    if (!isPdf && !isImage) {
      return jsonResponse(
        {
          error: `Unsupported file format for AI analysis. DocFlow AI supports PDF documents and images (PNG, JPG, JPEG, WebP). Received: "${doc.file_name || doc.mime_type}".`,
        },
        400
      );
    }

    // 6. Enforce File Size Limits (Maximum 25MB for Edge Processing)
    const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
    if (doc.file_size && doc.file_size > MAX_FILE_SIZE_BYTES) {
      return jsonResponse(
        {
          error: `File exceeds maximum allowed size of 25MB for AI analysis (${(
            doc.file_size /
            (1024 * 1024)
          ).toFixed(1)}MB).`,
        },
        413
      );
    }

    // 7. Securely Download Private File from 'documents' Storage Bucket
    const { data: fileBlob, error: downloadError } = await userClient.storage
      .from("documents")
      .download(storagePath);

    let binaryData = fileBlob;

    // Fallback to service role if storage policy requires it, strictly after user ownership was verified
    if (downloadError || !binaryData) {
      const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (serviceRoleKey) {
        const adminClient = createClient(supabaseUrl, serviceRoleKey);
        const { data: adminBlob } = await adminClient.storage
          .from("documents")
          .download(storagePath);
        binaryData = adminBlob;
      }
    }

    if (!binaryData) {
      return jsonResponse(
        {
          error: `Could not retrieve file from private storage: ${
            downloadError?.message || "File unavailable"
          }`,
        },
        404
      );
    }

    const arrayBuffer = await binaryData.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);

    // 8. Process Content Based on Format (Image vs PDF)
    const contentParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
    let visualModeUsed = false;
    let totalPages = 1;
    let boundedPageCount = 1;
    let prompt = "";
    let extractedText = "";

    if (isImage) {
      // --- IMAGE MULTIMODAL WORKFLOW ---
      visualModeUsed = true;
      const imageMimeType = isPng
        ? "image/png"
        : isWebp
        ? "image/webp"
        : "image/jpeg";

      const base64Image = uint8ArrayToBase64(uint8Array);

      // Attach visual image inlineData
      contentParts.push({
        inlineData: {
          mimeType: imageMimeType,
          data: base64Image,
        },
      });

      if (action === "summarize") {
        prompt = `You are DocFlow AI, an intelligent visual and multimodal document assistant.
Analyze the provided image ("${rawFileName}") thoroughly and produce a structured, professional summary.

Requirements:
- Visual Overview: 2-3 well-written paragraphs describing the main subject, scene, interface, diagram, or photograph shown.
- Key Details & Readable Text: Extract and list all readable text, labels, measurements, headings, chart data, UI components, or annotations visible in the image in clear bullet points.
- Context & Significance: Explain the likely purpose, domain, or message conveyed by this image.

Maintain a professional, objective tone. Base your analysis strictly on what is visible in the image.`;
      } else {
        prompt = `You are DocFlow AI, an intelligent visual assistant.
Answer the user's question accurately, concisely, and factually, based STRICTLY on the image provided ("${rawFileName}").

Rules:
- Ground your answer directly in the visible elements, text, labels, charts, or features of this image.
- If the question cannot be answered from what is visible in the image, explicitly state: "This information is not visible in the image."
- Refer to specific visual regions, labels, or text segments where relevant.

User Question: ${question.trim()}`;
      }

      contentParts.push({ text: prompt });
    } else {
      // --- PDF WORKFLOW ---
      // Attempt standard text extraction with unpdf
      let pdfProxy: any = null;
      try {
        pdfProxy = await getDocumentProxy(uint8Array);
      } catch (parseErr: any) {
        const errorMsg = (parseErr?.message || "").toLowerCase();
        if (
          errorMsg.includes("password") ||
          errorMsg.includes("encrypted") ||
          errorMsg.includes("security")
        ) {
          return jsonResponse(
            {
              error:
                "This PDF is password-protected or encrypted. Please remove password protection before analyzing.",
            },
            422
          );
        }
        return jsonResponse(
          {
            error: `Unable to open PDF structure: ${
              parseErr?.message || "Corrupted or invalid PDF format"
            }.`,
          },
          422
        );
      }

      totalPages = pdfProxy?.numPages || 1;
      boundedPageCount = totalPages;

      try {
        const extraction = await extractText(pdfProxy, { mergePages: true });
        extractedText = extraction.text || "";
      } catch {
        extractedText = "";
      }

      const trimmedText = extractedText.trim();
      const alphanumericCount = (trimmedText.match(/[a-zA-Z0-9]/g) || []).length;
      const isScannedOrNoText = alphanumericCount < 50;

      // Check if user is asking about visual elements (diagrams, charts, figures, tables, schematics, circuits, plots)
      const isVisualQuestion =
        action === "qa" &&
        /\b(diagram|chart|graph|figure|table|screenshot|image|photo|visual|picture|schematic|circuit|plot|curve|illustration|look like|draw)\b/i.test(
          question
        );

      // Maximum size for inline PDF transmission to avoid HTTP payload limits (~10MB)
      const MAX_INLINE_PDF_BYTES = 10 * 1024 * 1024;
      const canSendInlinePdf = arrayBuffer.byteLength <= MAX_INLINE_PDF_BYTES;

      // Trigger visual multimodal analysis when scanned, when asked about visual elements, or when summarizing small-to-medium PDFs
      const shouldUseVisualPdf =
        canSendInlinePdf &&
        (isScannedOrNoText ||
          isVisualQuestion ||
          (action === "summarize" && totalPages <= 8));

      if (shouldUseVisualPdf) {
        visualModeUsed = true;
        contentParts.push({
          inlineData: {
            mimeType: "application/pdf",
            data: uint8ArrayToBase64(uint8Array),
          },
        });
      }

      // If document is scanned and cannot be sent via inlineData
      if (isScannedOrNoText && !visualModeUsed) {
        return jsonResponse(
          {
            error:
              "This scanned PDF exceeds the 10MB limit for edge visual processing. Please provide a scanned document under 10MB or a text-based PDF.",
          },
          422
        );
      }

      // Smart sample extracted text if available and large
      const MAX_TEXT_CHARS = 24000;
      let contextText = trimmedText;
      let isTruncated = false;

      if (trimmedText.length > MAX_TEXT_CHARS) {
        const headChars = 18000;
        const tailChars = 6000;
        contextText = `${trimmedText.slice(0, headChars)}\n\n[... intermediate sections omitted for brevity ...]\n\n${trimmedText.slice(-tailChars)}`;
        isTruncated = true;
      }

      // Formulate PDF Prompts
      if (action === "summarize") {
        if (visualModeUsed) {
          prompt = `You are DocFlow AI, an intelligent enterprise document analyst with multimodal visual and text understanding.
Analyze both the visual pages and extracted text of "${rawFileName}" to produce a high-quality, comprehensive summary.

Requirements:
- Executive Summary: 2-3 well-written paragraphs summarizing the core objective, background, and essential findings.
- Key Highlights & Takeaways: 4-7 clear bulleted points capturing important metrics, decisions, dates, or results.
- Diagrams, Visuals & Schematics: Describe any notable figures, circuit diagrams, architecture diagrams, charts, or data tables visible in the pages and explain what they demonstrate.
${isTruncated ? "(Note: Extracted text context was sampled for processing).\n" : ""}
Document Title: "${rawFileName}"
Total Pages: ${totalPages}

Extracted Text Sample:
"""
${contextText || "[No embedded text layer: visually rendered pages provided above]"}
"""`;
        } else {
          prompt = `You are DocFlow AI, an intelligent enterprise document analyst.
Analyze the following document text and produce a high-quality, structured summary.

Requirements:
- Executive Summary: 2-3 well-written paragraphs summarizing the core objective, background, and essential findings.
- Key Highlights & Takeaways: 4-7 clear, bulleted points capturing important metrics, decisions, dates, or action items.
- Maintain an objective, professional tone. Do not fabricate information.
${isTruncated ? "\n(Note: The document text was truncated for processing)." : ""}

Document Title: "${rawFileName}"
Total Pages: ${totalPages}

Document Content:
"""
${contextText}
"""`;
        }
      } else {
        // action === "qa"
        if (visualModeUsed) {
          prompt = `You are DocFlow AI, an intelligent multimodal document assistant.
Answer the user's question accurately, concisely, and factually, based on BOTH the visual document pages and text provided for "${rawFileName}".

Rules:
- Ground your answer in the visual diagrams, figures, circuit schematics, charts, or tables, as well as the text.
- If the document does not contain the answer, explicitly state: "This information is not found in the document."
- Quote or reference specific figures, sections, or visual items where applicable.

Document Title: "${rawFileName}"
Total Pages: ${totalPages}

Extracted Text Context:
"""
${contextText || "[Scanned document: rely directly on visual pages]"}
"""

User Question: ${question.trim()}`;
        } else {
          prompt = `You are DocFlow AI, an intelligent document assistant.
Answer the user's question accurately, concisely, and factually, based STRICTLY on the document text provided below.

Rules:
- Ground your answer ONLY in the provided document content.
- If the document does not contain the answer, explicitly state: "This information is not found in the document."
- Quote or reference specific sections/figures from the text where applicable.

Document Title: "${rawFileName}"
Total Pages: ${totalPages}

Document Content:
"""
${contextText}
"""

User Question: ${question.trim()}`;
        }
      }

      contentParts.push({ text: prompt });
    }

    // 9. Call Google Gemini API with Timeout & Resilient Multimodal Model Fallback
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 65000); // 65s safety timeout

    const candidateModels = [
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
      "gemini-3.8-flash",
      "gemini-3.6-flash",
    ];

    let geminiResponse: Response | null = null;
    let selectedModel = candidateModels[0];
    let lastErrText = "";
    const modelAttempts: Array<{ model: string; status: number; text: string }> = [];

    const requestPayload = {
      contents: [
        {
          parts: contentParts,
        },
      ],
      generationConfig: {
        temperature: action === "qa" ? 0.2 : 0.3,
        maxOutputTokens: 2048,
      },
    };

    try {
      for (const model of candidateModels) {
        selectedModel = model;
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;

        const res = await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestPayload),
          signal: controller.signal,
        });

        if (res.ok) {
          geminiResponse = res;
          break;
        }

        lastErrText = await res.text();
        modelAttempts.push({ model, status: res.status, text: lastErrText });
        console.warn(`Gemini model ${model} failed with ${res.status}:`, lastErrText);

        if (res.status === 429 || res.status === 401 || res.status === 403) {
          geminiResponse = res;
          break;
        }
      }

      // If candidates failed, query available models via ListModels dynamically
      if (!geminiResponse || !geminiResponse.ok) {
        try {
          const listRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${geminiApiKey}`,
            { signal: controller.signal }
          );
          if (listRes.ok) {
            const listData = await listRes.json();
            const available = (listData.models || [])
              .filter((m: any) =>
                m.supportedGenerationMethods?.includes("generateContent")
              )
              .map((m: any) => m.name.replace(/^models\//, ""));

            console.log("ListModels available:", available);

            if (available.length > 0) {
              const fallbackModel =
                available.find(
                  (m: string) =>
                    m.includes("3.8-flash") ||
                    m.includes("3.5-flash") ||
                    m.includes("flash")
                ) || available[0];

              selectedModel = fallbackModel;
              const fallbackUrl = `https://generativelanguage.googleapis.com/v1beta/models/${fallbackModel}:generateContent?key=${geminiApiKey}`;

              const res = await fetch(fallbackUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(requestPayload),
                signal: controller.signal,
              });

              if (res.ok) {
                geminiResponse = res;
              } else {
                lastErrText = await res.text();
              }
            }
          }
        } catch (listErr) {
          console.warn("Could not query model list:", listErr);
        }
      }
    } catch (networkErr: any) {
      clearTimeout(timeoutId);
      if (networkErr.name === "AbortError") {
        return jsonResponse(
          {
            error:
              "AI analysis request timed out. The file may be too large or complex for the timeout limit.",
          },
          504
        );
      }
      return jsonResponse(
        { error: `Network error connecting to Gemini AI: ${networkErr.message}` },
        502
      );
    } finally {
      clearTimeout(timeoutId);
    }

    if (!geminiResponse || !geminiResponse.ok) {
      console.error("Gemini API Error with model", selectedModel, ":", lastErrText);

      if (geminiResponse && geminiResponse.status === 429) {
        return jsonResponse(
          {
            error:
              "Gemini AI rate limit reached. Please wait a few moments and try again.",
          },
          429
        );
      }

      if (
        geminiResponse &&
        (geminiResponse.status === 400 || geminiResponse.status === 403)
      ) {
        return jsonResponse(
          {
            error: `Gemini API authentication failed: ${lastErrText}. Please check GEMINI_API_KEY.`,
          },
          502
        );
      }

      return jsonResponse(
        {
          error: `Gemini AI service responded with error: ${lastErrText}`,
          modelAttempts,
        },
        502
      );
    }

    const geminiResult = await geminiResponse.json();
    const generatedText =
      geminiResult?.candidates?.[0]?.content?.parts?.[0]?.text || "";

    if (!generatedText) {
      return jsonResponse(
        { error: "No response text generated by Gemini model." },
        500
      );
    }

    // 10. Cache summary to documents table if action is summarize
    if (action === "summarize" && doc.id) {
      try {
        await userClient
          .from("documents")
          .update({ summary: generatedText })
          .eq("id", doc.id)
          .eq("user_id", user.id);
      } catch (cacheErr) {
        console.warn("Could not cache summary to database:", cacheErr);
      }
    }

    // 11. Return Success Response
    if (action === "summarize") {
      return jsonResponse({
        success: true,
        action: "summarize",
        fileId: doc.id || fileId,
        fileName: rawFileName,
        fileType: isImage ? "image" : "pdf",
        mediaType: isImage
          ? (isPng ? "image/png" : isWebp ? "image/webp" : "image/jpeg")
          : "application/pdf",
        totalPages: isPdf ? totalPages : 1,
        boundedPageCount: isPdf ? boundedPageCount : 1,
        visualAnalysisUsed: visualModeUsed,
        modelUsed: selectedModel,
        summary: generatedText,
      });
    }

    return jsonResponse({
      success: true,
      action: "qa",
      fileId: doc.id || fileId,
      fileName: rawFileName,
      fileType: isImage ? "image" : "pdf",
      mediaType: isImage
        ? (isPng ? "image/png" : isWebp ? "image/webp" : "image/jpeg")
        : "application/pdf",
      question: question.trim(),
      totalPages: isPdf ? totalPages : 1,
      boundedPageCount: isPdf ? boundedPageCount : 1,
      visualAnalysisUsed: visualModeUsed,
      modelUsed: selectedModel,
      answer: generatedText,
    });
  } catch (err: any) {
    console.error("Unexpected Edge Function Error:", err);
    return jsonResponse(
      {
        error: `Internal server error: ${
          err?.message || "Unknown error occurred"
        }`,
      },
      500
    );
  }
});
