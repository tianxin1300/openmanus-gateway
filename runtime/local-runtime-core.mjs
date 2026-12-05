/**
 * User-controlled Local Runtime execution boundary.
 * Raw request fields are never accepted as proof of principal, runtime ownership, or grant state.
 * OAuth, durable token storage, HTTP and provider-specific protocol adapters remain separate components.
 */
export class LocalRuntimeError extends Error { constructor(code,message){super(message);this.name="LocalRuntimeError";this.code=code;} }
function deny(code,message){throw new LocalRuntimeError(code,message);}
export async function executeUserControlledModelCall({authorizationProof,runtimeId,request,authorizationVerifier,localCredentialStore,providerTransport}){
 if(!authorizationVerifier||typeof authorizationVerifier.verify!=="function")deny("LOCAL_AUTH_VERIFIER_UNAVAILABLE","A trusted local authorization verifier is required");
 if(!request||request.executionTarget!=="local")deny("LOCAL_RUNTIME_EXECUTION_TARGET_DENIED","This authorization must execute on the user's runtime");
 const verified=await authorizationVerifier.verify(authorizationProof,{runtimeId,provider:request.provider,authMode:request.authMode});
 const{principal,runtime,grant}=verified||{};
 if(!principal?.userId||!runtime?.ownerUserId||principal.userId!==runtime.ownerUserId)deny("LOCAL_RUNTIME_OWNER_MISMATCH","Runtime is not owned by the authenticated user");
 if(runtime.control!=="user_controlled"||!runtime.runtimeId||runtime.runtimeId!==runtimeId)deny("LOCAL_RUNTIME_NOT_USER_CONTROLLED","A stable user-controlled runtime identity is required");
 if(!grant||grant.status!=="active"||grant.userId!==principal.userId||grant.runtimeId!==runtime.runtimeId||grant.provider!==request.provider||grant.authMode!==request.authMode)deny("LOCAL_RUNTIME_GRANT_INVALID","An active owner- and runtime-bound grant is required");
 if(request.initiator!=="user"&&!(request.initiator==="authorized_automation"&&typeof request.approvalId==="string"&&request.approvalId.length>0))deny("LOCAL_RUNTIME_USER_CONSENT_REQUIRED","User activity or explicit automation approval is required");
 if(!localCredentialStore||typeof localCredentialStore.getCredential!=="function")deny("LOCAL_CREDENTIAL_STORE_UNAVAILABLE","A local credential store is required");
 if(!providerTransport||typeof providerTransport.invoke!=="function")deny("LOCAL_PROVIDER_TRANSPORT_UNAVAILABLE","A local provider transport is required");
 const credential=await localCredentialStore.getCredential({userId:principal.userId,runtimeId:runtime.runtimeId,provider:request.provider,authMode:request.authMode});
 if(!credential||typeof credential.accessToken!=="string"||!credential.accessToken)deny("LOCAL_CREDENTIAL_NOT_FOUND","No locally-held credential is available");
 const result=await providerTransport.invoke({provider:request.provider,model:request.model,payload:request.payload,accessToken:credential.accessToken});
 return{ok:true,runtimeId:runtime.runtimeId,provider:request.provider,model:request.model,result};
}
