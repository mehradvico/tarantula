/** App identity is independent of analytics consent and Pastil console identity. */
export interface AppUser { id:string; projectId:string; email:string; displayName:string; emailVerified:boolean; twoFactorEnabled:boolean }
export interface AppAuthOptions { endpoint:string; key:string; mode?:'cookie'|'bearer'; fetch?:typeof fetch }
export interface AppTwoFactorState { sharedKey:string; recoveryCodes?:string[]; recoveryCodesLeft:number; isTwoFactorEnabled:boolean; isMachineRemembered:boolean; requiresSignIn:boolean }
export interface AppTwoFactorChange { enable?:boolean; twoFactorCode?:string; resetSharedKey?:boolean; resetRecoveryCodes?:boolean; forgetMachine?:boolean }
export class AppAuthError extends Error {
  constructor(public readonly code:string,public readonly status=0){super(code);this.name='AppAuthError'}
}
type TokenReply={accessToken:string;refreshToken:string;expiresIn:number}
function object(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value)}
function userReply(value:unknown):AppUser{
  if(!object(value)||!['id','projectId','email','displayName'].every(key=>typeof value[key]==='string')||typeof value.emailVerified!=='boolean'||typeof value.twoFactorEnabled!=='boolean')throw new AppAuthError('app_auth_invalid_response');return value as unknown as AppUser
}
/** Browser cookies require HTTPS and a same-site API. Bearer credentials stay in memory. */
export function createAppAuthClient(options:AppAuthOptions){
  const base=new URL(options.endpoint),mode=options.mode??'cookie',send=options.fetch??globalThis.fetch.bind(globalThis)
  if(base.protocol!=='https:'||base.username||base.password||base.search||base.hash||!options.key||options.key.length>200)throw new AppAuthError('app_auth_configuration_invalid')
  let user:AppUser|null=null,tokens:TokenReply|null=null,expires=0,epoch=0,working=false,refreshing:Promise<void>|null=null
  const pending=new Set<AbortController>()
  function clear(){epoch++;for(const controller of pending)controller.abort();pending.clear();user=null;tokens=null;expires=0;refreshing=null}
  async function request(path:string,body?:unknown,authorize=true):Promise<unknown>{
    const generation=epoch,url=new URL('/v1/app/auth'+path,base),controller=new AbortController();url.searchParams.set('k',options.key)
    if(path==='/login'&&mode==='cookie')url.searchParams.set('useCookies','true')
    const timer=setTimeout(()=>controller.abort(),8000);pending.add(controller)
    try{
      const response=await send(url,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(authorize&&mode==='bearer'&&tokens?{Authorization:'Bearer '+tokens.accessToken}:{})},body:body===undefined?undefined:JSON.stringify(body),credentials:mode==='cookie'?'include':'omit',cache:'no-store',redirect:'error',signal:controller.signal})
      const reader=response.body?.getReader();let text='',bytes=0;const decoder=new TextDecoder()
      if(reader)try{while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>65536){await reader.cancel();throw new AppAuthError('app_auth_invalid_response')}text+=decoder.decode(part.value,{stream:true})}text+=decoder.decode()}finally{reader.releaseLock()}
      if(generation!==epoch)throw new AppAuthError('app_auth_cancelled')
      let data:unknown;try{data=text?JSON.parse(text):null}catch{throw new AppAuthError('app_auth_invalid_response',response.status)}
      if(!response.ok){
        const detail=object(data)&&typeof data.detail==='string'?data.detail:''
        const code=response.status===401?(detail==='RequiresTwoFactor'?'app_auth_two_factor_required':detail==='LockedOut'?'app_auth_locked_out':'app_auth_invalid_credentials'):response.status===403?'app_auth_access_denied':response.status===429?'app_auth_busy':response.status===404?'app_auth_api_not_loaded':response.status===503?'app_auth_unavailable':'app_auth_request_failed'
        throw new AppAuthError(code,response.status)
      }
      return data
    }catch(reason){if(reason instanceof AppAuthError)throw reason;throw new AppAuthError(generation!==epoch?'app_auth_cancelled':'app_auth_network_error')}
    finally{clearTimeout(timer);pending.delete(controller)}
  }
  function acceptTokens(value:unknown){
    if(!object(value)||typeof value.accessToken!=='string'||value.accessToken.length>16384||!value.accessToken||typeof value.refreshToken!=='string'||value.refreshToken.length>16384||!value.refreshToken||typeof value.expiresIn!=='number'||!Number.isFinite(value.expiresIn)||value.expiresIn<=0||value.expiresIn>3600)throw new AppAuthError('app_auth_invalid_response')
    tokens=value as TokenReply;expires=Date.now()+tokens.expiresIn*1000
  }
  async function refresh(){
    if(mode==='cookie'){user=userReply(await request('/me'));return}
    if(!tokens)throw new AppAuthError('app_auth_session_missing')
    if(!refreshing){const generation=epoch;refreshing=(async()=>{try{acceptTokens(await request('/refresh',{refreshToken:tokens!.refreshToken},false))}catch(reason){if(generation===epoch)clear();throw reason}})().finally(()=>{if(generation===epoch)refreshing=null})}
    await refreshing
  }
  async function ready(){if(mode==='bearer'&&tokens&&expires-Date.now()<30000)await refresh()}
  async function loadUser(){await ready();try{user=userReply(await request('/me'));return {...user}}catch(reason){if(reason instanceof AppAuthError&&(reason.status===401||reason.status===403))clear();throw reason}}
  async function exclusive<T>(action:()=>Promise<T>):Promise<T>{if(working)throw new AppAuthError('app_auth_busy');working=true;try{return await action()}finally{working=false}}
  return {
    get currentUser():AppUser|null{return user?{...user}:null},
    loadUser,
    refresh,
    async getAccessToken(){if(mode!=='bearer')return null;await ready();return tokens?.accessToken??null},
    signIn(email:string,password:string,twoFactor?:{twoFactorCode?:string;twoFactorRecoveryCode?:string}){
      return exclusive(async()=>{clear();const value=await request('/login',{email,password,...twoFactor},false);if(mode==='bearer')acceptTokens(value);return await loadUser()})
    },
    /** Logout revokes all this account's sessions when the current credential is valid. */
    signOut(){return exclusive(async()=>{await ready();try{return await request('/logout',{}) as {ok:boolean;revokedAllSessions:boolean}}finally{clear()}})},
    changePassword(oldPassword:string,newPassword:string){return exclusive(async()=>{await ready();await request('/manage/info',{oldPassword,newPassword});try{await request('/logout',{})}finally{clear()}})},
    /** Identity rotates the security stamp for key/2FA changes. Reauthenticate when required before the next setup step. */
    twoFactor(change:AppTwoFactorChange={}){return exclusive(async()=>{
      await ready();const reply=await request('/manage/2fa',change)
      if(!object(reply)||typeof reply.sharedKey!=='string'||typeof reply.isTwoFactorEnabled!=='boolean'||typeof reply.recoveryCodesLeft!=='number')throw new AppAuthError('app_auth_invalid_response')
      let requiresSignIn=false
      try{user=userReply(await request('/me'))}catch(reason){
        if(!(reason instanceof AppAuthError)||![401,403].includes(reason.status))throw reason
        requiresSignIn=true;try{await request('/logout',{})}catch{}finally{clear()}
      }
      return {...reply,requiresSignIn} as unknown as AppTwoFactorState
    })},
    /** Forget local credentials on teardown; this does not revoke a server session. */
    dispose(){clear()},
  }
}
