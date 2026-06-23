export interface DiditSessionResponse {
  id: string;
  token: string;
  hosted_verification_url: string;
  status: string;
  isSimulated?: boolean;
}

export interface DiditConfigResponse {
  isConfigured: boolean;
  environment: string;
  hasApiKey: boolean;
  apiKeyObscured?: string;
}

export interface DiditLog {
  timestamp: string;
  type: string;
  message: string;
  details?: any;
}

/**
 * Reads settings from client API concerning the status of the Didit integration environment.
 */
export async function getDiditConfig(): Promise<DiditConfigResponse> {
  const response = await fetch("/api/didit/config");
  if (!response.ok) {
    throw new Error("Failed to load Didit configuration");
  }
  return response.json();
}

/**
 * Requests backend to execute POST verification.didit.me/v3/session/
 * to create a secure, server-to-server Aadhaar verification session.
 */
export async function createDiditSession(
  customerIdentifier: string,
  customerName: string,
  workflowId?: string
): Promise<DiditSessionResponse> {
  const response = await fetch("/api/didit/create-session", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      customer_identifier: customerIdentifier,
      customer_name: customerName,
      workflow_id: workflowId,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || "Failed to create Didit KYC session");
  }

  return response.json();
}

/**
 * Checks verification outcome from server endpoints, fallback or real.
 */
export async function getDiditSessionStatus(sessionId: string) {
  const response = await fetch(`/api/didit/session-status/${sessionId}`);
  if (!response.ok) {
    throw new Error("Failed to check Didit Session status");
  }
  return response.json();
}

/**
 * Fetches real-time diagnostics ledger for UI trace terminal window.
 */
export async function getDiditLogs(): Promise<{ logs: DiditLog[] }> {
  const response = await fetch("/api/didit/logs");
  if (!response.ok) {
    throw new Error("Failed to fetch Didit tracer logs");
  }
  return response.json();
}

/**
 * Resets diagnostic log records.
 */
export async function clearDiditLogs(): Promise<{ status: string }> {
  const response = await fetch("/api/didit/clear-logs", {
    method: "POST",
  });
  if (!response.ok) {
    throw new Error("Failed to clear Didit tracer logs");
  }
  return response.json();
}
