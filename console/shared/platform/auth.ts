export interface AppAuthUser {id:string;email:string|null;displayName:string;disabled:boolean;emailVerified:boolean;twoFactorEnabled:boolean;version:string;createdAt:string;updatedAt:string;lockoutEnd:string|null}
export interface AppAuthAudit {id:string;userId:string;action:string;actor:string;at:string}
export interface AppAuthState {available:boolean;ready:boolean;reason:string|null;projectId:string;page?:number;pageSize?:number;total?:number;users?:AppAuthUser[];audit?:AppAuthAudit[]}
export type AppAuthOperation='create'|'disable'|'enable'|'unlock'|'revoke'|'confirm-email'|'reset-password'|'reset-mfa'
export interface AppAuthChange {operation:AppAuthOperation;id?:string;expectedVersion?:string;email?:string;displayName?:string;emailVerified?:boolean}
