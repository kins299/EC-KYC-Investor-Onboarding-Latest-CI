import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { Resend } from 'resend';
import dotenv from 'dotenv';
import { GoogleGenAI } from "@google/genai";
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import fs from 'fs';

dotenv.config();

// Load Firebase Config for Admin SDK
let firebaseConfig: any = {};
try {
  const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  }
} catch (error) {
  console.error('Failed to load firebase-applet-config.json:', error);
}

// Lazy initialization of Firebase Admin
function ensureAdminInit() {
  if (getApps().length === 0) {
    try {
      initializeApp({
        projectId: firebaseConfig.projectId,
      });
      console.log('Firebase Admin initialized with Project ID:', firebaseConfig.projectId);
    } catch (error) {
      console.error('Firebase Admin failed to initialize:', error);
    }
  }
}

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

// Lazy initialization of Gemini to prevent crashes on startup if key is missing
let aiInstance: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiInstance) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY environment variable is required");
    }
    aiInstance = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiInstance;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API routes
  app.post("/api/notify-deal-created", async (req, res) => {
    const { founderName, startupName } = req.body;
    
    if (!resend) {
      console.warn("RESEND_API_KEY missing: deal creation notification logged instead.");
      return res.json({ success: true, message: 'Resend API key missing' });
    }

    try {
      await resend.emails.send({
        from: 'Enlighten Capital <notifications@resend.dev>',
        to: process.env.MANAGEMENT_EMAIL || 'kins299@gmail.com',
        subject: `New Round Created: ${startupName}`,
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h2 style="color: #4f46e5;">New Round Listing</h2>
            <p><strong>${founderName}</strong> has created a new funding round for <strong>${startupName}</strong>.</p>
            <p>Please review and approve the deal in the admin console.</p>
            <a href="${process.env.APP_URL || 'http://localhost:3000'}/admin" style="display: inline-block; padding: 10px 20px; background-color: #4f46e5; color: white; text-decoration: none; border-radius: 5px; font-weight: bold; margin-top: 10px;">Review Deal</a>
          </div>
        `
      });
      res.json({ success: true });
    } catch (error) {
      console.error("Email error:", error);
      res.status(500).json({ error: 'Failed to send email' });
    }
  });

  app.post("/api/notify-deal-approved", async (req, res) => {
    const { founderEmail, founderName, startupName, dealId } = req.body;

    if (!resend) {
      console.warn("RESEND_API_KEY missing: deal approval notification logged instead.");
      return res.json({ success: true, message: 'Resend API key missing' });
    }

    try {
      await resend.emails.send({
        from: 'Enlighten Capital <notifications@resend.dev>',
        to: founderEmail,
        subject: `Deal Approved: ${startupName}`,
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h2 style="color: #10b981;">Listing Approved</h2>
            <p>Hello <strong>${founderName}</strong>,</p>
            <p>Great news! Your funding round for <strong>${startupName}</strong> has been approved and is now live for investors to browse.</p>
            <a href="${process.env.APP_URL || 'http://localhost:3000'}/deals/${dealId}" style="display: inline-block; padding: 10px 20px; background-color: #10b981; color: white; text-decoration: none; border-radius: 5px; font-weight: bold; margin-top: 10px;">View Your Live Deal</a>
          </div>
        `
      });
      res.json({ success: true });
    } catch (error) {
      console.error("Email error:", error);
      res.status(500).json({ error: 'Failed to send email' });
    }
  });

  app.post("/api/notify-data-request", async (req, res) => {
    const { founderEmail, founderName, requesterName, description } = req.body;

    if (!resend) {
      console.warn("RESEND_API_KEY missing: data request notification logged instead.");
      return res.json({ success: true, message: 'Resend API key missing' });
    }

    try {
      await resend.emails.send({
        from: 'Enlighten Capital <notifications@resend.dev>',
        to: founderEmail,
        subject: `Information Requested: Action Required`,
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h2 style="color: #4f46e5;">Information Requested</h2>
            <p>Hello <strong>${founderName}</strong>,</p>
            <p><strong>${requesterName}</strong> has requested additional information regarding your profile/deal:</p>
            <div style="background-color: #f8fafc; padding: 15px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #4f46e5;">
              "${description}"
            </div>
            <p>Please log in to your portal to upload the requested documents or update your details.</p>
            <a href="${process.env.APP_URL || 'http://localhost:3000'}/login" style="display: inline-block; padding: 10px 20px; background-color: #4f46e5; color: white; text-decoration: none; border-radius: 5px; font-weight: bold; margin-top: 10px;">Go to Portal</a>
          </div>
        `
      });
      res.json({ success: true });
    } catch (error) {
      console.error("Email error:", error);
      res.status(500).json({ error: 'Failed to send email' });
    }
  });

  app.post("/api/gemini/generate-thesis", async (req, res) => {
    const { pitch, startupName, deckTitle } = req.body;

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "Gemini API key is not configured" });
    }

    try {
      const prompt = `
        As a venture capital analyst at Enlighten Capital, write a concise, professional investment thesis summary for a startup called "${startupName}".
        
        Pitch: ${pitch}
        Available Documents: ${deckTitle || 'Pitch Deck'}
        
        The summary should be around 3-4 bullet points highlighting:
        1. The Core Problem & Solution
        2. Market Opportunity
        3. Competitive Advantage
        4. Investment Rationale
        
        Keep it sharp, data-driven in tone, and focused on potential returns.
      `;

      const result = await getGeminiClient().models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });

      res.json({ thesis: result.text });
    } catch (error) {
      console.error("Gemini error:", error);
      res.status(500).json({ error: "Failed to generate investment thesis" });
    }
  });

  app.post("/api/gemini/generate-overview", async (req, res) => {
    const { name, summary, pitch } = req.body;

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "Gemini API key is not configured" });
    }

    try {
      const prompt = `
        You are an expert venture capital analyst at a top-tier firm.
        Provide a concise, professional, and high-impact AI Overview for the following startup.
        
        Startup Name: ${name}
        One-line Summary: ${summary}
        Founder's Pitch: ${pitch}
        
        Format the output in clean Markdown with these sections:
        - **Investment Highlight**: One sentence on why this is a potential winner.
        - **Product/Service**: 2-3 sentences explaining the core value proposition.
        - **Market Opportunity**: A brief statement on the pain point and target scale.
        
        Keep it strictly professional and under 150 words.
      `;

      const result = await getGeminiClient().models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });

      res.json({ overview: result.text || "Failed to generate AI overview." });
    } catch (error: any) {
      console.error("Gemini Overview generation error:", error);
      res.status(500).json({ error: error.message || "Failed to generate AI overview." });
    }
  });

  app.post("/api/gemini/enrich-startup", async (req, res) => {
    const { name, website, pitch } = req.body;

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "Gemini API key is not configured" });
    }

    try {
      const prompt = `
        You are an expert venture capital research tool with access to real-time search data. 
        Your goal is to provide accurate, verified information about the following company.
        
        Startup Name: ${name}
        Website: ${website}
        Initial Pitch: ${pitch}
        
        Search for the company's official website, LinkedIn page, and public filings (like MCA in India or Crunchbase) to find the current founders and leadership team.
        
        Return ONLY a JSON object:
        {
          "industry": "Clean industry vertical",
          "marketSize": "Estimated Total Addressable Market (TAM)",
          "businessModel": "Revenue strategy (e.g., B2B SaaS, Commission)",
          "summary": "Professional one-line focus",
          "officialWebsite": "The official verified URL",
          "companyLinkedin": "The official company LinkedIn profile URL",
          "founders": [
            { "name": "Exact Founder Name", "role": "Current Title", "linkedin": "Full LinkedIn URL" }
          ]
        }
        
        STRICT GUIDELINES:
        1. If you cannot find verified founder names, return an empty array: "founders": []. Do NOT guess or hallucinate.
        2. Prioritize accuracy over completeness.
        3. Max 3 core founders.
        
        Return valid JSON. No markdown formatting.
      `;

      const result = await getGeminiClient().models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }]
        }
      });

      const text = result.text || "{}";
      const jsonString = text.replace(/```json|```/g, "").trim();
      const parsedData = JSON.parse(jsonString);
      res.json(parsedData);
    } catch (error: any) {
      console.error("Gemini Enrichment error:", error);
      res.status(500).json({ error: error.message || "Failed to enrich startup data." });
    }
  });

  // Didit Aadhaar OTP eKYC Endpoints
  // This integrates with Didit's real Non-Document Verification (Aadhaar) workflow:
  // https://docs.didit.me — the hosted_verification_url Didit returns walks the investor
  // through: Aadhaar number entry -> UIDAI OTP consent -> liveness -> face match.
  // There is intentionally NO simulated/sandbox fallback here: if Didit isn't configured,
  // the API fails closed rather than fabricating a "verified" identity.
  const diditLogs: Array<{ timestamp: string; type: string; message: string; details?: any }> = [];
  const addDiditBackendLog = (type: string, message: string, details?: any) => {
    diditLogs.push({
      timestamp: new Date().toISOString(),
      type,
      message,
      details
    });
    if (diditLogs.length > 50) diditLogs.shift();
    console.log(`[Didit Backend] [${type.toUpperCase()}] ${message}`, details ? JSON.stringify(details) : "");
  };

  function getDiditApiKey(): string | null {
    const key = process.env.DIDIT_API_KEY;
    return key && key.trim().length > 0 ? key.trim() : null;
  }

  function getDiditWebhookSecret(): string | null {
    const secret = process.env.DIDIT_WEBHOOK_SECRET;
    return secret && secret.trim().length > 0 ? secret.trim() : null;
  }

  // Didit's pre-built Aadhaar eKYC workflow (Aadhaar number + UIDAI OTP + liveness + face match).
  // Override via DIDIT_AADHAAR_WORKFLOW_ID if you configure a different workflow in the Didit console.
  const DIDIT_AADHAAR_WORKFLOW_ID = process.env.DIDIT_AADHAAR_WORKFLOW_ID || "82137f51-26c3-405c-b92c-4bb00d7718ec";

  // Helper functions for V2 Signature / HMAC Canonicalisation
  function shortenFloats(v: unknown): unknown {
    if (Array.isArray(v)) return v.map(shortenFloats);
    if (v && typeof v === "object") {
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, shortenFloats(x)]),
      );
    }
    if (typeof v === "number" && !Number.isInteger(v) && v % 1 === 0) return Math.trunc(v);
    return v;
  }

  function sortKeys(v: unknown): unknown {
    if (Array.isArray(v)) return v.map(sortKeys);
    if (v && typeof v === "object") {
      return Object.keys(v as object)
        .sort()
        .reduce<Record<string, unknown>>((acc, k) => {
          acc[k] = sortKeys((v as Record<string, unknown>)[k]);
          return acc;
        }, {});
    }
    return v;
  }

  app.get("/api/didit/logs", (req, res) => {
    res.json({ logs: diditLogs });
  });

  app.post("/api/didit/clear-logs", (req, res) => {
    diditLogs.length = 0;
    addDiditBackendLog("info", "Didit Diagnostics log ledger cleared.");
    res.json({ status: "cleared" });
  });

  app.get("/api/didit/config", (req, res) => {
    const apiKey = getDiditApiKey();
    const env = process.env.DIDIT_ENV || "production";

    res.json({
      isConfigured: !!apiKey,
      environment: env,
      hasApiKey: !!apiKey,
      apiKeyObscured: apiKey ? `${apiKey.slice(0, 4)}...${apiKey.slice(-4)}` : null,
    });
  });

  // Create a real Didit V3 Aadhaar eKYC session server-side. No simulated fallback:
  // if this fails, the investor sees a real error and is told to retry, not a fake "verified" state.
  app.post("/api/didit/create-session", async (req, res) => {
    const { customer_identifier, customer_name, workflow_id } = req.body;

    addDiditBackendLog("request", "Received client-side Didit Aadhaar KYC request", { customer_identifier, customer_name, workflow_id });

    if (!customer_identifier || !customer_name) {
      addDiditBackendLog("error", "Bad Request: missing identifier or name");
      return res.status(400).json({ error: "customer_identifier and customer_name are required" });
    }

    const apiKey = getDiditApiKey();
    if (!apiKey) {
      addDiditBackendLog("error", "DIDIT_API_KEY is not configured. Refusing to create a KYC session.");
      return res.status(503).json({
        error: "Aadhaar verification is not configured on this server. Set DIDIT_API_KEY (and DIDIT_WEBHOOK_SECRET) in the environment, then try again."
      });
    }

    try {
      const actualWorkflow = workflow_id && workflow_id !== "aadhaar-kyc" ? workflow_id : DIDIT_AADHAAR_WORKFLOW_ID;

      const requestPayload = {
        workflow_id: actualWorkflow,
        vendor_data: customer_identifier,
        callback: `${process.env.APP_URL || "http://localhost:3000"}/kyc-callback`
      };

      addDiditBackendLog("info", `POST https://verification.didit.me/v3/session/`, {
        payload: requestPayload,
        apiKeyPrefix: apiKey.slice(0, 5)
      });

      const response = await fetch("https://verification.didit.me/v3/session/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey
        },
        body: JSON.stringify(requestPayload)
      });

      addDiditBackendLog("response", `Didit V3 API responded with status code: ${response.status}`);

      if (!response.ok) {
        const errorText = await response.text();
        addDiditBackendLog("error", `Didit V3 API failure (HTTP ${response.status})`, { error: errorText });
        return res.status(502).json({
          error: `Didit rejected the verification request (HTTP ${response.status}). ${errorText}`.trim()
        });
      }

      const data = await response.json();
      addDiditBackendLog("info", "Didit V3 Aadhaar KYC session successfully created", data);
      res.json({
        id: data.session_id,
        token: data.session_token,
        hosted_verification_url: data.url,
        status: data.status || "created"
      });
    } catch (error: any) {
      addDiditBackendLog("error", "Didit connection exception caught", { error: error.message });
      res.status(502).json({ error: error.message || "Failed to reach Didit's verification service." });
    }
  });

  // Retrieve the real verification decision from Didit. No simulated/placeholder data:
  // failures are surfaced as errors so the frontend never mistakes "unknown" for "verified".
  app.get("/api/didit/session-status/:id", async (req, res) => {
    const sessionId = req.params.id;
    addDiditBackendLog("request", `Retrieving status details for Didit session: ${sessionId}`);

    const apiKey = getDiditApiKey();
    if (!apiKey) {
      addDiditBackendLog("error", "Status lookup failed: DIDIT_API_KEY not configured");
      return res.status(503).json({ error: "Aadhaar verification is not configured on this server." });
    }

    try {
      addDiditBackendLog("info", `GET https://verification.didit.me/v3/session/${sessionId}/decision/`);
      const response = await fetch(`https://verification.didit.me/v3/session/${sessionId}/decision/`, {
        headers: { "x-api-key": apiKey }
      });

      let data: any;
      if (!response.ok) {
        addDiditBackendLog("warn", `Failed to get full decision payload (HTTP ${response.status}). Retrying with general session metadata...`);

        const sessionMetaRes = await fetch(`https://verification.didit.me/v3/session/${sessionId}`, {
          headers: { "x-api-key": apiKey }
        });

        if (!sessionMetaRes.ok) {
          const errorText = await sessionMetaRes.text();
          addDiditBackendLog("error", `Failed to retrieve session from Didit: status code ${sessionMetaRes.status}`, { error: errorText });
          return res.status(502).json({
            id: sessionId,
            error: `Could not retrieve verification status from Didit (HTTP ${sessionMetaRes.status}).`
          });
        }

        data = await sessionMetaRes.json();
        addDiditBackendLog("info", "Retrieved session metadata instead of full decision", data);
        return res.json({
          id: sessionId,
          status: data.status || "In Progress"
        });
      }

      data = await response.json();
      addDiditBackendLog("info", "Retrieved raw Didit decision payload", data);

      const idVer = data.id_verifications?.[0];
      const verifiedName = idVer ? `${idVer.first_name || ""} ${idVer.last_name || ""}`.trim() : undefined;
      const verifiedAadhar = idVer?.document_number;

      if (data.status === "Approved" && data.vendor_data) {
        try {
          ensureAdminInit();
          const dbAgent = getFirestore(firebaseConfig.firestoreDatabaseId || '(default)');
          const emailSnapshot = await dbAgent.collection('investors').where('email', '==', data.vendor_data).limit(1).get();
          if (!emailSnapshot.empty) {
            await dbAgent.collection('investors').doc(emailSnapshot.docs[0].id).update({
              aadhar: verifiedAadhar || null,
              aadharVerified: true,
              aadharVerifiedAt: FieldValue.serverTimestamp(),
              aadharKycRequested: false,
              updatedAt: FieldValue.serverTimestamp()
            });
            addDiditBackendLog("info", `Synced Firestore profile from poll block for user ${data.vendor_data}`);
          }
        } catch (dbErr: any) {
          addDiditBackendLog("warn", `Could not update DB during polling: ${dbErr.message}`);
        }
      }

      res.json({
        id: sessionId,
        status: data.status || "In Progress",
        decision: data,
        details: (verifiedName || verifiedAadhar) ? {
          full_name: verifiedName,
          aadhar_number: verifiedAadhar,
          dob: idVer?.date_of_birth
        } : undefined
      });
    } catch (error: any) {
      addDiditBackendLog("error", "Didit status exception", { error: error.message });
      res.status(500).json({ error: error.message || "Failed to query Didit status" });
    }
  });

  // Didit V2 HMAC-SHA256 signed webhook receiver. Signature verification is mandatory —
  // this endpoint can flip an investor's aadharVerified flag, so an unsigned/forged
  // request must never be trusted.
  app.post("/api/webhooks/didit", async (req, res) => {
    const sig = req.headers["x-signature-v2"] as string || "";
    const ts = Number(req.headers["x-timestamp"]);

    addDiditBackendLog("webhook", "Received webhook message from Didit Gateway", {
      headers: req.headers,
      body: req.body
    });

    const webhookSecret = getDiditWebhookSecret();
    if (!webhookSecret) {
      addDiditBackendLog("error", "DIDIT_WEBHOOK_SECRET not configured. Rejecting webhook — cannot verify authenticity.");
      return res.status(503).send("webhook not configured");
    }

    // Freshness check (replay protection)
    if (!ts || Math.abs(Date.now() / 1000 - ts) > 300) {
      addDiditBackendLog("warn", "Webhook warning: stale or missing timestamp signature", { ts });
      return res.status(401).send("stale or missing timestamp");
    }

    try {
      const parsed = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const canonical = JSON.stringify(sortKeys(shortenFloats(parsed)));

      const crypto = await import("crypto");
      const expected = crypto
        .createHmac("sha256", webhookSecret)
        .update(canonical, "utf8")
        .digest("hex");

      const isSignatureValid = sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));

      if (!isSignatureValid) {
        addDiditBackendLog("error", "Webhook signature verification failed!", { sig, expectedPrefix: expected.slice(0, 10) });
        return res.status(401).send("bad sig");
      }

      const vendorData = parsed.vendor_data;
      const status = parsed.status;

      if (!vendorData) {
        addDiditBackendLog("warn", "Webhook payload missing vendor_data; cannot map to an investor.");
        return res.status(400).send("missing vendor_data");
      }

      addDiditBackendLog("info", `Updating state in DB for vendor_data: ${vendorData}, status: ${status}`);

      ensureAdminInit();
      const dbAgent = getFirestore(firebaseConfig.firestoreDatabaseId || '(default)');

      let investorDocId: string | null = null;
      const emailSnapshot = await dbAgent.collection('investors').where('email', '==', vendorData).limit(1).get();
      if (!emailSnapshot.empty) {
        investorDocId = emailSnapshot.docs[0].id;
      } else {
        const docSnap = await dbAgent.collection('investors').doc(vendorData).get();
        if (docSnap.exists) {
          investorDocId = vendorData;
        }
      }

      if (investorDocId) {
        const updatePayload: any = {
          updatedAt: FieldValue.serverTimestamp()
        };

        if (status === "Approved") {
          const idVer = parsed.decision?.id_verifications?.[0];
          updatePayload.aadharVerified = true;
          updatePayload.aadharVerifiedAt = FieldValue.serverTimestamp();
          updatePayload.aadharKycRequested = false;
          if (idVer?.document_number) {
            updatePayload.aadhar = idVer.document_number;
          }
          if (idVer?.first_name) {
            updatePayload.fullName = `${idVer.first_name} ${idVer.last_name || ""}`.trim();
          }
        } else if (status === "Declined") {
          updatePayload.aadharVerified = false;
          updatePayload.aadharKycRequested = false;
          updatePayload.kycStatus = "declined";
        } else if (status === "In Review") {
          updatePayload.kycStatus = "pending_review";
        } else if (status === "Kyc Expired") {
          updatePayload.aadharVerified = false;
          updatePayload.kycStatus = "expired";
        }

        await dbAgent.collection('investors').doc(investorDocId).update(updatePayload);
        addDiditBackendLog("info", `Successfully updated investor's Firestore KYC profile: Doc ID ${investorDocId}`, updatePayload);
      } else {
        addDiditBackendLog("warn", `Could not find an investor record matching vendor_data: ${vendorData}`);
      }

      res.status(200).send("ok");
    } catch (err: any) {
      addDiditBackendLog("error", "Exception in webhook processing", { error: err.message });
      res.status(500).send("error");
    }
  });

  // Admin Management Routes
  app.post("/api/admin/create-user", async (req, res) => {
    const { email, password, displayName, role } = req.body;
    
    try {
      ensureAdminInit();
      const authAgent = getAuth();
      const dbAgent = getFirestore(firebaseConfig.firestoreDatabaseId || '(default)');

      console.log("Attempting to create admin user:", email);
      const userRecord = await authAgent.createUser({
        email,
        password,
        displayName,
      });

      // Initialize Firestore document
      await dbAgent.collection('investors').doc(userRecord.uid).set({
        email,
        displayName,
        roles: [role || 'admin'],
        requirePasswordChange: true, // Flag for first login
        onboarded: true,
        approvalStatus: 'approved',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      // If it's an admin, add to admins collection too
      if (role === 'admin') {
        await dbAgent.collection('admins').doc(userRecord.uid).set({
          uid: userRecord.uid,
          email,
          role: 'admin',
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      res.json({ success: true, uid: userRecord.uid });
    } catch (error: any) {
      console.error("Admin user creation error:", error);
      res.status(500).json({ error: error.message || "Failed to create user" });
    }
  });

  app.post("/api/admin/reset-password", async (req, res) => {
    const { uid, newPassword } = req.body;
    
    try {
      ensureAdminInit();
      const authAgent = getAuth();
      const dbAgent = getFirestore(firebaseConfig.firestoreDatabaseId || '(default)');

      console.log("Attempting password reset for UID:", uid);
      await authAgent.updateUser(uid, {
        password: newPassword,
      });

      // Mark as requiring change on next login
      await dbAgent.collection('investors').doc(uid).update({
        requirePasswordChange: true,
        updatedAt: FieldValue.serverTimestamp(),
      });

      res.json({ success: true });
    } catch (error: any) {
      console.error("Password reset error:", error);
      res.status(500).json({ error: error.message || "Failed to reset password" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
