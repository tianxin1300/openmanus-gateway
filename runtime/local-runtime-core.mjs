/**
 * User-controlled Local Runtime execution boundary.
 *
 * This module deliberately does not implement OAuth, token persistence, HTTP,
 * or a cloud callback. Those are separate adapters. Credentials are retrieved
 * only from an injected local vault and are never returned to the caller.
 */
export class LocalRuntimeError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "LocalRuntimeError";
    this.code = code;
  }
}

function deny(code, message) {
  throw new LocalRuntimeError(code, message);
}

export async function executeUserControlledModelCall({
  principal,
  runtime,
  grant,
  request,
  localCredentialStore,
  providerTransport,
}) {
  if (!principal?.userId || !runtime?.ownerUserId ||
      principal.userId !== runtime.ownerUserId) {
    deny("LOCAL_RUNTIME_OWNER_MISMATCH", "Runtime is not owned by the authenticated user");
  }
  if (runtime.control !== "user_controlled" || !runtime.runtimeId) {
    deny("LOCAL_RUNTIME_NOT_USER_CONTROLLED", "A stable user-controlled runtime identity is required");
  }
  if (request?.executionTarget !== "local") {
    deny("LOCAL_RUNTIME_EXECUTION_TARGET_DENIED", "This authorization must execute on the user's runtime");
  }
  if (!grant || grant.status !== "active" ||
      grant.userId !== principal.userId ||
      grant.runtimeId !== runtime.runtimeId ||
      grant.provider !== request.provider ||
      grant.authMode !== request.authMode) {
    deny("LOCAL_RUNTIME_GRANT_INVALID", "An active owner- and runtime-bound grant is required");
  }
  if (request.initiator !== "user" &&
      !(request.initiator === "authorized_automation" &&
        typeof request.approvalId === "string" && request.approvalId.length > 0)) {
    deny("LOCAL_RUNTIME_USER_CONSENT_REQUIRED", "User activity or explicit automation approval is required");
  }
  if (!localCredentialStore ||
      typeof localCredentialStore.getCredential !== "function") {
    deny("LOCAL_CREDENTIAL_STORE_UNAVAILABLE", "A local credential store is required");
  }
  if (!providerTransport || typeof providerTransport.invoke !== "function") {
    deny("LOCAL_PROVIDER_TRANSPORT_UNAVAILABLE", "A local provider transport is required");
  }

  const credential = await localCredentialStore.getCredential({
    userId: principal.userId,
    runtimeId: runtime.runtimeId,
    provider: request.provider,
    authMode: request.authMode,
  });
  if (!credential || typeof credential.accessToken !== "string" ||
      credential.accessToken.length === 0) {
    deny("LOCAL_CREDENTIAL_NOT_FOUND", "No locally-held credential is available");
  }

  // Never send credentials to the cloud AgentOS or expose them in the result.
  const result = await providerTransport.invoke({
    provider: request.provider,
    model: request.model,
    payload: request.payload,
    accessToken: credential.accessToken,
  });
  return {
    ok: true,
    runtimeId: runtime.runtimeId,
    provider: request.provider,
    model: request.model,
    result,
  };
}
